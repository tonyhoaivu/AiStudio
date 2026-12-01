#!/usr/bin/env python3
"""
Structural validator, backup creator, and ZIP packager for AI Website Master Builder Skill.
"""

import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = ROOT.parent
BACKUP_V1 = ROOT / "backups" / "v1.0"
PUBLIC_ZIP = WORKSPACE_ROOT / "public" / "ai-website-master-builder-v1.0.zip"


def create_backup():
    BACKUP_V1.mkdir(parents=True, exist_ok=True)
    for item in ["SKILL.md", "README.md", "CHANGELOG.md", "INSTALL.md", "USAGE.md", "UPDATE-GUIDE.md"]:
        src = ROOT / item
        if src.exists():
            shutil.copy2(src, BACKUP_V1 / item)
    for folder in ["references", "evals", "scripts"]:
        src_dir = ROOT / folder
        dst_dir = BACKUP_V1 / folder
        if src_dir.exists():
            if dst_dir.exists():
                shutil.rmtree(dst_dir)
            shutil.copytree(src_dir, dst_dir)
    print(f"Backup created at {BACKUP_V1}")


def create_zip():
    PUBLIC_ZIP.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(PUBLIC_ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(ROOT.rglob("*")):
            if "__pycache__" in path.parts or path.suffix == ".pyc":
                continue
            if path.is_file():
                arcname = Path("ai-website-master-builder") / path.relative_to(ROOT)
                zf.write(path, arcname)
    print(f"ZIP package created at {PUBLIC_ZIP} ({PUBLIC_ZIP.stat().st_size} bytes)")


if __name__ == "__main__":
    create_backup()
    create_zip()
