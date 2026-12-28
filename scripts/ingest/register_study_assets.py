"""
Generic offline utility to scan canonical `slides/` and `schemas/` directories
inside `lib/` and merge human-readable display entries into a catalog JSON map
without storing private syllabus titles inside the public repository.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from typing import Any

from scripts.ingest.export_catalog_map import (
    DEFAULT_VOLUME_MAP,
    compute_sha256,
    natural_sort_key,
    normalize_nfc,
)

VOLUME_TO_BLOQUE: dict[str, str] = {v: k for k, v in DEFAULT_VOLUME_MAP.items()}

ASSET_KIND_CONFIG: dict[str, dict[str, str]] = {
    "slides": {
        "subtema": "Presentaciones",
        "tipo": "presentacion",
        "prefix": "Presentación",
    },
    "schemas": {
        "subtema": "Esquemas y Fichas",
        "tipo": "esquema",
        "prefix": "Esquema y Ficha",
    },
    "qa": {
        "subtema": "Preguntas y Respuestas",
        "tipo": "preguntas_respuestas",
        "prefix": "Preguntas y Respuestas",
    },
}


def extract_topic_titles_from_entries(entries: list[dict[str, Any]]) -> dict[int, str]:
    """Derives clean fallback topic titles from existing Temario full-topic entries."""
    titles: dict[int, str] = {}
    for entry in entries:
        key = str(entry.get("canonicalKey", ""))
        match = re.search(r"/tema(\d+)/src/tema\d+\.pdf$", key)
        if not match:
            continue
        topic_num = int(match.group(1))
        visible = normalize_nfc(str(entry.get("tituloVisible", ""))).strip()
        cleaned = re.sub(r"^Tema\s+\d+\s*[-–:]\s*", "", visible, flags=re.IGNORECASE).strip()
        if cleaned:
            titles[topic_num] = cleaned
    return titles


def extract_apartado_titles_from_entries(
    entries: list[dict[str, Any]],
) -> dict[tuple[int, int], str]:
    """Derives per-apartado display suffixes ('Apartado N. Título') from Temario entries."""
    apartado_titles: dict[tuple[int, int], str] = {}
    for entry in entries:
        key = str(entry.get("canonicalKey", ""))
        match = re.search(r"/tema(\d+)/docs/apartado(\d+)/tema\d+_apartado\d+\.pdf$", key)
        if not match:
            continue
        topic_num = int(match.group(1))
        apartado_num = int(match.group(2))
        visible = normalize_nfc(str(entry.get("tituloVisible", ""))).strip()
        cleaned = re.sub(r"^Tema\s+\d+\s*[-–:]\s*", "", visible, flags=re.IGNORECASE).strip()
        if cleaned:
            apartado_titles[(topic_num, apartado_num)] = cleaned
    return apartado_titles


def scan_study_assets(
    lib_dir: Path,
    topic_titles: dict[int, str],
    volume_to_bloque: dict[str, str] | None = None,
    apartado_titles: dict[tuple[int, int], str] | None = None,
) -> list[dict[str, Any]]:
    """
    Scans canonical `slides/`, `schemas/`, and `qa/` (full topic + per-apartado) PDFs
    and builds human-readable catalog entries mapped 1-to-1 to canonical keys.
    """
    lib_root = lib_dir.resolve()
    vol_map = volume_to_bloque or VOLUME_TO_BLOQUE
    ap_titles = apartado_titles or {}
    discovered: list[dict[str, Any]] = []

    for root_folder, cfg in ASSET_KIND_CONFIG.items():
        base_dir = lib_root / root_folder
        if not base_dir.is_dir():
            continue

        pdf_paths = sorted(
            (p for p in base_dir.rglob("*.pdf") if not p.name.startswith(".")),
            key=lambda p: [natural_sort_key(part) for part in p.relative_to(lib_root).parts],
        )

        for pdf_path in pdf_paths:
            rel = pdf_path.relative_to(lib_root).as_posix()
            parts = rel.split("/")
            apartado_num: int | None = None
            if root_folder == "qa":
                # Full-topic path: qa/docs/<vol>/docs/temaXX/src/temaXX_qa.pdf
                if (
                    len(parts) == 7
                    and parts[1] == "docs"
                    and parts[3] == "docs"
                    and parts[5] == "src"
                    and re.match(r"^tema\d+_qa\.pdf$", parts[6], flags=re.IGNORECASE)
                ):
                    vol_code = parts[2]
                    tema_code = parts[4]
                # Per-apartado path: qa/docs/<vol>/docs/temaXX/docs/apartadoYY/temaXX_apartadoYY_qa.pdf
                elif (
                    len(parts) == 8
                    and parts[1] == "docs"
                    and parts[3] == "docs"
                    and parts[5] == "docs"
                    and re.match(r"^apartado(\d+)$", parts[6], flags=re.IGNORECASE)
                    and re.match(
                        r"^tema\d+_apartado\d+_qa\.pdf$", parts[7], flags=re.IGNORECASE
                    )
                ):
                    vol_code = parts[2]
                    tema_code = parts[4]
                    ap_match = re.match(r"^apartado(\d+)$", parts[6], flags=re.IGNORECASE)
                    assert ap_match is not None
                    apartado_num = int(ap_match.group(1))
                else:
                    continue
            else:
                if len(parts) < 4:
                    continue
                vol_code = parts[1]
                tema_code = parts[2]
            bloque = vol_map.get(vol_code)
            tema_match = re.match(r"^tema(\d+)$", tema_code, flags=re.IGNORECASE)
            if not bloque or not tema_match:
                continue

            topic_num = int(tema_match.group(1))
            if apartado_num is not None:
                ap_label = ap_titles.get((topic_num, apartado_num)) or f"Apartado {apartado_num}"
                titulo_visible = f"{cfg['prefix']} - Tema {topic_num} - {ap_label}"
            else:
                topic_title = topic_titles.get(topic_num)
                if topic_title:
                    titulo_visible = f"{cfg['prefix']} - Tema {topic_num}. {topic_title}"
                else:
                    titulo_visible = f"{cfg['prefix']} - Tema {topic_num}"

            titulo_visible = normalize_nfc(titulo_visible)
            nombre_descarga = f"{titulo_visible}.pdf"
            discovered.append(
                {
                    "canonicalKey": rel,
                    "bloque": normalize_nfc(bloque),
                    "tema": f"Tema {topic_num}",
                    "subtema": cfg["subtema"],
                    "tituloVisible": titulo_visible,
                    "nombreDescarga": nombre_descarga,
                    "tipo": cfg["tipo"],
                    "sizeBytes": pdf_path.stat().st_size,
                    "sha256": compute_sha256(pdf_path),
                }
            )

    return discovered


def merge_study_assets_into_catalog(
    catalog_data: dict[str, Any],
    lib_dir: Path,
    titles_override: dict[int, str] | None = None,
) -> dict[str, Any]:
    """Idempotently upserts `slides/`, `schemas/`, and `qa/` entries into an existing catalog map."""
    existing_entries: list[dict[str, Any]] = list(catalog_data.get("entries", []))
    derived_titles = extract_topic_titles_from_entries(existing_entries)
    derived_apartados = extract_apartado_titles_from_entries(existing_entries)
    if titles_override:
        derived_titles.update(titles_override)

    new_assets = scan_study_assets(
        lib_dir, derived_titles, apartado_titles=derived_apartados
    )
    new_by_key = {entry["canonicalKey"]: entry for entry in new_assets}

    preserved = [
        entry
        for entry in existing_entries
        if not str(entry.get("canonicalKey", "")).startswith(
            ("slides/", "schemas/", "qa/")
        )
        and entry.get("canonicalKey") not in new_by_key
    ]
    merged = preserved + new_assets
    merged.sort(
        key=lambda e: (
            natural_sort_key(str(e.get("bloque", ""))),
            natural_sort_key(str(e.get("tema", ""))),
            natural_sort_key(str(e.get("subtema", ""))),
            natural_sort_key(str(e.get("tituloVisible", ""))),
        )
    )

    return {
        "version": int(catalog_data.get("version", 1)),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalEntries": len(merged),
        "entries": merged,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Merge canonical lib/slides and lib/schemas PDFs into media-catalog-map.json."
    )
    parser.add_argument("--lib", required=True, help="Path to canonical lib/ directory")
    parser.add_argument("--catalog", required=True, help="Path to media-catalog-map.json (updated in place)")
    parser.add_argument(
        "--titles-json",
        default=None,
        help="Optional external JSON file mapping topic number strings ('1') to clean titles",
    )
    args = parser.parse_args(argv)

    catalog_path = Path(args.catalog).resolve()
    catalog_data = json.loads(catalog_path.read_text(encoding="utf-8"))

    overrides: dict[int, str] | None = None
    if args.titles_json:
        raw_titles = json.loads(Path(args.titles_json).read_text(encoding="utf-8"))
        overrides = {int(k): str(v).strip() for k, v in raw_titles.items()}

    updated = merge_study_assets_into_catalog(
        catalog_data,
        Path(args.lib),
        titles_override=overrides,
    )
    catalog_path.write_text(
        json.dumps(updated, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"[register-study-assets] OK: {updated['totalEntries']} total entries -> {catalog_path}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
