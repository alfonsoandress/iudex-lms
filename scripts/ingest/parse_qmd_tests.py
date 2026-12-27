"""
Offline Quarto (.qmd) quiz & Caso Practico parser for IUDEX Academia.

Extracts all multiple-choice tests and split-screen Casos Practicos from the
canonical lib/tests directory into a validated JSON catalog file stored outside
the public GitHub repository.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from typing import Any
import unicodedata

VOLUME_TO_BLOQUE: dict[str, str] = {
    "volumenI": "Organización Judicial",
    "volumenII": "Procedimiento Judicial",
    "volumenIII": "Informática",
}

SKIP_RELATIVE_PATHS = {
    "practicos/src/practicos_tests.qmd",
    "teoricos/src/temario_tests.qmd",
    "teoricos/docs/repaso/src/repaso_tests.qmd",
    "teoricos/docs/volumenI/src/volumenI_tests.qmd",
    "teoricos/docs/volumenII/src/volumenII_tests.qmd",
    "teoricos/docs/volumenIII/src/volumenIII_tests.qmd",
}


def normalize_nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def slugify(value: str) -> str:
    ascii_only = (
        unicodedata.normalize("NFD", value)
        .encode("ascii", "ignore")
        .decode("ascii")
        .lower()
    )
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_only).strip("-")
    return slug[:96] or "evaluacion"


def _unwrap_macro(text: str, macro_name: str) -> str:
    """Unwraps LaTeX macro calls like \\textbf{...} or \\hl{...} handling nested braces."""
    token = f"\\{macro_name}{{"
    out: list[str] = []
    pos = 0
    n = len(text)
    while pos < n:
        idx = text.find(token, pos)
        if idx == -1:
            out.append(text[pos:])
            break
        out.append(text[pos:idx])
        i = idx + len(token)
        depth = 1
        while i < n and depth > 0:
            ch = text[i]
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            i += 1
        inner = text[idx + len(token) : i - 1 if depth == 0 else i]
        out.append(_unwrap_macro(inner, macro_name))
        pos = i
    return "".join(out)


def clean_latex_text(raw: str, preserve_paragraphs: bool = False) -> str:
    text = normalize_nfc(raw)

    # Convert LaTeX itemize blocks into readable bullet lists.
    def _replace_itemize(match: re.Match[str]) -> str:
        body = match.group(1)
        items = [item.strip() for item in re.split(r"\\item\b", body)[1:] if item.strip()]
        if not items:
            return ""
        return "\n" + "\n".join(f"• {clean_latex_text(it)}" for it in items) + "\n"

    text = re.sub(
        r"\\begin\{itemize\}(?:\[[^\]]*\])?(.*?)\\end\{itemize\}",
        _replace_itemize,
        text,
        flags=re.S,
    )

    # Remove layout-only directives.
    text = re.sub(r"\\(?:newpage|centering|large|tabularnewline)\b", " ", text)
    text = re.sub(r"\\(?:mbox|thispagestyle|includepdf)(?:\[[^\]]*\])?\{[^}]*\}", " ", text)

    # Unwrap styling macros cleanly.
    for macro in ("hl", "textbf", "textit", "emph", "underline", "textsc"):
        text = _unwrap_macro(text, macro)

    # Replace LaTeX escapes and symbols.
    replacements = [
        (r"\textbackslash{}", "\\"),
        (r"\textbackslash", "\\"),
        (r"\newline", "\n"),
        (r"\\", "\n"),
        (r"\%", "%"),
        (r"\_", "_"),
        (r"\&", "&"),
        (r"\#", "#"),
        (r"\$", "$"),
        (r"$\bullet$", "•"),
        (r"\bullet", "•"),
        (r"$\circ$", "○"),
        (r"\circ", "○"),
    ]
    for src, dst in replacements:
        text = text.replace(src, dst)

    if preserve_paragraphs:
        lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
        collapsed = "\n".join(lines)
        collapsed = re.sub(r"\n{3,}", "\n\n", collapsed)
        return collapsed.strip()

    text = re.sub(r"\s+", " ", text)
    return text.strip()


def strip_yaml_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    meta: dict[str, str] = {}
    if not raw.startswith("---"):
        return meta, raw
    end_idx = raw.find("\n---", 3)
    if end_idx == -1:
        return meta, raw
    header = raw[3:end_idx]
    for line in header.splitlines():
        m = re.match(r'^([a-zA-Z0-9_-]+):\s*"?([^"\n]+)"?\s*$', line.strip())
        if m:
            meta[m.group(1)] = normalize_nfc(m.group(2).strip())
    return meta, raw[end_idx + 4 :]


def parse_questions_from_section(
    section_body: str,
    source_label: str,
    warnings: list[str],
) -> list[dict[str, Any]]:
    minipages = re.findall(
        r"\\begin\{minipage\}(?:\[[^\]]*\])?\{[^}]*\}(.*?)\\end\{minipage\}",
        section_body,
        flags=re.S,
    )
    parsed_questions: list[dict[str, Any]] = []

    for raw_idx, mp in enumerate(minipages, start=1):
        enum_match = re.search(
            r"\\begin\{enumerate\}(?:\[[^\]]*\])?(.*?)\\end\{enumerate\}",
            mp,
            flags=re.S,
        )
        if not enum_match:
            continue

        stem_raw = mp[: enum_match.start()].strip()
        opts_raw = [
            item.strip()
            for item in re.split(r"\\item\b", enum_match.group(1))[1:]
            if item.strip()
        ]

        # Recover cleanly when two 4-option questions accidentally merged in one minipage.
        if len(opts_raw) == 8:
            first_four_hits = [i for i, o in enumerate(opts_raw[:4]) if r"\hl{" in o]
            if len(first_four_hits) == 1:
                warnings.append(
                    f"{source_label} Q{raw_idx}: truncated merged 8-option minipage to first 4 options."
                )
                opts_raw = opts_raw[:4]

        correct_indices = [i for i, o in enumerate(opts_raw) if r"\hl{" in o]
        if len(opts_raw) < 2 or len(correct_indices) != 1:
            warnings.append(
                f"{source_label} Q{raw_idx}: skipped (options={len(opts_raw)}, highlighted={len(correct_indices)})."
            )
            continue

        stem_clean = clean_latex_text(stem_raw)
        if not stem_clean:
            warnings.append(f"{source_label} Q{raw_idx}: skipped empty stem.")
            continue

        options = [
            {
                "orden": opt_idx + 1,
                "texto": clean_latex_text(opt_raw),
                "esCorrecta": opt_idx == correct_indices[0],
            }
            for opt_idx, opt_raw in enumerate(opts_raw)
        ]

        if any(not opt["texto"] for opt in options):
            warnings.append(f"{source_label} Q{raw_idx}: skipped empty option text.")
            continue

        parsed_questions.append(
            {
                "orden": len(parsed_questions) + 1,
                "enunciado": stem_clean,
                "opciones": options,
            }
        )

    return parsed_questions


def parse_tests_directory(tests_dir: Path) -> dict[str, Any]:
    root = tests_dir.resolve()
    evaluations: list[dict[str, Any]] = []
    warnings: list[str] = []

    qmd_files = sorted(root.rglob("*.qmd"))
    for qmd in qmd_files:
        rel = qmd.relative_to(root).as_posix()
        if rel.endswith("portada.qmd") or rel in SKIP_RELATIVE_PATHS:
            continue

        raw_text = qmd.read_text(encoding="utf-8", errors="replace")
        meta, body = strip_yaml_frontmatter(raw_text)

        # 1. Casos Practicos: practicos/docs/casoNN/src/casoNN_tests.qmd
        caso_match = re.match(r"^practicos/docs/caso(\d+)/src/caso\d+_tests\.qmd$", rel)
        if caso_match:
            num = int(caso_match.group(1))
            headers = list(re.finditer(r"^#\s+(.+)$", body, flags=re.M))
            enunciado_text = ""
            preguntas_body = body
            for idx, h in enumerate(headers):
                start = h.end()
                end = headers[idx + 1].start() if idx + 1 < len(headers) else len(body)
                sec_name = h.group(1).strip().lower()
                if sec_name == "enunciado":
                    enunciado_text = clean_latex_text(body[start:end], preserve_paragraphs=True)
                elif sec_name == "preguntas":
                    preguntas_body = body[start:end]

            questions = parse_questions_from_section(preguntas_body, rel, warnings)
            if not questions:
                continue

            yaml_title = meta.get("title", "").strip()
            titulo_visible = (
                f"Caso Práctico {num} - {yaml_title}"
                if yaml_title and not yaml_title.lower().startswith("caso")
                else f"Caso Práctico {num}"
            )
            evaluations.append(
                {
                    "slug": f"casos-practicos-caso-{num:02d}",
                    "bloque": "Casos Prácticos",
                    "tema": "Formularios",
                    "subtema": "Documentos",
                    "tipo": "caso_practico",
                    "tituloVisible": titulo_visible,
                    "enunciadoCompartido": enunciado_text or None,
                    "sourceFile": rel,
                    "preguntas": questions,
                }
            )
            continue

        # 2. Test Generales: teoricos/docs/repaso/docs/repasoNN/src/repasoNN_tests.qmd
        gen_match = re.match(
            r"^teoricos/docs/repaso/docs/repaso(\d+)/src/repaso\d+_tests\.qmd$", rel
        )
        if gen_match:
            num = int(gen_match.group(1))
            questions = parse_questions_from_section(body, rel, warnings)
            if not questions:
                continue
            evaluations.append(
                {
                    "slug": f"test-generales-test-general-{num:02d}",
                    "bloque": "Test Generales",
                    "tema": "Formularios",
                    "subtema": "Documentos",
                    "tipo": "test_general",
                    "tituloVisible": f"Test General {num}",
                    "enunciadoCompartido": None,
                    "sourceFile": rel,
                    "preguntas": questions,
                }
            )
            continue

        # 3. Volumen Repaso: teoricos/docs/volumenX/docs/repaso/src/repaso_tests.qmd
        vol_repaso_match = re.match(
            r"^teoricos/docs/(volumenI+)/docs/repaso/src/repaso_tests\.qmd$", rel
        )
        if vol_repaso_match:
            vol = vol_repaso_match.group(1)
            bloque = VOLUME_TO_BLOQUE.get(vol)
            if not bloque:
                continue
            headers = list(re.finditer(r"^#\s+(.+)$", body, flags=re.M))
            for idx, h in enumerate(headers):
                start = h.end()
                end = headers[idx + 1].start() if idx + 1 < len(headers) else len(body)
                sec_title = normalize_nfc(h.group(1).strip())
                questions = parse_questions_from_section(
                    body[start:end], f"{rel}::{sec_title}", warnings
                )
                if not questions:
                    continue
                evaluations.append(
                    {
                        "slug": f"{slugify(bloque)}-repaso-{slugify(sec_title)}",
                        "bloque": bloque,
                        "tema": "Repaso",
                        "subtema": "Formularios",
                        "tipo": "test_repaso",
                        "tituloVisible": sec_title,
                        "enunciadoCompartido": None,
                        "sourceFile": rel,
                        "preguntas": questions,
                    }
                )
            continue

        # 4. Tema Tests: teoricos/docs/volumenX/docs/temaNN/src/temaNN_tests.qmd
        tema_match = re.match(
            r"^teoricos/docs/(volumenI+)/docs/tema(\d+)/src/tema\d+_tests\.qmd$", rel
        )
        if tema_match:
            vol = tema_match.group(1)
            tema_num = int(tema_match.group(2))
            bloque = VOLUME_TO_BLOQUE.get(vol)
            if not bloque:
                continue
            headers = list(re.finditer(r"^#\s+(.+)$", body, flags=re.M))
            for idx, h in enumerate(headers):
                start = h.end()
                end = headers[idx + 1].start() if idx + 1 < len(headers) else len(body)
                sec_title = normalize_nfc(h.group(1).strip())
                questions = parse_questions_from_section(
                    body[start:end], f"{rel}::{sec_title}", warnings
                )
                if not questions:
                    continue
                eval_tipo = (
                    "test_tema"
                    if "tema completo" in sec_title.lower()
                    else "test_apartado"
                )
                evaluations.append(
                    {
                        "slug": f"{slugify(bloque)}-tema-{tema_num:02d}-{slugify(sec_title)}",
                        "bloque": bloque,
                        "tema": f"Tema {tema_num}",
                        "subtema": "Formularios",
                        "tipo": eval_tipo,
                        "tituloVisible": sec_title,
                        "enunciadoCompartido": None,
                        "sourceFile": rel,
                        "preguntas": questions,
                    }
                )

    total_questions = sum(len(ev["preguntas"]) for ev in evaluations)
    return {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalEvaluations": len(evaluations),
        "totalQuestions": total_questions,
        "warningsCount": len(warnings),
        "warnings": warnings,
        "evaluations": evaluations,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Parse Quarto .qmd test files in lib/tests into a JSON catalog."
    )
    parser.add_argument("--tests-dir", required=True, help="Path to lib/tests directory")
    parser.add_argument(
        "--out", required=True, help="Output JSON file path (keep outside public git repo)"
    )
    args = parser.parse_args(argv)

    catalog = parse_tests_directory(Path(args.tests_dir))
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(
        f"[parse-qmd-tests] OK: {catalog['totalEvaluations']} evaluations, "
        f"{catalog['totalQuestions']} questions, {catalog['warningsCount']} warnings -> {out_path}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
