# Mi on Mind V5.1 – Danh mục bài viết
Patch trên V5 Safe Admin, ngày 29/12/2026. Bản này không phải source đầy đủ và chưa triển khai production.

## Cập nhật chỉ các file trong ZIP
1. Sao lưu D1, R2 và giữ commit GitHub hiện tại. Giải nén ZIP, mở repository hiện tại đang chạy V5, upload đúng đường dẫn file trong gói patch. Không xóa những file khác trên repository.
2. Gói không có wrangler.jsonc, worker.js, migration, schema.sql, src/commerce.js, src/records.js hoặc file cấu hình. Không cần chạy SQL, không thay D1, R2 EBOOKS (mi-on-mind-ebooks), PayOS, OAuth và AFF. Các tuyến bài viết sử dụng /bai-viet/* đã được cấu hình trong V5.
3. Commit và đợi Cloudflare deploy. Ctrl+F5. Mở /api/health: version 2026.12.29-safe-admin-v5.1; kiểm tra media, payos, schema vẫn true (đây là kiểm tra cấu hình).
4. Admin > Bài viết > Tạo mới/Sửa. Chọn một danh mục có sẵn. Lưu chính thức mới cập nhật bài đang xuất bản. Lọc danh sách theo danh mục hoặc chưa phân loại. Mọi cơ chế Safe Update, Draft, Revision, Recycle Bin giữ nguyên.
5. Mở trang chủ > Những điều Mi quan tâm hoặc Khám phá theo sở thích. Bấm một chủ đề: URL /bai-viet/chu-de/<slug>. Menu Bài viết và Xem tất cả dẫn /bai-viet/chu-de. Tủ sách vẫn dẫn thư viện sách; shortcut Tâm lý & Chữa lành dẫn chủ đề Chữa lành & IFS. Trắc nghiệm vẫn có mục riêng.
6. Web Health có thêm kiểm tra danh mục bài viết và SEO trang chủ đề. Các chủ đề không có bài công khai vẫn mở được để chuẩn bị nội dung, nhưng đặt noindex và chưa lên sitemap. Khi xuất bản bài đúng chủ đề, URL chủ đề sẽ tự có trong sitemap.

## 11 danh mục chính
- Làm mẹ hạnh phúc
- Phát triển bản thân
- Sách & văn học
- Nuôi dạy con
- Chữa lành & IFS
- Hôn nhân
- Đạo Phật
- Chủ nghĩa Khắc kỷ
- Triết học
- Sống khỏe
- Xinh Đẹp Mỗi Ngày

Danh mục là dropdown dùng chung với homepage và trang công khai. Có một danh mục trên mỗi bài; không tự tạo thêm danh mục trùng. Bài cũ chưa gán danh mục vẫn ở trang tất cả bài viết; Admin có bộ lọc chưa phân loại. Một số tên cũ tương đương (ví dụ Làm mẹ, Khắc kỷ, Tâm lý & Chữa lành) được nhận diện để lọc mà không sửa giá trị đã lưu. Tên chưa nhận diện hoặc tên trong bản nháp cũ vẫn có option riêng, giữ nguyên cho đến khi Admin chủ động chọn. Không chỉnh sửa hàng loạt.

## Kiểm thử
npm run check và npm test chạy đạt trên source V5 + patch. Kiểm tra các route, 11 danh mục, chọn danh mục, giữ nguyên tên cũ/nháp, chỉ thay đổi field category, lọc/tìm kiếm, sitemap, ẩn nháp/rác, SEO và các bộ test V5 về quyền sở hữu và PayOS mô phỏng. Script module inline của index.html cũng được node --check. Chưa kiểm thử trực quan trình duyệt thực, chưa deploy hoặc thực hiện giao dịch thực tế bằng bản V5.1.
