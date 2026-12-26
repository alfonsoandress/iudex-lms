#!/usr/bin/env bash
set -euo pipefail

# Scans git-tracked and staged files to prevent leaking secrets or private academy binaries.

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

FAILED=0

FILES="$(git ls-files --cached --others --exclude-standard)"

if [ -z "$FILES" ]; then
  exit 0
fi

# 1. Block real .env files (only .env.example is permitted)
BAD_ENV_FILES="$(printf '%s\n' "$FILES" | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$' || true)"
if [ -n "$BAD_ENV_FILES" ]; then
  echo "[secret-guard] ERROR: Forbidden .env file detected:" >&2
  printf '%s\n' "$BAD_ENV_FILES" >&2
  FAILED=1
fi

# 2. Block private academy binary formats and raw SQL dumps (allow versioned drizzle/*.sql migrations)
BAD_BINARIES="$(printf '%s\n' "$FILES" | grep -iE '\.(mp4|mkv|docx|docm|sql|dump)$' | grep -vE '^drizzle/.*\.sql$' || true)"
if [ -n "$BAD_BINARIES" ]; then
  echo "[secret-guard] ERROR: Private academy binary or dump file detected:" >&2
  printf '%s\n' "$BAD_BINARIES" >&2
  FAILED=1
fi

# 3. Scan text files for high-confidence credential patterns
SECRET_PATTERN='(-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|gho_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|GOCSPX-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33})'

while IFS= read -r file; do
  [ -f "$file" ] || continue
  case "$file" in
    pnpm-lock.yaml|.env.example|scripts/check-no-secrets.sh)
      continue
      ;;
  esac

  if grep -InE "$SECRET_PATTERN" "$file" >/dev/null 2>&1; then
    echo "[secret-guard] ERROR: Potential secret pattern found in: $file" >&2
    FAILED=1
  fi
done <<< "$FILES"

if [ "$FAILED" -ne 0 ]; then
  echo "[secret-guard] Check failed. Remove sensitive files or credentials before continuing." >&2
  exit 1
fi

echo "[secret-guard] OK: No leaked secrets or forbidden academy binaries detected."
