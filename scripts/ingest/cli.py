"""Command-line entrypoint for IUDEX offline content ingestion."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from .caso_practico_parser import parse_caso_practico_file
from .gift_parser import parse_gift_file
from .media_manifest import build_media_manifest


def _write_json(payload: object, out_path: Path | None) -> None:
    serialized = json.dumps(payload, ensure_ascii=False, indent=2)
    if out_path is not None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(serialized + "\n", encoding="utf-8")
    else:
        print(serialized)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="iudex-ingest",
        description="Offline content ingestion utilities for IUDEX Academia LMS.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_gift = sub.add_parser("parse-gift", help="Parse a GIFT .txt file or folder")
    p_gift.add_argument("target", type=Path)
    p_gift.add_argument("--out", type=Path, default=None)

    p_caso = sub.add_parser("parse-casos", help="Parse a Caso Practico .qmd file or folder")
    p_caso.add_argument("target", type=Path)
    p_caso.add_argument("--out", type=Path, default=None)

    p_media = sub.add_parser("build-manifest", help="Build canonical media name-mapping manifest")
    p_media.add_argument("source_dir", type=Path)
    p_media.add_argument("--out", type=Path, default=None)

    args = parser.parse_args(argv)

    if args.command == "parse-gift":
        files = (
            [args.target]
            if args.target.is_file()
            else sorted(args.target.rglob("*.txt"))
        )
        result = {
            f.name: [q.to_dict() for q in parse_gift_file(f)] for f in files
        }
        _write_json(result, args.out)
        return 0

    if args.command == "parse-casos":
        files = (
            [args.target]
            if args.target.is_file()
            else sorted(args.target.rglob("*.qmd"))
        )
        result = [parse_caso_practico_file(f).to_dict() for f in files]
        _write_json(result, args.out)
        return 0

    if args.command == "build-manifest":
        entries = [entry.to_dict() for entry in build_media_manifest(args.source_dir)]
        _write_json(entries, args.out)
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())
