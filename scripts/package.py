#!/usr/bin/env python3
"""Package FFColor into AMO-ready dist/ffcolor-<version>.zip and dist/ffcolor.xpi."""

import json
import re
import zipfile
from pathlib import Path

IGNORED_NAMES = {".DS_Store", "Thumbs.db", "__pycache__"}
ICON_PNG_RE = re.compile(r"^icon-\d+\.png$")


def collect_manifest_paths(manifest: dict) -> set[str]:
    paths: set[str] = set()
    for icon_path in (manifest.get("icons") or {}).values():
        paths.add(icon_path)
    action = manifest.get("action") or {}
    if action.get("default_popup"):
        paths.add(action["default_popup"])
    for icon_path in (action.get("default_icon") or {}).values():
        paths.add(icon_path)
    bg = manifest.get("background") or {}
    for script in bg.get("scripts") or []:
        paths.add(script)
    for cs in manifest.get("content_scripts") or []:
        for js in cs.get("js") or []:
            paths.add(js)
        for css in cs.get("css") or []:
            paths.add(css)
    return paths


def build_packages() -> tuple[Path, Path]:
    root = Path(__file__).resolve().parent.parent
    manifest_path = root / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    version = manifest["version"]

    dist_dir = root / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)
    zip_path = dist_dir / f"ffcolor-{version}.zip"
    xpi_path = dist_dir / "ffcolor.xpi"

    include_files: list[Path] = [manifest_path]

    icons_dir = root / "icons"
    if not icons_dir.exists():
        raise FileNotFoundError(f"Required directory missing: {icons_dir}")
    for path in sorted(icons_dir.iterdir()):
        if path.is_file() and ICON_PNG_RE.match(path.name):
            include_files.append(path)

    src_dir = root / "src"
    if not src_dir.exists():
        raise FileNotFoundError(f"Required directory missing: {src_dir}")
    for path in sorted(src_dir.rglob("*")):
        if path.is_file() and path.name not in IGNORED_NAMES and "__pycache__" not in path.parts:
            include_files.append(path)

    arcnames = {p.relative_to(root).as_posix() for p in include_files}
    if "manifest.json" not in arcnames:
        raise ValueError("manifest.json must be at archive root")

    referenced = collect_manifest_paths(manifest)
    missing = sorted(referenced - arcnames)
    if missing:
        raise FileNotFoundError(f"Manifest references missing files: {missing}")

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in include_files:
            zf.write(file_path, file_path.relative_to(root).as_posix())

    xpi_path.write_bytes(zip_path.read_bytes())

    print(
        f"Packaged {zip_path.name} and {xpi_path.name} "
        f"({zip_path.stat().st_size} bytes, {len(include_files)} files)"
    )
    return zip_path, xpi_path


if __name__ == "__main__":
    build_packages()
