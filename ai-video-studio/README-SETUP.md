# HƯỚNG DẪN CÀI ĐẶT & TRIỂN KHAI AI VIDEO STUDIO (PHIÊN BẢN 1)

Tài liệu này hướng dẫn từng bước đơn giản cho người mới lập trình chạy **AI Video Studio** trên máy tính Windows bằng **XAMPP** và đưa lên **Shared Hosting (cPanel/DirectAdmin)**.

> **Minh bạch kỹ thuật**: Phiên bản 1 sử dụng trình dựng video bằng HTML5 Canvas + **FFmpeg** (tạo video từ ảnh, mẫu văn bản, chữ chuyển động, nhạc nền, phụ đề `.srt` và xuất file `.mp4`). Chưa tích hợp mô hình AI tự sinh cảnh quay từ câu lệnh tự do.

---

## GIAI ĐOẠN 1: CÀI ĐẶT TRÊN MÁY TÍNH WINDOWS (XAMPP + FFMPEG)

### Bước 1: Cài đặt XAMPP (PHP 8.2 trở lên)
1. Tải **XAMPP for Windows (PHP 8.2)** tại trang chủ `apachefriends.org`.
2. Cài đặt vào thư mục mặc định `C:\xampp`.
3. Mở **XAMPP Control Panel**, bấm **Start** ở 2 dòng:
   - **Apache**
   - **MySQL**

### Bước 2: Đưa mã nguồn vào XAMPP
1. Giải nén file ZIP `ai-video-studio-v1.0.zip`.
2. Chép thư mục `ai-video-studio` vào đúng đường dẫn:
   `C:\xampp\htdocs\ai-video-studio`

### Bước 3: Tạo cơ sở dữ liệu MySQL
1. Trên XAMPP Control Panel, bấm nút **Admin** ở dòng **MySQL** (hoặc mở trình duyệt vào `http://localhost/phpmyadmin`).
2. Bấm tab **Import** (Nhập) ở thanh trên cùng.
3. Chọn tệp `C:\xampp\htdocs\ai-video-studio\database\schema.sql`.
4. Kéo xuống dưới bấm nút **Import / Go** để tạo database `ai_video_studio` và các bảng dữ liệu.

### Bước 4: Cài FFmpeg để xuất file MP4 (Khuyên dùng)
1. Tải bản FFmpeg Windows (`ffmpeg-release-essentials.zip`) từ `gyan.dev/ffmpeg/builds/`.
2. Giải nén và đổi tên thư mục sao cho có đúng tệp `C:\ffmpeg\bin\ffmpeg.exe`.
3. Hệ thống đã cấu hình tự động tìm `C:\ffmpeg\bin\ffmpeg.exe` mà bạn không cần chỉnh sửa biến môi trường Windows phức tạp.
*(Nếu bạn chưa cài FFmpeg, trang Studio vẫn chạy được xem trước và cho phép ghi video WebM trực tiếp trên trình duyệt).*

---

## GIAI ĐOẠN 2: KHỞI CHẠY WEBSITE

1. Kiểm tra file `C:\xampp\htdocs\ai-video-studio\config\config.php` (mặc định đã khớp XAMPP: `db_host = 127.0.0.1`, `db_user = root`, `db_pass = ''`).
2. Mở trình duyệt Chrome/Edge và truy cập:
   - Tài khoản thành viên: `http://localhost/ai-video-studio/register.php`
   - Thiết lập tài khoản Quản trị (Admin) lần đầu: `http://localhost/ai-video-studio/admin_setup.php` (tên đăng nhập mặc định là `admin`, bạn tự đặt mật khẩu riêng; trang thiết lập sẽ tự khóa ngay sau khi tạo xong).
3. Với thành viên: điền họ tên, email, mật khẩu (>= 8 ký tự), giữ nguyên ô **"Tạo sẵn 1 dự án mẫu (DỮ LIỆU DEMO)"** rồi bấm **Đăng ký tài khoản**.
4. Khi đã tạo Admin xong, bạn có thể đăng nhập bất kỳ lúc nào tại `login.php` bằng tên đăng nhập `admin` và mật khẩu đã đặt (hoặc cấu hình biến môi trường `ADMIN_PASSCODE` trên hosting).

---

## GIAI ĐOẠN 3: TRUY CẬP VÀ KIỂM TRA 10 CHỨC NĂNG

Hãy tự kiểm tra tuần tự theo danh sách sau:
1. **Dashboard (`index.php`)**: Xem 4 ô thống kê và danh sách dự án gần đây có gắn nhãn `DỮ LIỆU DEMO`.
2. **Đăng ký & Đăng nhập (`register.php`, `login.php`)**: Thử đăng xuất rồi đăng nhập lại bằng tài khoản vừa tạo.
3. **Quản lý tài khoản (`account.php`)**: Thử đổi tên hiển thị, đổi mật khẩu và xem bảng kiểm tra phiên bản PHP / FFmpeg.
4. **Tạo video từ hình ảnh (`studio.php`)**: Chọn chế độ *Từ hình ảnh*, tải lên 2–3 ảnh JPG/PNG, tick chọn các ảnh đó.
5. **Tạo video từ văn bản theo mẫu**: Chuyển sang chế độ *Văn bản theo mẫu*, đổi màu phông nền (`Cobalt Night`, `Emerald Studio`...).
6. **Chữ chuyển động**: Vào tab *Chữ động*, nhập tiêu đề và chọn kiểu `Trượt từ dưới lên`, bấm *Phát xem trước* để thấy chữ chuyển động trên Canvas.
7. **Nhạc nền**: Vào tab *Nhạc nền*, tải lên 1 tệp `.mp3` và chọn vào danh sách.
8. **Phụ đề**: Vào tab *Phụ đề*, bấm *Tạo nhanh từ nội dung* và xem phụ đề hiện ở cạnh dưới khung hình xem trước; kéo thanh **Timeline** để kiểm tra từng giây.
9. **Thư viện video (`library.php`)**: Bấm *Lưu dự án*, sau đó bấm *Xuất video MP4 (FFmpeg)* và mở sang *Thư viện Video*.
10. **Tải video MP4**: Bấm nút **Tải MP4** để tải tệp `.mp4` về máy tính hoặc điện thoại Android và mở xem thử.

---

## GIAI ĐOẠN 4: SỬA LỖI THƯỜNG GẶP

- **Lỗi "Không kết nối được MySQL"**: Kiểm tra MySQL trong XAMPP đã bấm Start (hiện màu xanh) chưa, và đã import `database/schema.sql` chưa.
- **Lỗi không upload được file nhạc/ảnh lớn**: Mở XAMPP -> dòng Apache bấm **Config -> PHP (php.ini)** -> tìm `upload_max_filesize` và `post_max_size`, sửa thành `20M`, lưu file rồi Restart Apache.
- **Lỗi "Chưa phát hiện FFmpeg"**: Kiểm tra lại đúng đường dẫn `C:\ffmpeg\bin\ffmpeg.exe` xem file `.exe` có nằm đúng trong `bin` không.
- **Mở trên điện thoại Android trong cùng Wi-Fi**: Xem địa chỉ IPv4 của máy tính (gõ `ipconfig` trong CMD, ví dụ `192.168.1.15`), rồi trên Chrome điện thoại Android mở `http://192.168.1.15/ai-video-studio/`.

---

## GIAI ĐOẠN 5: ĐÓNG GÓI ZIP

1. Mở thư mục `C:\xampp\htdocs\ai-video-studio`.
2. **Xóa sạch** các file thử nghiệm không cần đưa lên mạng trong `uploads/images/`, `uploads/audio/`, `uploads/renders/` (giữ lại file `.htaccess`).
3. Chọn tất cả các file/thư mục bên trong `ai-video-studio` -> Chuột phải -> **Compress to ZIP file** (nén thành `ai-video-studio.zip`). *(Lưu ý: Nén các file bên trong để khi giải nén lên `public_html` không bị lồng thêm 1 cấp thư mục thừa).*

---

## GIAI ĐOẠN 6: ĐƯA LÊN SHARED HOSTING (CPANEL)

1. Đăng nhập **cPanel** của Shared Hosting -> chọn **PHP Selector** (hoặc MultiPHP Manager) và chọn phiên bản **PHP 8.2** trở lên.
2. Vào **MySQL Databases**:
   - Tạo Database mới (ví dụ `u123_aivideo`).
   - Tạo User mới + mật khẩu mạnh, rồi **Add User to Database** với quyền **ALL PRIVILEGES**.
3. Vào **phpMyAdmin** trên cPanel -> chọn Database vừa tạo -> **Import** file `database/schema.sql` (nếu Hosting báo lỗi quyền `CREATE DATABASE`, hãy xóa 2 dòng `CREATE DATABASE` và `USE` ở đầu file rồi import lại).
4. Vào **File Manager -> `public_html/`**:
   - Upload file `ai-video-studio.zip` và bấm **Extract**.
   - Mở sửa file `config/config.php`: điền đúng `db_name`, `db_user`, `db_pass` vừa tạo ở Bước 2 và đổi `app_url` thành tên miền thật `https://tenmiencuaban.com`.
5. Vào **SSL/TLS Status** (hoặc Let's Encrypt) trên cPanel để bật **HTTPS** miễn phí cho tên miền.
6. Truy cập `https://tenmiencuaban.com/account.php` để kiểm tra xem gói Shared Hosting có hỗ trợ FFmpeg hay không:
   - Nếu có: xuất MP4 trực tiếp trên server.
   - Nếu Shared Hosting khóa `proc_open` / không có FFmpeg: hệ thống sẽ tự thông báo và cho phép người dùng xuất video trực tiếp bằng trình duyệt mà không báo lỗi chết trang.
