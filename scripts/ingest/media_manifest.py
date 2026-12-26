"""Builds canonical media manifests (eliminating shared/ duplication) and HLS/rsync commands."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
from pathlib import Path
import re
import unicodedata


@dataclass(frozen=True)
class MediaManifestEntry:
    clave_almacenamiento: str
    titulo_visible: str
    nombre_descarga: str
    tipo: str
    sha256: str
    tamano_bytes: int
    ruta_origen_relativa: str

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def slugify_segment(segment: str) -> str:
    """Converts a human-readable path segment into a clean ASCII lowercase slug."""
    normalized = unicodedata.normalize("NFKD", segment)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_only).strip("-")
    return slug or "item"


def sanitize_download_filename(filename: str) -> str:
    """Creates a clean human-readable ASCII-safe filename for Content-Disposition."""
    normalized = unicodedata.normalize("NFKD", filename)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^A-Za-z0-9._\- ]+", "", ascii_only)
    return re.sub(r"\s+", " ", cleaned).strip()


def sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def build_media_manifest(source_dir: Path) -> list[MediaManifestEntry]:
    """Scans canonical PDF and MP4 files and produces normalized storage keys + display names."""
    entries: list[MediaManifestEntry] = []
    seen_keys: set[str] = set()

    for file_path in sorted(source_dir.rglob("*")):
        if not file_path.is_file():
            continue
        suffix = file_path.suffix.lower()
        if suffix not in (".pdf", ".mp4"):
            continue

        rel = file_path.relative_to(source_dir)
        dir_slugs = [slugify_segment(part) for part in rel.parts[:-1]]
        stem_slug = slugify_segment(file_path.stem)

        if suffix == ".pdf":
            tipo = "pdf"
            storage_key = "/".join([*dir_slugs, f"{stem_slug}.pdf"])
            download_name = sanitize_download_filename(file_path.name)
        else:
            tipo = "video_hls"
            storage_key = "/".join([*dir_slugs, stem_slug, "index.m3u8"])
            download_name = f"{stem_slug}.m3u8"

        if storage_key in seen_keys:
            raise ValueError(f"Duplicate canonical storage key detected: {storage_key}")
        seen_keys.add(storage_key)

        entries.append(
            MediaManifestEntry(
                clave_almacenamiento=storage_key,
                titulo_visible=file_path.stem.strip(),
                nombre_descarga=download_name,
                tipo=tipo,
                sha256=sha256_file(file_path),
                tamano_bytes=file_path.stat().st_size,
                ruta_origen_relativa=rel.as_posix(),
            )
        )

    return entries


def build_ffmpeg_hls_command(input_mp4: Path, output_dir: Path) -> list[str]:
    """Returns a deterministic H.264/AAC ffmpeg command for compact HLS streaming."""
    return [
        "ffmpeg",
        "-y",
        "-i",
        str(input_mp4),
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "26",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-hls_time",
        "6",
        "-hls_playlist_type",
        "vod",
        "-hls_segment_filename",
        str(output_dir / "seg_%03d.ts"),
        str(output_dir / "index.m3u8"),
    ]


def build_rsync_command(local_media_dir: Path, remote_target: str) -> list[str]:
    """Returns the SSH rsync command to sync canonical /data/media to Ubuntu Server."""
    src = f"{str(local_media_dir).rstrip('/')}/"
    return ["rsync", "-avz", "--delete", src, remote_target]
