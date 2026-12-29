# Mi on Mind V4 — Thành viên, thư viện sách và Web Health SEO
Ngày: 29/12/2026. Bản nâng cấp source, **chưa triển khai lên Cloudflare**.

## Triển khai trên web (GitHub + Cloudflare Workers)
1. Sao lưu Web Admin → Backup, và giữ nguyên D1/R2 hiện có. Bản này không có yêu cầu xóa hoặc tạo lại cơ sở dữ liệu.
2. Mở repository Mi on Mind đang liên kết với Cloudflare Workers; giải nén gói Mi, thay thế các file tương ứng ở root repository. Không đưa thư mục lồng ngoài vào repository. Dùng commit mới để có thể quay lại bản trước nếu cần. Gói gồm toàn bộ source.
3. Kiểm tra Settings → Variables and Secrets / Bindings trên Cloudflare, giữ nguyên DB, ASSETS, R2 EBOOKS private, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI nếu đã sử dụng, PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY, AFF_TOKEN, ADMIN_PASSWORD. **Source cũ không khai báo tên bucket EBOOKS trong wrangler.jsonc; nếu triển khai từ GitHub, bảo đảm binding EBOOKS hiện có được giữ hoặc khai báo lại đúng tên bucket thật, không tạo bucket khác.** Không sửa token giữa hai site nếu hiện tại đã đúng.
4. Deploy Mi trước. Kiểm tra trang chủ, đăng nhập thành viên, ebook đã mua, /thu-vien-sach, /thu-vien-sach/sach-tre-em/3-4, /robots.txt, /sitemap.xml, /admin.html → Web Health. Nếu dùng URL tùy chỉnh có thể đặt PUBLIC_SITE_URL là domain chính (không có path).
5. Sau đó cập nhật AFF Master bằng gói AFF riêng. Giữ các secret và binding hiện có của AFF, đặc biệt MI_URL, MI_TOKEN (trùng AFF_TOKEN tại Mi). Bản AFF mới tự xác minh khả năng nhận sách theo API danh mục; biến KIDS_SITES=mi cũ vẫn được hỗ trợ, không cần bật nếu phát hiện API mới.
6. AFF Master → mở sản phẩm → Mi on Mind → Thư viện sách → Sách cho trẻ em → chọn ít nhất một nhóm tuổi, thể loại (có thể chọn nhiều), ảnh, giá, link → Đăng và đồng bộ. Cùng ID cập nhật sách, không tạo thêm bản sao. Kiểm tra Mi tại danh mục tương ứng và Admin → Sách từ AFF Master. Sản phẩm đã đăng từ trước không tự gửi lại; dùng Đăng riêng để đồng bộ lại các sản phẩm cần chỉnh. Ngừng phân phối để ẩn bản ghi, không xóa.
7. Kiểm tra một đơn hàng thật hiện có (không tạo giao dịch chỉ để thử giao diện). Tài khoản không hiển thị đơn của người khác. Đăng xuất và thử đăng nhập lại Google.

## Thay đổi
- Dashboard thành viên: tổng quan, ebook đã mua, đơn hàng, tài khoản, liên kết tới trắc nghiệm/nhật ký IFS. Nhật ký vẫn lưu cục bộ trên trình duyệt, không tự đồng bộ lên tài khoản.
- Thư viện chung 11 danh mục, 6 nhóm tuổi (0–2, 3–4, 4–5, 5–6, 6–8, 8–10). Sách AFF và sách biên tập cùng thư viện; sản phẩm đồ dùng tách riêng. Tìm kiếm không dấu, lọc thể loại, phân trang 24. Desktop 4 card/hàng; thu gọn theo màn hình.
- URL /kids.html chuyển hướng sang /thu-vien-sach/sach-tre-em. Các đường dẫn hash cũ của sách vẫn dẫn tới thư viện mới. Bài viết đã xuất bản có URL /bai-viet/ID, tự đọc SEO title và SEO description từ Admin. Bài nháp không nằm trong sitemap.
- Web Health: title, description, canonical, OG, H1, sitemap, robots, noindex trang riêng tư, viewport, khả dụng trang, SEO bài viết, ảnh nội dung. Kiểm tra nội bộ, không thay cho Google Search Console hay PageSpeed thực tế. Sitemap và robots sinh động từ Worker.
- Không thay đổi bảng đơn hàng, Google OAuth, giao dịch payOS, PDF riêng tư hay cơ chế kiểm tra quyền tải. Không tạo dữ liệu mẫu trên production.

## Kiểm tra kỹ thuật
Dùng Node.js 24 trở lên:
`npm run check` và `npm test`.
Bộ test có SQLite trong RAM, AFF contract, phân loại, lọc độ tuổi/thể loại, cập nhật/ẩn/đăng lại, SEO, phân quyền thanh toán/tải ebook và storefront cũ. Production chưa được truy cập nên cần kiểm tra sau khi deploy.
