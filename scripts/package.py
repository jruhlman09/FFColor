#!/usr/bin/env python3
"""Package FFColor into dist/ffcolor.xpi using Python stdlib zipfile."""

import zipfile
from pathlib import Path

IGNORED_NAMES = {".DS_Store", "Thumbs.db", "__pycache__"}


def build_xpi() -> Path:
    root = Path(__file__).resolve().parent.parent
    dist_dir = root / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)
    xpi_path = dist_dir / "ffcolor.xpi"

    include_files = [root / "manifest.json"]
    for folder_name in ("icons", "src"):
        folder = root / folder_name
        if not folder.exists():
            raise FileNotFoundError(f"Required directory missing: {folder}")
        for path in sorted(folder.rglob("*")):
            if path.is_file() and path.name not in IGNORED_NAMES and "__pycache__" not in path.parts:
                include_files.append(path)

    with zipfile.ZipFile(xpi_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in include_files:
            arcname = file_path.relative_to(root).as_posix()
            zf.write(file_path, arcname)

    print(f"Packaged {xpi_path} ({xpi_path.stat().st_size} bytes, {len(include_files)} files)")
    return xpi_path


if __name__ == "__main__":
    build_xpi()
