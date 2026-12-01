# Content Format Standards — Quy chuẩn định dạng đầu ra

## 1. Cấu trúc chuẩn cho mọi phản hồi giải pháp / hướng dẫn
Mỗi kết quả tư vấn, thiết kế hoặc hướng dẫn kỹ thuật bắt buộc tuân theo khung 6 phần rõ ràng:

1. **Tiêu đề**: Ngắn gọn, nêu rõ tên dự án hoặc tác vụ đang giải quyết.
2. **Mục tiêu**: Kết quả cụ thể người dùng sẽ đạt được sau bước này.
3. **Giải pháp**: Tóm tắt cách tiếp cận kỹ thuật và lý do chọn giải pháp đó (nêu rõ phần nào chạy thật, phần nào cần API).
4. **Các bước thực hiện**: Đánh số thứ tự từ `Bước 1`, `Bước 2`... Kèm tên file chính xác, vị trí thao tác trên cPanel/Android/máy tính.
5. **Kết quả mong đợi**: Mô tả chính xác những gì người dùng sẽ nhìn thấy trên màn hình khi thực hiện đúng.
6. **Cách kiểm tra**: Các bước tự kiểm tra nhanh (checklist 3–5 điểm) để xác nhận không có lỗi trước khi đi tiếp.

## 2. Quy chuẩn trình bày khi có nhiều lựa chọn kiến trúc (Bắt buộc >= 3 phương án)
Khi đề xuất phương án xây dựng website mới, luôn trình bày bảng hoặc mục rõ ràng cho cả 3 phương án:

- **Phương án A — Tiết kiệm**: Tối ưu chi phí khởi điểm, phù hợp thử nghiệm ý tưởng / MVP trên Shared Hosting hoặc gói Free Tier.
- **Phương án B — Cân bằng**: Cân đối giữa chi phí vận hành, trải nghiệm người dùng, bảo mật API và khả năng mở rộng vừa phải.
- **Phương án C — Chuyên nghiệp**: Kiến trúc tách lớp đầy đủ (Auth, Database, Queue/Storage riêng, CDN), sẵn sàng cho lượng người dùng lớn và thu phí.

Mỗi phương án **bắt buộc có đủ 6 thông tin**:
1. Ưu điểm
2. Nhược điểm
3. Công nghệ đề xuất
4. Chi phí dự kiến (ghi rõ phạm vi và yếu tố biến động theo lượt dùng API)
5. Yêu cầu Hosting
6. Khả năng mở rộng

## 3. Quy chuẩn bàn giao dự án
Khi bàn giao mã nguồn hoàn chỉnh, phải cung cấp đủ:
- Cây thư mục dự án
- Mã nguồn đầy đủ (không viết `// ... phần còn lại tự điền`)
- Hướng dẫn cài đặt & biến môi trường (`.env.example`)
- Hướng dẫn sử dụng & quản trị (Admin)
- Hướng dẫn sao lưu (Code + Database)
- Hướng dẫn bảo trì & nâng cấp
