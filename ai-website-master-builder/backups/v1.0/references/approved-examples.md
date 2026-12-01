# Approved Examples — Kho ví dụ chuẩn đã được phê duyệt

> **Quy tắc**: Chỉ thêm ví dụ mới vào file này sau khi người dùng xác nhận hài lòng và đồng ý lưu trong quy trình Continuous Learning. Không lưu API Key, mật khẩu hoặc thông tin cá nhân nhạy cảm.

---

## EX-001
- **ID**: EX-001
- **Ngày**: 2026-11-30
- **Loại dự án**: AI Audio Studio / Trình tạo nhạc & cover (Tư vấn kiến trúc + Triển khai MVP)
- **Yêu cầu mẫu**: "Tôi muốn làm một website AI Music Studio cho người dùng nhập lời bài hát để tạo nhạc, chạy được trên điện thoại Android và tiết kiệm chi phí hosting."
- **Kết quả được duyệt**:
  - Đã phân tích rõ 3 phương án: (A) Static Frontend + PHP Proxy trên Shared Hosting + API tạo nhạc bên ngoài; (B) React + Node.js/Express + SQLite/Postgres + Webhook polling; (C) Kiến trúc chuyên nghiệp với Cloud Storage (R2/S3) + Queue xử lý bất đồng bộ + hệ thống Credit thành viên.
  - Giải thích trung thực rằng trình duyệt và Shared Hosting không tự sinh nhạc AI từ văn bản nếu không gọi API mô hình âm nhạc (hoặc GPU server riêng), đồng thời cung cấp kiến trúc Job ID + Polling để không bị timeout 30s trên Shared Hosting.
  - Hướng dẫn chi tiết cách kiểm tra và thao tác file ZIP/cPanel trên Android.
- **Điểm tốt**:
  - Minh bạch chi phí API theo từng bài hát, không hứa miễn phí vô hạn.
  - Bảo vệ API Key hoàn toàn ở server proxy.
  - Trình bày 6 mục chuẩn theo `content-format.md` bằng tiếng Việt dễ hiểu.
- **Quy tắc có thể tái sử dụng**:
  - Với mọi tác vụ AI sinh media nặng (nhạc, video, giọng nói dài), luôn thiết kế luồng `Tạo Job -> Trả job_id -> Client polling mỗi 3–5 giây` để tương thích timeout ngắn của Shared Hosting/Serverless.
- **Những điều cần tránh**:
  - Tránh gọi API AI trực tiếp từ JavaScript client.
  - Tránh dùng `setTimeout` trả về file MP3 cố định rồi gọi đó là "AI vừa sáng tác".
