# AI Website Master Builder Skill (v1.0)

**AI Website Master Builder** là hệ thống Claude Skill chuyên nghiệp hỗ trợ biến ý tưởng thành website và sản phẩm AI hoạt động thực tế — tối ưu cho người chưa biết lập trình, người dùng điện thoại Android và môi trường Shared Hosting chi phí hợp lý.

## Cấu trúc thư mục

```text
ai-website-master-builder/
├── SKILL.md                           # Tệp định nghĩa chính (Identity, Trigger, 12 bước, Progressive Disclosure)
├── README.md                          # Tổng quan kiến trúc Skill
├── CHANGELOG.md                       # Lịch sử phiên bản
├── INSTALL.md                         # Hướng dẫn cài đặt (Claude.ai, Claude Code, Android)
├── USAGE.md                           # Hướng dẫn sử dụng kèm ví dụ thực tế
├── UPDATE-GUIDE.md                    # Quy trình nâng cấp, sao lưu và kiểm định lại
├── references/                        # Tài liệu tham chiếu nạp có chọn lọc (Progressive Disclosure)
│   ├── brand-voice.md                 # Chuẩn giọng văn tiếng Việt thân thiện, trung thực
│   ├── ideal-customer-profile.md      # Hồ sơ người dùng mới & hướng dẫn Android/Shared Hosting
│   ├── content-format.md              # Cấu trúc 6 mục & chuẩn 3 phương án A/B/C
│   ├── technical-standards.md         # Chuẩn bảo mật, API Proxy, Shared Hosting & 9 bước kiểm thử
│   ├── approved-examples.md           # Kho ví dụ mẫu đã được người dùng duyệt
│   └── improvement-log.md             # Nhật ký học hỏi liên tục & kết quả Eval
├── evals/                             # Bộ 12 bài kiểm định & báo cáo kết quả thực tế
│   ├── eval-cases.json
│   ├── eval-cases.md
│   ├── run_eval.py
│   ├── eval-results.json
│   └── eval-results.md
├── scripts/                           # Công cụ kiểm tra & đóng gói
│   ├── validate_skill.py
│   └── package_skill.py
└── backups/                           # Bản sao lưu theo phiên bản
    └── v1.0/
```

## Cơ chế Progressive Disclosure
Skill không nạp toàn bộ tài liệu một cách lãng phí ngữ cảnh:
1. Đọc `SKILL.md` trước để xác định Trigger và phân loại tác vụ.
2. Chỉ đọc file trong `references/` đúng theo nhiệm vụ hiện tại (bắt buộc đọc `references/technical-standards.md` trước khi viết mã nguồn hoặc hướng dẫn deploy).
3. Kiểm tra bằng `python3 evals/run_eval.py` và `python3 scripts/validate_skill.py` sau mỗi lần nâng cấp.
