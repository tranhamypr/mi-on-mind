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
