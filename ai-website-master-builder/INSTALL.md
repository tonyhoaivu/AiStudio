# Hướng dẫn cài đặt (INSTALL.md)

Bạn có thể cài đặt Skill **AI Website Master Builder** theo 3 cách tùy thiết bị và công cụ đang dùng.

---

## Cách 1: Tải file ZIP và cài vào Claude.ai (Dễ nhất — Làm được trên điện thoại Android)
1. Tải file gói hoàn chỉnh: `ai-website-master-builder-v1.0.zip` (từ nút **Tải gói Skill (.zip)** trên giao diện web hoặc từ thư mục `public/`).
2. Mở trình duyệt Chrome (trên Android hoặc máy tính), đăng nhập vào **claude.ai**.
3. Vào mục **Settings -> Capabilities -> Skills** (hoặc **Projects -> Project Knowledge** nếu gói tài khoản của bạn dùng Projects).
4. Chọn **Upload Skill** và chọn file `ai-website-master-builder-v1.0.zip`.
5. Bật trạng thái kích hoạt (Enable) cho Skill `ai-website-master-builder`.

---

## Cách 2: Cài cho Claude Code / Terminal (Máy tính hoặc Termux trên Android)
1. Sao chép toàn bộ thư mục `ai-website-master-builder/` vào thư mục Skill cá nhân hoặc thư mục dự án:
   - Trên máy tính (macOS/Linux): `~/.claude/skills/ai-website-master-builder/`
   - Hoặc ngay trong repo dự án: `.claude/skills/ai-website-master-builder/`
2. Kiểm tra lại cấu trúc và chạy Eval xác minh:
   ```bash
   python3 ai-website-master-builder/scripts/validate_skill.py
   python3 ai-website-master-builder/evals/run_eval.py
   ```
3. Kết quả mong đợi: `Validation status: CLEAN` và `overall_status: PASS` với điểm `>= 90/100`.

---

## Cách 3: Dùng trong Claude Projects (Mọi gói tài khoản hỗ trợ Project)
1. Tạo một Project mới tên **AI Website Master Builder**.
2. Dán toàn bộ nội dung `SKILL.md` vào phần **Project Instructions**.
3. Tải 6 file trong thư mục `references/` lên mục **Project Knowledge**.
4. Bắt đầu chat bằng tiếng Việt với yêu cầu xây dựng website của bạn.
