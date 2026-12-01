#!/usr/bin/env python3
"""
Debug & Optimization validator for AI Website Master Builder Skill.
Verifies YAML frontmatter, Progressive Disclosure paths, absence of hardcoded secrets,
and rule consistency across SKILL.md and references/.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SECRET_PATTERNS = [
    r"AIzaSy[0-9A-Za-z_-]{30,}",
    r"sk-[0-9A-Za-z]{20,}",
    r"ghp_[0-9A-Za-z]{20,}",
]


def validate() -> dict:
    issues = []
    skill_md = (ROOT / "SKILL.md").read_text(encoding="utf-8")

    # 1. YAML frontmatter check
    if not skill_md.startswith("---"):
        issues.append("SKILL.md thiếu YAML frontmatter mở đầu")
    for key in ["name:", "description:", "version:", "default_language:"]:
        if key not in skill_md.split("---")[1]:
            issues.append(f"Thiếu trường '{key}' trong YAML frontmatter")

    # 2. Check all reference paths mentioned in SKILL.md
    refs = set(re.findall(r"references/[a-z0-9\-]+\.md", skill_md))
    for r in sorted(refs):
        if not (ROOT / r).exists():
            issues.append(f"Đường dẫn reference không tồn tại: {r}")

    # 3. Check all eval paths mentioned in SKILL.md
    evals = set(re.findall(r"evals/[a-z0-9\-_]+\.[a-z]+", skill_md))
    for e in sorted(evals):
        if not (ROOT / e).exists():
            issues.append(f"Đường dẫn eval không tồn tại: {e}")

    # 4. Scan for leaked secrets
    for path in ROOT.rglob("*"):
        if path.is_file() and path.suffix in {".md", ".json", ".py"} and "backups" not in path.parts:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for pat in SECRET_PATTERNS:
                if re.search(pat, text):
                    issues.append(f"Phát hiện chuỗi nghi ngờ API Key trong {path.relative_to(ROOT)}")

    # 5. Check conflict between SKILL.md and references
    tech = (ROOT / "references" / "technical-standards.md").read_text(encoding="utf-8")
    if "Backend Proxy" not in tech or "API Key" not in skill_md:
        issues.append("Quy tắc bảo vệ API Key chưa đồng nhất giữa SKILL.md và technical-standards.md")

    status = "CLEAN" if not issues else "ISSUES_FOUND"
    print(f"Validation status: {status} | Issues: {len(issues)}")
    for i in issues:
        print(f" - {i}")
    return {"status": status, "issues": issues}


if __name__ == "__main__":
    validate()
