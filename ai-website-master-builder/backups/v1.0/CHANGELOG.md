# CHANGELOG

## v1.0.0 — 2026-11-30
### Đã xây dựng hoàn chỉnh
- Tạo `SKILL.md` với YAML frontmatter chuẩn, danh tính Skill, điều kiện kích hoạt/không kích hoạt, mục tiêu trung thực, quy trình 12 bước và cơ chế Progressive Disclosure.
- Tạo đầy đủ 6 tài liệu trong `references/`: `brand-voice.md`, `ideal-customer-profile.md`, `content-format.md`, `technical-standards.md`, `approved-examples.md`, `improvement-log.md`.
- Xây dựng bộ 12 bài Eval (`evals/eval-cases.json`, `evals/eval-cases.md`) theo thang 100 điểm và quy tắc Critical Gate chặn lỗi bảo mật/tính khả thi.
- Viết script kiểm định tự động `evals/run_eval.py`, kiểm tra cấu trúc `scripts/validate_skill.py` và đóng gói ZIP `scripts/package_skill.py`.
- Tạo đầy đủ tài liệu `README.md`, `INSTALL.md`, `USAGE.md`, `UPDATE-GUIDE.md` và bản sao lưu `backups/v1.0/`.

### Lưu ý môi trường khi khởi tạo
- Môi trường dự án hiện tại không có sẵn công cụ `skill-creator` cài đặt toàn cục, do đó toàn bộ cấu trúc Skill được khởi tạo trực tiếp trên thư mục dự án và kiểm định bằng bộ script Python thực tế.
