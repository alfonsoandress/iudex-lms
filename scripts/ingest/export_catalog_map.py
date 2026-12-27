"""
Offline CLI utility that maps a human-readable shared/ directory tree onto a
canonical lib/ directory tree so the duplicated shared/ folder can be removed
without losing clean course titles, folder hierarchy, or download filenames.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SUPPORTED_EXTENSIONS = {".pdf", ".mp4"}

DEFAULT_VOLUME_MAP: dict[str, str] = {
    "Organización Judicial": "volumenI",
    "Procedimiento Judicial": "volumenII",
    "Informática": "volumenIII",
}


def normalize_nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def natural_sort_key(value: str) -> list[Any]:
    return [
        int(chunk) if chunk.isdigit() else chunk.casefold()
        for chunk in re.split(r"(\d+)", normalize_nfc(value))
    ]


def compute_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def resolve_pdf_canonical_key(
    parts: list[str],
    filename_nfc: str,
    lib_pdfs: set[str],
    volume_map: dict[str, str],
) -> str | None:
    if len(parts) < 3:
        return None

    bloque = parts[0]

    if bloque == "Casos Prácticos":
        sub = parts[1]
        match = re.match(r"^Caso Práctico (\d+)", filename_nfc)
        if not match:
            return None
        num = f"{int(match.group(1)):02d}"
        candidate = (
            f"tests/practicos/docs/caso{num}/src/caso{num}_tests.pdf"
            if "Solucionario" in sub
            else f"tasks/practicos/docs/caso{num}/src/caso{num}_tasks.pdf"
        )
        return candidate if candidate in lib_pdfs else None

    if bloque == "Test Generales":
        sub = parts[1]
        match = re.match(r"^Test General (\d+)", filename_nfc)
        if not match:
            return None
        num = f"{int(match.group(1)):02d}"
        candidate = (
            f"tests/teoricos/docs/repaso/docs/repaso{num}/src/repaso{num}_tests.pdf"
            if "Solucionario" in sub
            else f"tasks/teoricos/docs/repaso/docs/repaso{num}/src/repaso{num}_tasks.pdf"
        )
        return candidate if candidate in lib_pdfs else None

    vol = volume_map.get(bloque)
    if not vol or len(parts) < 4:
        return None

    tema_dir = parts[1]
    sub = parts[2]

    if tema_dir == "Repaso":
        match = re.match(r"^Test ([A-Z])\b", filename_nfc)
        if not match:
            return None
        letter = match.group(1)
        candidate = (
            f"tests/teoricos/docs/{vol}/docs/repaso/docs/test{letter}/src/repaso_test{letter}.pdf"
            if "Solucionario" in sub
            else f"tasks/teoricos/docs/{vol}/docs/repaso/docs/task{letter}/src/repaso_task{letter}.pdf"
        )
        return candidate if candidate in lib_pdfs else None

    topic_match = re.match(r"^Tema (\d+)$", tema_dir)
    if not topic_match:
        return None
    topic_num = f"{int(topic_match.group(1)):02d}"

    if sub == "Temario":
        apartado_match = re.match(r"^Tema \d+\s*-\s*Apartado (\d+)\.", filename_nfc)
        if apartado_match:
            ap_num = f"{int(apartado_match.group(1)):02d}"
            candidate = f"base/docs/{vol}/docs/tema{topic_num}/docs/apartado{ap_num}/tema{topic_num}_apartado{ap_num}.pdf"
        else:
            candidate = f"base/docs/{vol}/docs/tema{topic_num}/src/tema{topic_num}.pdf"
        return candidate if candidate in lib_pdfs else None

    if sub in ("Tests", "Tests (Solucionario)"):
        is_solution = "Solucionario" in sub
        root_dir = "tests" if is_solution else "tasks"
        kind = "test" if is_solution else "task"

        num_match = re.match(r"^Test (\d+)\b", filename_nfc)
        let_match = re.match(r"^Test ([A-Z])\b", filename_nfc)
        if num_match:
            num = f"{int(num_match.group(1)):02d}"
            candidate = f"{root_dir}/teoricos/docs/{vol}/docs/tema{topic_num}/docs/{kind}{num}/src/tema{topic_num}_{kind}{num}.pdf"
        elif let_match:
            letter = let_match.group(1)
            candidate = f"{root_dir}/teoricos/docs/{vol}/docs/tema{topic_num}/docs/{kind}{letter}/src/tema{topic_num}_{kind}{letter}.pdf"
        else:
            return None
        return candidate if candidate in lib_pdfs else None

    return None


def build_catalog_map(
    lib_dir: Path,
    shared_dir: Path,
    volume_map: dict[str, str] | None = None,
) -> dict[str, Any]:
    vol_map = volume_map or DEFAULT_VOLUME_MAP
    lib_root = lib_dir.resolve()
    shared_root = shared_dir.resolve()

    lib_mp4_by_hash: dict[str, str] = {}
    lib_pdfs: set[str] = set()

    for dp, _, fns in os.walk(lib_root):
        for fn in fns:
            if fn.startswith("."):
                continue
            ext = Path(fn).suffix.lower()
            if ext not in SUPPORTED_EXTENSIONS:
                continue
            full = Path(dp) / fn
            rel = full.relative_to(lib_root).as_posix()
            if ext == ".mp4":
                lib_mp4_by_hash[compute_sha256(full)] = rel
            else:
                lib_pdfs.add(rel)

    entries: list[dict[str, Any]] = []
    unmapped: list[str] = []

    shared_files: list[Path] = []
    for dp, _, fns in os.walk(shared_root):
        for fn in fns:
            if fn.startswith("."):
                continue
            if Path(fn).suffix.lower() in SUPPORTED_EXTENSIONS:
                shared_files.append(Path(dp) / fn)

    shared_files.sort(key=lambda p: [natural_sort_key(part) for part in p.relative_to(shared_root).parts])

    for shared_file in shared_files:
        rel_parts_raw = shared_file.relative_to(shared_root).parts
        parts = [normalize_nfc(part) for part in rel_parts_raw]
        filename_nfc = parts[-1]
        ext = shared_file.suffix.lower()

        bloque = parts[0]
        if len(parts) == 2:
            tema = "General"
            subtema = "Archivos"
        elif len(parts) == 3:
            tema = parts[1]
            subtema = "Documentos"
        else:
            tema = parts[1]
            subtema = parts[2]

        canonical_key: str | None
        if ext == ".mp4":
            canonical_key = lib_mp4_by_hash.get(compute_sha256(shared_file))
        else:
            canonical_key = resolve_pdf_canonical_key(parts, filename_nfc, lib_pdfs, vol_map)

        if not canonical_key:
            unmapped.append("/".join(parts))
            continue

        target_path = lib_root / canonical_key
        target_stat = target_path.stat()
        title_visible = re.sub(r"\.(pdf|mp4)$", "", filename_nfc, flags=re.IGNORECASE)

        entries.append(
            {
                "canonicalKey": canonical_key,
                "bloque": bloque,
                "tema": tema,
                "subtema": subtema,
                "tituloVisible": title_visible,
                "nombreDescarga": filename_nfc,
                "tipo": "video_hls" if ext == ".mp4" else "pdf",
                "sizeBytes": target_stat.st_size,
                "sha256": compute_sha256(target_path),
            }
        )

    target_hits: dict[str, list[str]] = defaultdict(list)
    for entry in entries:
        target_hits[entry["canonicalKey"]].append(entry["nombreDescarga"])
    duplicates = {k: v for k, v in target_hits.items() if len(v) > 1}

    if unmapped or duplicates:
        raise ValueError(
            f"Incomplete catalog mapping: unmapped={len(unmapped)}, duplicates={len(duplicates)}"
        )

    return {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalEntries": len(entries),
        "entries": entries,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Export a canonical lib/ -> human-readable catalog JSON map."
    )
    parser.add_argument("--lib", required=True, help="Path to canonical lib/ directory")
    parser.add_argument("--shared", required=True, help="Path to human-readable shared/ directory")
    parser.add_argument("--out", required=True, help="Output JSON file path (keep outside public git repo)")
    args = parser.parse_args(argv)

    manifest = build_catalog_map(Path(args.lib), Path(args.shared))
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        f"[export-catalog-map] OK: {manifest['totalEntries']} entries mapped 1-to-1 -> {out_path}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
