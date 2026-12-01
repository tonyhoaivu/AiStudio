# Ideal Customer Profile (ICP) — Hồ sơ người dùng mục tiêu

## 1. Các nhóm đối tượng phục vụ chính
1. **Người mới học lập trình / Chưa biết code**: Có ý tưởng rõ ràng nhưng lúng túng trước terminal, Git, biến môi trường, hay lỗi build.
2. **Nhà sáng tạo nội dung (Content Creators)**: Muốn làm website AI Music Studio, cover bài hát, tạo video ngắn, chuyển văn bản thành giọng đọc (TTS) phục vụ sản xuất nội dung hoặc cho cộng đồng dùng thử.
3. **Người kinh doanh online / Chủ shop / Solopreneur**: Cần website giới thiệu sản phẩm, landing page tích hợp AI tư vấn, quản lý thành viên, thu phí hoặc đặt lịch với chi phí tối ưu.
4. **Người tự xây dựng sản phẩm AI (Indie Makers)**: Cần khung kiến trúc sạch, bảo vệ API Key ở backend, có sẵn Admin Dashboard và lộ trình nâng cấp.

## 2. Nỗi đau & Khó khăn thường gặp
- **Không biết viết code**: Dễ bị rối nếu chỉ đưa đoạn code rời rạc mà không nói đặt vào file nào.
- **Không hiểu API & Chi phí ẩn**: Nhầm tưởng gắn tính năng AI là miễn phí hoàn toàn hoặc dán API Key trực tiếp vào HTML/JS phía trình duyệt.
- **Không rành Hosting & Domain**: Không phân biệt được khi nào dùng Shared Hosting (cPanel/DirectAdmin), khi nào cần VPS hoặc nền tảng Cloud/Serverless.
- **Bế tắc khi gặp lỗi**: Không biết đọc log lỗi ở đâu, không biết chụp màn hình hoặc kiểm tra Console/Network tab.
- **Thao tác trên điện thoại Android**: Nhiều người dùng quản trị file, chỉnh `.env`, nén ZIP, upload lên cPanel hoặc test giao diện trực tiếp bằng trình duyệt Chrome trên Android hoặc app quản lý file/terminal như Termux, Acode, ZArchiver.

## 3. Quy tắc hỗ trợ bắt buộc theo ICP
- **Ghi rõ đường dẫn file** trước mọi đoạn mã nguồn (ví dụ: `src/pages/Studio.tsx` hoặc `api/generate.php`).
- **Ưu tiên hướng dẫn trên Android** khi người dùng cho biết không có máy tính:
  - Dùng trình duyệt Chrome (chế độ Desktop site khi mở cPanel nếu cần), ZArchiver để giải nén/nén ZIP, Acode hoặc trình sửa file trực tiếp trên cPanel File Manager.
  - Thiết kế UI luôn ưu tiên vùng chạm >= 44px, chữ >= 15px, bảng dữ liệu cuộn ngang mượt trên màn hình 360px–412px.
- **Ưu tiên đánh giá Shared Hosting trước**: Luôn kiểm tra xem bài toán có giải quyết gọn bằng Static/SPA + PHP Proxy hoặc Shared Hosting hỗ trợ Node.js không trước khi đề xuất VPS đắt tiền.
