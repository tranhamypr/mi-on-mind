# Mi on Mind V5.12.1 — sửa font tiếng Việt Góc nghệ thuật
- Dùng font Lora Regular/Italic nguyên gốc cho tiêu đề và tên danh mục, Work Sans Regular/Bold cho mô tả, nút, trang danh mục và chi tiết nghệ thuật; các font được đóng gói trực tiếp trong public/art-fonts, kèm giấy phép SIL OFL.
- Kiểm tra đủ bộ ký tự dấu tiếng Việt (NFC và NFD), không phụ thuộc font cài trong máy hoặc dịch vụ font bên ngoài. Tiêu đề không ép khoảng cách âm, tăng line-height để tránh sát dấu; giữ ảnh, màu, bố cục 4 cột/2 cột V5.12.
- Font được preload trong HTML, CSS v5121. Demo HTML nhúng cả ảnh và font nên mở offline được.
- Toàn bộ phần sửa upload ảnh V5.11 và chức năng V5.12 được giữ nguyên. Không cần migration hoặc đổi D1/R2.
- Chép source vào đúng repository Mi on Mind, commit/push, chờ Cloudflare deploy rồi Ctrl+F5. Chưa kiểm tra trực tiếp giao diện trong trình duyệt production.
