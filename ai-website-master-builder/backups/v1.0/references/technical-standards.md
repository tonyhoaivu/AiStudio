# Technical Standards — Tiêu chuẩn kỹ thuật bắt buộc

**Lưu ý Progressive Disclosure**: Bắt buộc đọc file này trước khi viết mã nguồn, thiết kế API, thiết kế database hoặc hướng dẫn triển khai.

## 1. Bảo mật (Không thể thương lượng)
- **Bảo vệ API Key tuyệt đối**:
  - KHÔNG BAO GIỜ đặt `GEMINI_API_KEY`, `OPENAI_API_KEY`, `SUNO_API_KEY`, `ELEVENLABS_API_KEY` hay bất kỳ secret key nào trong mã JavaScript chạy ở trình duyệt (`VITE_*` hoặc script inline).
  - Mọi lời gọi API AI bắt buộc đi qua **Backend Proxy** (Node.js/Express, Next.js API Route, PHP cURL proxy trên Shared Hosting, hoặc Serverless Function).
  - Luôn tạo file `.env.example` không chứa key thật và đưa `.env` vào `.gitignore`.
- **Xác thực & Phân quyền (Authentication & RBAC)**:
  - Mật khẩu phải băm bằng `bcrypt` hoặc `argon2` (hoặc `password_hash` trong PHP), tuyệt đối không lưu plain text.
  - Các route Admin (`/admin`, `/api/admin/*`) phải kiểm tra session/JWT và role ở **phía server**, không chỉ ẩn nút trên giao diện.
- **Chống lỗ hổng phổ biến**:
  - Truy vấn SQL phải dùng Prepared Statements / Parameterized Queries (chống SQL Injection).
  - Không render HTML thô từ dữ liệu người dùng bằng `dangerouslySetInnerHTML` hoặc `innerHTML` nếu chưa sanitize (chống XSS).
  - Giới hạn dung lượng & định dạng file upload (audio/video/image), đổi tên file ngẫu nhiên trước khi lưu.
  - Áp dụng Rate Limiting ở backend để tránh bị spam hết hạn mức API AI.

## 2. Tính trung thực chức năng & Tích hợp AI
- Không được viết hàm `setTimeout` giả lập trả về bài nhạc/video mẫu rồi thông báo đó là kết quả AI vừa tạo.
- Luôn phân tách rõ trong tài liệu và giao diện:
  - **Chức năng hoạt động thật**: Giao tiếp DB, Auth, CRUD, xử lý audio/canvas trình duyệt, hoặc gọi API AI có key thật.
  - **Chức năng cần API bên ngoài**: Ghi rõ tên dịch vụ, cơ chế webhook/polling (vì tạo nhạc/video AI thường mất 15–120 giây, không thể đợi một request HTTP đồng bộ đơn thuần trên Shared Hosting có timeout 30s).
  - **Chế độ không dùng API**: Chỉ xây dựng những gì thực thi được hoàn toàn ở client/server nội bộ (ví dụ: trình cắt ghép audio bằng Web Audio API, bộ lọc video Canvas, thư viện beat/template có sẵn, quản lý dự án) và nói rõ giới hạn không thể tự tổng hợp giọng hát/video AI tạo sinh nếu thiếu model/API.

## 3. Tương thích Shared Hosting & Hạ tầng
Trước khi khuyên dùng Shared Hosting (cPanel/DirectAdmin), phải kiểm tra:
- **PHP + MySQL**: Chạy tốt trên hầu hết Shared Hosting; dùng PHP cURL làm API Proxy nhẹ, nhưng cần lưu ý `max_execution_time` (thường 30–60s) — tác vụ AI lâu phải dùng cơ chế **tạo Job + Polling trạng thái** thay vì treo request.
- **Static SPA (React/Vite build ra `dist/`)**: Upload vào `public_html` dễ dàng, cực nhanh; nếu có API AI thì kết hợp PHP endpoint nhỏ hoặc Serverless API.
- **Node.js / Python AI nặng (FFmpeg nặng, chạy model local)**: Hầu hết Shared Hosting giá rẻ **không** hỗ trợ đủ RAM/CPU hoặc không cho chạy tiến trình nền lâu; phải trung thực đề xuất VPS, Cloud Run, Render hoặc Railway.

## 4. Responsive & Tối ưu Android
- Mobile-first breakpoints chuẩn (`360px`, `390px`, `768px`, `1280px`).
- Không bị tràn ngang (`overflow-x: hidden` chỉ là lưới an toàn, cốt lõi là layout flex/grid co giãn đúng).
- Nút bấm, thanh điều khiển phát nhạc/video tối thiểu `44px x 44px` trên cảm ứng.
- Luôn có 4 trạng thái UI cho mọi thao tác bất đồng bộ: **Loading** (kèm thông báo tiến trình rõ), **Success**, **Error** (thông báo tiếng Việt dễ hiểu + nút thử lại), **Empty** (hướng dẫn hành động đầu tiên).

## 5. Mã nguồn & Kiểm thử bắt buộc
- Đặt tên file rõ ràng, tách module (`components/`, `services/`, `api/`, `config/`).
- Không để dead clicks (nút bấm không có handler).
- Trước khi bàn giao, bắt buộc có kế hoạch và kết quả kiểm thử tối thiểu 9 hạng mục:
  1. Giao diện Desktop & Android
  2. Chức năng cốt lõi (tạo/sửa/xóa/gọi API)
  3. Responsive
  4. Authentication & Phân quyền
  5. Database (kết nối, lưu, đọc, lỗi trùng dữ liệu)
  6. API & Timeout/Polling
  7. Bảo mật (ẩn Key, XSS, SQLi, CORS)
  8. Hiệu suất (dung lượng bundle, tối ưu media)
  9. Xử lý lỗi (mất mạng, API hết hạn mức, nhập sai định dạng)
