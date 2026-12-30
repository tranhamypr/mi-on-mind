# Mi on Mind V5.11 FULL — 30/12/2026
## Điểm mới
- Góc nghệ thuật trang chủ: 8 danh mục mặc định với 8 tông màu gallery, biểu tượng sẵn có, nút điều hướng mới, 4 cột desktop / 2 cột điện thoại; đồng bộ với trang danh mục và thẻ tác phẩm.
- Studio: chọn JPG/PNG/WebP trong quản lý tác phẩm để tự tải; ảnh vượt 900 KB được nén WebP ngay trên trình duyệt. Có xem trước và báo lỗi nếu không đọc được. Sau khi ảnh mở được, chọn trạng thái Xuất bản rồi Lưu chỉnh sửa để cập nhật nội dung.
- Media: kiểm tra chữ ký định dạng, trả đúng MIME và dữ liệu BLOB; hỗ trợ URL media cũ có phần mở rộng, ID UUID, ảnh trong các trường image/imageUrl/cover/coverUrl/thumbnail/thumbnailUrl và một số alias. Thử từng ảnh còn truy cập được, rồi thumbnail YouTube nếu có video YouTube. Google Drive cần chia sẻ công khai; ưu tiên tải ảnh trực tiếp từ Studio.
- Ảnh thiếu/hỏng toàn bộ không thể tự khôi phục nếu dữ liệu gốc đã mất; hiển thị trạng thái chưa có ảnh, không giả ảnh thật của tác phẩm.
- Không đổi tên Worker, cấu hình D1/R2, API AFF/PayOS, tài khoản, bản ghi, ảnh cũ hoặc quyền tải ebook. Không cần migration SQL mới. Không đưa dữ liệu thử nghiệm vào production.
## Deploy an toàn
1. Giữ bản source và bản sao lưu D1/R2 cũ. Giải nén file FULL, chép nội dung bên trong thư mục mi-on-mind-main vào repository Mi on Mind (đúng repository, không dùng repository Mộc Dưỡng).
2. Commit/push lên GitHub để Cloudflare build/deploy như hiện tại, hoặc chạy `npx wrangler deploy` trong đúng thư mục nếu dùng CLI. KHÔNG tạo lại D1/R2, không xóa bảng, không sửa binding hoặc secret.
3. Mở trang chủ và /nghe-thuat, nhấn Ctrl+F5. Mở Studio → Tác phẩm nghệ thuật → Sửa tác phẩm bị ảnh lỗi. Nếu URL cũ không truy cập được, chọn ảnh gốc, chờ xác nhận ảnh đã mở được, chọn Xuất bản và bấm Lưu chỉnh sửa.
4. Mở lại trang tác phẩm và kiểm tra ảnh, danh mục, phóng to; kiểm tra ảnh trong một tác phẩm khác đã đăng từ trước.
## Kiểm thử
npm run check
npm test
Bộ test V5.11 mô phỏng D1 bằng SQLite, thử upload có xác thực, kiểm tra đúng byte ảnh tải xuống, MIME, HEAD, lỗi MIME, URL cũ, danh sách fallback và bảo toàn dữ liệu. Chưa xác minh dữ liệu media/D1 trên Cloudflare đang chạy; không có quyền triển khai trực tiếp.
