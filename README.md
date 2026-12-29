# MI ON MIND STUDIO MASTER — foundation 0.1

Bản mã nguồn khởi đầu độc lập, chưa phải V1.0 thương mại hoàn chỉnh. Không sửa Dino Learning.

## Triển khai thử nghiệm
1. Tạo repository private `mi-on-mind`, upload toàn bộ nội dung thư mục này (không upload thư mục cha).
2. Tạo D1 `mi-on-mind-db` trên Cloudflare, sao chép Database ID vào `wrangler.jsonc` thay `REPLACE_WITH_D1_ID`. Không dùng database Dino.
3. Trong D1 Console chạy toàn bộ `schema.sql` một lần. Hoặc CLI: `npx wrangler d1 execute mi-on-mind-db --remote --file=schema.sql`.
4. Kết nối repo với Worker mới `mi-on-mind`, deploy command `npx wrangler deploy`. Không dùng Worker Dino.
5. Trong Worker Settings > Variables and Secrets, thêm secret `ADMIN_PASSWORD` (mật khẩu ngẫu nhiên tối thiểu 16 ký tự). Không commit mật khẩu. Mở `/admin.html` để đăng nhập.
6. Kiểm tra tạo sách, bài viết, test nháp rồi xuất bản. Không nhập dữ liệu thật nhạy cảm trước khi kiểm thử bảo mật.

## Đã có mã
CRUD nội dung, đăng nhập một admin qua secret/cookie, Basic/Advanced, sách và link Affiliate, bài viết văn bản, test tổng điểm/nhóm/đảo điểm, import CSV đơn giản từ Excel, media D1 <=900KB/file, thứ tự section, bật tắt nhóm nội dung, SEO fields, QC cơ bản, backup JSON nội dung, planner dạng danh sách, đếm lượt click/test, nhật ký và hồ sơ Part lưu localStorage. Premium được ẩn khỏi public. Các menu chưa hoàn chỉnh không được xem là tính năng đã hoàn thành.

## Chưa hoàn thành / cần kiểm thử
- XLSX trực tiếp, editor rich text, menu/category liên kết động, SEO HTML từng bài, xuất bản tĩnh, ảnh tự nén, media library, lịch kéo thả, backup media, phân quyền, rate limit đăng nhập/event, CSRF kiểm thử, kiểm thử Worker/D1 thật.
- Bản đồ IFS trực quan, hành trình từng ngày, thành viên, thanh toán, thống kê quota API. Chưa thu tiền. Không có AI API.
- Public hiện gọi API đọc nội dung mỗi lần tải (cache header 60 giây, chưa có cache edge chủ động). Chưa đạt kiến trúc Static First hoàn chỉnh. D1 lưu media chỉ phù hợp thử nghiệm file nhỏ. Không bật R2 hay dịch vụ trả phí.
- Nhật ký localStorage không mã hóa, không đồng bộ, có thể mất khi xóa dữ liệu trình duyệt. Không dùng thiết bị chung.
- Backup chỉ records, không gồm media/metrics/session. Restore tối đa 500 bản ghi, ghi đè ID trùng.
- Cần kiểm tra điều khoản và bản quyền bộ test, không dùng để chẩn đoán.

## Nâng cấp ebook / Mi Health
- Giữ nguyên D1 ID và AFF. Backup D1 trước khi cập nhật; chạy lại schema.sql (chỉ CREATE IF NOT EXISTS).
- Tạo R2 bucket riêng tư `mi-on-mind-ebooks`, không bật public access. Thêm binding EBOOKS trong wrangler.jsonc: `"r2_buckets": [{"binding":"EBOOKS","bucket_name":"mi-on-mind-ebooks"}]` ở cấp root trước khi deploy. R2 có thể phát sinh phí. Không upload bản full qua Kho hình ảnh công khai.
- Thêm secrets PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY riêng cho Mi. Không đưa secret vào GitHub. Không cần webhook ở phiên bản này: trạng thái được kiểm tra trực tiếp từ API payOS khi khách quay lại hoặc tải sách. Admin chỉ hiển thị trạng thái đã được xác nhận khi khách kiểm tra.
- Admin: Ebook by Mi / Sách Cổ Tinh Hoa: tạo nháp, nhập giá, ảnh, nguồn, URL PDF đọc thử (file riêng), upload PDF full vào R2, lưu rồi xuất bản. Mi Health quản lý nội dung sức khỏe tinh thần và liên kết công cụ hiện có. Chỉ xuất bản bản dịch có quyền sử dụng phù hợp.
- Kiểm thử staging trước khi thu tiền: tạo đơn, hủy, thanh toán thật giá nhỏ, xác minh số tiền, thử tải trước/sau thanh toán, kiểm tra AFF và dữ liệu cũ. Link đơn hàng là khóa truy cập riêng tư, không chia sẻ. Chưa có gửi email, tài khoản khách, webhook, hoàn tiền tự động hoặc backup R2. Chưa kiểm thử payOS/Cloudflare trực tiếp.

## Google cho độc giả
Chạy reader-migration.sql trên D1 hiện tại (hoặc schema.sql đầy đủ). Tạo OAuth client loại Web application, redirect URI chính xác https://TEN-MIEN/api/reader/callback. Thiết lập GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI trên Worker. Admin giữ nguyên. Đơn mới gắn với Google sub; đơn cũ vẫn dùng token riêng, không tự gán theo email. Nhật ký cũ vẫn lưu cục bộ, chưa đồng bộ tài khoản. Kiểm thử OAuth và payOS thực tế trước khi bán.

## Mi Health upgrade
Chạy schema.sql trên D1 hiện tại (hoặc health-migration.sql nếu đã chạy schema và reader migration trước đó). Không xóa bảng. Trang /health.html có check-in, nhật ký theo ngày, biểu đồ 7/30 ngày, sửa/xóa và bài thở. Admin Mi Health thêm URL app/video/audio và ID nội dung liên quan, xuất bản để hiển thị. Chỉ liên kết media, chưa có upload audio/video trực tiếp. Nhật ký mới tách khỏi records/admin backup; không nhập tự động nhật ký localStorage cũ. Dữ liệu không mã hóa đầu cuối, người có quyền D1 vẫn có thể truy cập. Kiểm thử hai tài khoản Google và xóa nhật ký trước khi dùng thật. Chưa kiểm thử trình duyệt hoặc Cloudflare trực tiếp. R2 binding vẫn cần cấu hình như hướng dẫn trên; giữ nguyên cấu hình R2 đang dùng nếu đã tạo.
