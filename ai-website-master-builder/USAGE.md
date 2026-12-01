# Hướng dẫn sử dụng (USAGE.md)

## 1. Khi nào Skill tự kích hoạt?
Chỉ cần nói rõ nhu cầu làm, sửa, kiểm tra hoặc đưa website lên mạng. Ví dụ câu lệnh mẫu cho người mới:

- **Làm web AI Music Studio**:
  > *"Tôi muốn làm một website AI Music Studio cho phép người dùng nhập lời bài hát để tạo nhạc và cover bài hát. Tôi chỉ có điện thoại Android và muốn dùng Shared Hosting tiết kiệm."*
- **Làm web chuyển văn bản thành giọng đọc (TTS)**:
  > *"Hướng dẫn tôi tạo web chuyển văn bản thành giọng đọc tiếng Việt có trang quản trị và giới hạn lượt dùng cho thành viên."*
- **Kiểm tra phương án không cần API**:
  > *"Tôi muốn làm web âm nhạc nhưng không muốn dùng API trả phí, phần nào làm được thật và phần nào không?"*
- **Nhờ sửa lỗi & deploy cPanel trên Android**:
  > *"Website của tôi bị lỗi khi bấm Đăng nhập, tôi chỉ có điện thoại Android và hosting cPanel, hãy chỉ tôi cách kiểm tra và sửa từng bước."*

---

## 2. Quy trình phối hợp 4 chặng để ra sản phẩm thật
1. **Chặng 1 — Chốt phương án (Bước 1–4)**: Skill sẽ phân tích yêu cầu và đưa ra 3 phương án **A (Tiết kiệm)**, **B (Cân bằng)**, **C (Chuyên nghiệp)**. Bạn chọn 1 phương án phù hợp ngân sách trước khi viết code.
2. **Chặng 2 — Thiết kế & Viết mã nguồn (Bước 5–8)**: Skill đọc `references/technical-standards.md`, xây dựng cây thư mục, tách API Key ra backend và phân rõ phần chạy thật vs phần cần API.
3. **Chặng 3 — Kiểm thử & Sửa lỗi (Bước 9–10)**: Skill hướng dẫn bạn kiểm thử đủ 9 hạng mục (giao diện Android, đăng nhập, database, bảo mật, lỗi mạng...).
4. **Chặng 4 — Triển khai & Bàn giao (Bước 11–12)**: Hướng dẫn trỏ Domain, bật SSL, cấu hình `.env`, upload lên Shared Hosting hoặc Cloud và sao lưu định kỳ.

---

## 3. Cách sử dụng tính năng tự học (Continuous Learning)
- Khi một câu trả lời hoặc kiến trúc của Skill giúp bạn chạy thành công, hãy phản hồi:
  > *"Kết quả này rất tốt, hãy lưu vào approved-examples và đề xuất quy tắc tái sử dụng."*
- Skill sẽ **xin phép bạn trước**, sao lưu bản cũ vào `backups/`, cập nhật `references/approved-examples.md` + `references/improvement-log.md` rồi chạy lại `evals/run_eval.py`.
