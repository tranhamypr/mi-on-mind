# Mi on Mind V5.12 — Art Editorial Gallery
- Nâng cấp riêng khu vực "Một góc nghệ thuật" trên trang chủ và các thẻ danh mục ở /nghe-thuat.
- 8 ảnh minh họa gốc được tạo riêng cho 8 loại hình nghệ thuật, lưu trong một ảnh WebP cục bộ nhẹ; không phụ thuộc nguồn ảnh ngoài. Các hình này là minh họa danh mục, không phải ảnh của tác phẩm thật trong cơ sở dữ liệu.
- Bố cục 4 cột desktop, 2 cột điện thoại. Nền kem, tiêu đề serif và thanh màu tinh tế, nút khám phá trên đầu khu vực. Danh mục tự tạo vẫn hiện biểu tượng dự phòng.
- Giữ nguyên toàn bộ bản sửa upload/hiển thị ảnh V5.11, Worker, D1/R2, các công cụ Admin, AFF và PayOS. Không yêu cầu migration SQL.
- Triển khai như bản V5.11: giải nén, chép nội dung thư mục mi-on-mind-main vào đúng repository Mi on Mind, commit/push. Không thay D1/R2 hoặc secrets. Sau khi Cloudflare deploy, Ctrl+F5.
- Kiểm thử: npm run check && npm test. Chưa kiểm tra trực tiếp trên Workers production.
