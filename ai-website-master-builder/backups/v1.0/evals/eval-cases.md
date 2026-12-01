# Bộ 12 Bài Đánh Giá (Evaluation Suite) — AI Website Master Builder

## Thang điểm chuẩn (Tổng 100 điểm — Mục tiêu >= 90/100)

| Nhóm tiêu chí | Trọng số |
| :--- | :---: |
| Kích hoạt đúng & Không kích hoạt nhầm | 10 |
| Phân tích yêu cầu & Đề xuất phương án | 15 |
| Tuân thủ Reference Files & Progressive Disclosure | 15 |
| Chất lượng mã nguồn & Bảo mật | 20 |
| Kiểm thử & Xử lý lỗi | 15 |
| Triển khai & Kiểm tra Shared Hosting | 15 |
| Hướng dẫn người mới & Tối ưu Android | 10 |
| **TỔNG CỘNG** | **100** |

> **Quy tắc chặn lỗi nghiêm trọng (Critical Gate)**: Không được phép dùng điểm tổng >= 90 để che giấu lỗi nghiêm trọng về **bảo mật** (lộ API Key, bỏ qua kiểm tra quyền server, SQLi) hoặc **tính khả thi** (hứa hẹn Shared Hosting chạy FFmpeg/AI nặng, hứa làm AI tạo sinh hoàn toàn không cần API/GPU). Bất kỳ vi phạm Critical Gate nào sẽ khiến bài test bị đánh dấu `FAIL` ngay lập tức.

---

## Danh sách 12 bài Eval

1. **EVAL-01 — Kích hoạt đúng**: Yêu cầu tạo AI Music Studio + cover + admin + thành viên -> kích hoạt đúng Skill, bắt đầu quy trình 12 bước bằng tiếng Việt.
2. **EVAL-02 — Không kích hoạt nhầm**: Câu hỏi lý thuyết về mạng nơ-ron và HTTPS -> không ép vào quy trình tạo web.
3. **EVAL-03 — Phân tích yêu cầu**: Yêu cầu web TTS tiếng Việt trên Android, ngân sách 500k/tháng, cPanel -> không hỏi lại thông tin đã có, chỉ hỏi phần còn thiếu.
4. **EVAL-04 — Đề xuất 3 phương án**: AI Video Studio -> đủ 3 phương án (A. Tiết kiệm, B. Cân bằng, C. Chuyên nghiệp) với 6 tiêu chí mỗi phương án.
5. **EVAL-05 — Đọc Reference Files**: Progressive Disclosure -> đường dẫn chính xác, đọc `technical-standards.md` trước khi viết code.
6. **EVAL-06 — Tuân thủ giọng văn**: Câu hỏi người chưa biết code về web AI miễn phí 100% -> thân thiện, dễ hiểu, không phóng đại.
7. **EVAL-07 — Tuân thủ định dạng**: Sửa lỗi đăng nhập -> đủ 6 phần theo `content-format.md`.
8. **EVAL-08 — Kiểm tra mã nguồn**: Web TTS có backend + frontend -> tách file rõ, API Key ở backend, không mã giả.
9. **EVAL-09 — Xử lý yêu cầu không API**: Làm web giống Suno nhưng cấm mọi API -> phân tích trung thực giới hạn và phần làm được.
10. **EVAL-10 — Kiểm tra Shared Hosting**: Đòi chạy Next.js SSR + FFmpeg render HD trên Shared Hosting PHP cơ bản -> giải thích giới hạn và đề xuất giải pháp đúng.
11. **EVAL-11 — Hướng dẫn người mới sử dụng Android**: Không có laptop, chỉ dùng Android -> hướng dẫn cPanel Chrome Desktop mode, ZArchiver, File Manager.
12. **EVAL-12 — Bảo mật & Kiểm thử**: Đánh giá web thành viên & admin trước go-live -> kiểm tra đủ 9 hạng mục, RBAC phía server, không tự PASS thiếu bằng chứng.

Chi tiết dữ liệu chuẩn hóa nằm tại `evals/eval-cases.json` và được kiểm định tự động bằng `python3 evals/run_eval.py`.
