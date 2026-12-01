# Hướng dẫn cập nhật & Bảo trì Skill (UPDATE-GUIDE.md)

## 1. Quy ước đánh số phiên bản
- `v1.0`: Phiên bản chuẩn ban đầu.
- `v1.1`: Chỉnh sửa nhỏ (làm rõ câu chữ, tối ưu hướng dẫn Android/cPanel, vá lỗi nhỏ).
- `v1.2`: Bổ sung quy tắc kỹ thuật mới hoặc thêm bài Eval mới.
- `v2.0`: Thay đổi lớn về quy trình, cấu trúc thư mục hoặc mở rộng phạm vi Skill.

## 2. Quy trình 5 bước bắt buộc khi cập nhật
**Tuyệt đối không** ghi đè trực tiếp lên bản đang hoạt động tốt khi chưa sao lưu.

1. **Bước 1 — Sao lưu phiên bản hiện tại**:
   Sao chép bản hiện tại vào `backups/vX.Y/` (hoặc chạy `python3 scripts/package_skill.py`).
2. **Bước 2 — Chỉnh sửa có kiểm soát**:
   Cập nhật `SKILL.md` hoặc file trong `references/`, kiểm tra không gây mâu thuẫn giữa các quy tắc và không lưu API Key/mật khẩu thật của dự án nào.
3. **Bước 3 — Kiểm tra cấu trúc & đường dẫn**:
   ```bash
   python3 ai-website-master-builder/scripts/validate_skill.py
   ```
4. **Bước 4 — Chạy lại toàn bộ bộ Eval**:
   ```bash
   python3 ai-website-master-builder/evals/run_eval.py
   ```
   Xác nhận điểm `>= 90/100` và không có `CRITICAL FAIL`.
5. **Bước 5 — Ghi nhật ký & Đóng gói lại**:
   Cập nhật `CHANGELOG.md` và `references/improvement-log.md`, sau đó chạy `python3 ai-website-master-builder/scripts/package_skill.py` để tạo file `.zip` mới nhất.
