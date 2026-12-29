> **Khôi phục V5.2 full source sau khi upload nhầm:** đọc [HUONG-DAN-KHOI-PHUC-V5.2.md](HUONG-DAN-KHOI-PHUC-V5.2.md) trước. Đây là hướng dẫn ưu tiên cho gói full; các hướng dẫn patch/V3–V5 bên dưới có thể khác về cấu hình.

> **V5 Safe Admin:** đọc [HUONG-DAN-V5-SAFE-ADMIN.md](HUONG-DAN-V5-SAFE-ADMIN.md) trước khi cập nhật. Nội dung bên dưới là hướng dẫn lịch sử của bản V3; ưu tiên tài liệu V5.

# Mi on Mind — Storefront & Web Health · 29/12/2026

Bản cập nhật dành cho repository Mi on Mind đang hoạt động. Giữ nguyên thiết kế trang chủ gốc (logo, hero, ảnh, màu, bài viết, trắc nghiệm, tủ sách, AFF Master); thay header bằng một menu và thêm hai kệ ebook. Không có chuyên mục chăm sóc sức khỏe Mi Health.

## Đồng bộ một lần
1. Giải nén file ZIP. Upload toàn bộ nội dung vào repository hiện tại, giữ đúng thư mục public/, src/, tests/ và các file ở root. Không tạo thêm thư mục cha trong repo. Bản này cố ý KHÔNG chứa wrangler.jsonc để tránh ghi đè D1 ID, R2 binding hoặc cấu hình triển khai đang dùng. Không xóa repository hay database.
2. Nếu chưa chạy schema.sql ở các bản cũ, chạy toàn bộ schema.sql vào D1 hiện tại (chỉ CREATE IF NOT EXISTS, chạy lại được). Nếu đã có các bảng reader_* và ebook_orders thì không cần chạy lại. Không cần health-migration.sql; file này chỉ là stub để vô hiệu hóa migration cũ. Không xóa dữ liệu health_entries nếu đã tồn tại; chức năng độc giả và API cũ đã được gỡ.
3. Chờ Cloudflare deploy thành công. Mở /api/health; phiên bản phải là 2026.12.29-storefront. Mở trang chủ và Ctrl+F5.
4. Đăng nhập /admin.html, kiểm tra Web Health. Giữ nguyên ADMIN_PASSWORD và AFF_TOKEN. Kết quả cấu hình Google, payOS, AFF không chứng minh dịch vụ bên ngoài hoạt động thực tế.

## Kệ ebook và Admin
- Màn hình rộng: 4 thẻ mỗi hàng; điện thoại: 2. Trang chủ tối đa 8 sách xuất bản của mỗi danh mục; Xem tất cả mở trang đầy đủ.
- Admin > Ebook by Mi hoặc Sách Cổ Tinh Hoa > Tạo mới. Điền tiêu đề, tác giả, ảnh bìa dọc (khuyến nghị 2:3), mô tả, giới thiệu công khai, giá VND, URL PDF đọc thử riêng. Không nhập văn bản đầy đủ vào trường công khai. Với sách cổ, ghi nguồn và quyền sử dụng.
- Tải PDF bản đầy đủ qua nút upload riêng tư trong biểu mẫu. R2 EBOOKS phải được cấu hình trước, bucket private, không bật public access. Không upload PDF đầy đủ bằng kho media công khai.
- Đặt trạng thái Xuất bản, lưu. Sách nháp không hiện. Giá và nút Mua ebook hiện trực tiếp trên trang chủ. Nếu chưa đủ cấu hình thanh toán/file, nút chưa mở bán. Không có sản phẩm demo.

## Google OAuth
Giữ nguyên redirect URI đã tạo:
https://mi-on-mind.tranhamypr.workers.dev/api/reader/callback
Cloudflare Worker Variables and Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI (URI ở trên). OAuth loại Web application. Không đưa secrets vào GitHub.
Đăng nhập độc giả không cấp quyền Admin. Nếu đang mua sách và cần đăng nhập, hệ thống quay lại sách sau khi đăng nhập thành công.

## R2, payOS
Bảo toàn R2 binding EBOOKS đã có. Nếu chưa có, tạo bucket private và thêm binding vào cấu hình wrangler hiện đang dùng, ví dụ:
"r2_buckets": [{"binding":"EBOOKS","bucket_name":"mi-on-mind-ebooks"}]
Thiết lập riêng PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY. Không dùng lại secrets Dino trừ khi có chủ đích. Xác nhận đơn qua API payOS khi khách mở đơn hoặc tải file, chưa có webhook. Cần kiểm thử thanh toán thật giá nhỏ và kiểm tra tải file bằng hai tài khoản khác nhau trước mở bán. Có thể cập nhật trạng thái PENDING chậm nếu khách không mở lại đơn. Tài khoản mua mới phải sở hữu đơn mới được tải; đơn cũ chưa gắn tài khoản vẫn dùng token bí mật như trước.

## Web Health
- /api/health: trạng thái D1, tài nguyên, schema, R2 và mức sẵn sàng cấu hình; không xuất secrets.
- Admin > Web Health: chi tiết trạng thái, nút kiểm tra lại. configured nghĩa là có cấu hình, không có nghĩa là OAuth, payOS, AFF đã được kiểm thử trực tiếp. Không tạo đơn, không ghi dữ liệu kiểm tra.
- Chưa xác minh backup D1/R2 bên ngoài; backup JSON Admin hiện chỉ bao gồm records. Không báo backup đã hoạt động nếu chưa kiểm tra.

## Kiểm thử
Đã chạy node --check cho toàn bộ JS và script module trong HTML; tests/worker.test.mjs sử dụng SQLite (Node 24) và payOS giả lập, kiểm tra quyền sở hữu, số tiền, mã đơn, OAuth start, dữ liệu công khai và Web Health. tests/store.test.mjs kiểm tra render, số thẻ, trạng thái rỗng, nút đọc thử/mua và điều hướng khi chưa đăng nhập. Chưa kiểm thử giao diện bằng Chromium vì môi trường không có binary trình duyệt; chưa chạy thật Cloudflare, Google hoặc payOS.
