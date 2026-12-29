# Mi on Mind V5.2 – SEO kỹ thuật, Google Analytics 4 và Search Console
Patch tích lũy gồm cả V5.1 danh mục bài viết, dùng trên V5 Safe Admin hoặc V5.1. Ngày 29/12/2026.

## Cập nhật
- Sao lưu/giữ commit hiện tại trước khi cập nhật. Giải nén ZIP và upload các file đúng vị trí trong repository Mi on Mind hiện tại. Không xóa các file khác.
- Không có wrangler.jsonc, worker.js, schema, SQL migration, src/commerce.js, src/records.js hay file thanh toán trong patch. Không sửa D1, EBOOKS (mi-on-mind-ebooks), Google OAuth, PayOS hay AFF. Không cần chạy SQL.
- Sau khi deploy, /api/health version 2026.12.29-safe-admin-v5.2. Kiểm tra schema, media, payos vẫn true. Hai trường googleAnalytics và googleSearchConsole là trạng thái cấu hình (không phải xác minh với Google). Admin Web Health có mục Google Analytics & Search Console; trạng thái "Đã cài thẻ" hoặc "Có thẻ xác minh" chỉ chứng minh thẻ xuất hiện trong HTML, không xác thực dữ liệu ngoài.

## A. Kết nối GA4 của Mi
1. https://analytics.google.com/ → Admin → tạo property riêng cho Mi hoặc chọn đúng property đã tạo của Mi → Data streams → Web → chọn đúng stream website. Dùng URL website đang hoạt động, ví dụ https://mi-on-mind.tranhamypr.workers.dev nếu đó là domain bạn đang dùng.
2. Sao chép Measurement ID bắt đầu bằng G-. Không sử dụng Measurement ID của Dino hoặc Mộc nếu muốn thống kê độc lập. Không dùng OAuth client ID, Google Ads AW- ID hoặc API secret.
3. Với stream Mi, mở Enhanced measurement và **tắt Enhanced measurement** trước khi bật bộ đo của Mi; bản patch gửi page_view thủ công, không triển khai thu thập sự kiện biểu mẫu, site search, URL hash, checkout hoặc mua hàng. Kiểm tra các cài đặt thu thập tự động của property, không bật Google Signals/ads personalization nếu không cần. Điều này giúp giảm dữ liệu ngoài ý muốn; cấu hình GA bên ngoài không thể được ép buộc chỉ bằng source website.
4. Cloudflare → Worker mi-on-mind → Settings → Variables and Secrets → Add → Type Text:
   - Name: GA4_MEASUREMENT_ID
   - Value: mã G- thực tế của web stream Mi (chỉ mã, không dán script)
5. Save/Deploy. Giữ nguyên tất cả biến/binding khác.
6. Mở trang chủ công khai, đồng ý trong hộp chọn phân tích lượt truy cập (có thể từ chối, không ảnh hưởng mua sách). Mở một trang bài viết/thư viện/sản phẩm công khai. Trong GA4 → Reports → Realtime, xác minh có lượt xem mới đúng property, thử Tag Assistant nếu cần. Nếu không thấy, kiểm tra mã G-, consent, bộ chặn quảng cáo, property hoặc filter. Hệ thống chỉ tải gtag.js khi người đọc đồng ý; nếu không có biến thì không có hộp consent và không gọi Google.
7. Chỉ khi Google Realtime có dữ liệu mới xác nhận kết nối thực tế. Web Health không nhập số traffic, nguồn truy cập, doanh thu, realtime hoặc dữ liệu chuyển đổi từ GA API. Không ghi sự kiện purchase; đơn hàng thật tiếp tục quản lý trong Admin/payOS.

## B. Google Search Console
1. https://search.google.com/search-console → thêm URL-prefix property đúng domain https:// của Mi.
2. Chọn phương thức HTML tag. Sao chép riêng value của content trong meta google-site-verification. Không phải URL hay toàn bộ thẻ HTML.
3. Cloudflare → Worker Mi → Settings → Variables and Secrets → Add → Type Text:
   - Name: GOOGLE_SITE_VERIFICATION
   - Value: chuỗi content từ Google của chính property Mi
4. Save/Deploy. Web Health sẽ thấy tag trong HTML trang chủ. Quay lại Search Console và bấm Verify. Nếu đã xác minh qua DNS, có thể giữ phương thức đang dùng, không cần thêm meta chỉ để làm xanh Web Health. HTML tag chỉ hỗ trợ property URL-prefix, không thay thế xác minh DNS cho Domain property.
5. Search Console → Sitemaps → nhập sitemap.xml của Mi. Kiểm tra URL Inspection về sau. Việc gửi sitemap không đảm bảo Google đã index.

## C. Scope quyền riêng tư
- Chỉ chèn module theo dõi ở homepage, collection, thư viện, danh mục bài viết, bài viết và trang chi tiết công khai. Không chèn ở Admin, account, checkout, health.
- Sau lựa chọn đồng ý, script gửi page_view với URL bỏ query và hash, referrer đã rút gọn, không có mã đơn hàng / token / email / nội dung nhật ký. Không bổ sung các event theo dõi journal, biểu mẫu, checkout. Có nút Cài đặt phân tích truy cập ở footer để thay đổi lựa chọn, từ chối hoặc thu hồi.
- Kiểm tra Enhanced measurement và cấu hình Google như hướng dẫn; phần tích hợp không phải công cụ bảo đảm tuân thủ pháp lý, không thể đảm bảo cấu hình thu thập bên Google nếu Admin thay đổi nó. Bổ sung thông báo quyền riêng tư phù hợp trước khi bật tracking thật.

## D. SEO và danh mục
Bản patch bao gồm toàn bộ thay đổi V5.1: 11 danh mục bài viết theo thiết kế Mi, chọn danh mục trong Admin, bộ lọc, URL chủ đề, tìm kiếm, canonical và sitemap tự cập nhật. Bài nháp/thùng rác không lộ công khai, tên danh mục và nháp cũ không bị tự ghi đè. Chủ đề chưa có bài đặt noindex.
V5.2 bổ sung mục GA4, Search Console ở Web Health; giữ nguyên các kiểm tra title, description, OG, H1, canonical, sitemap, robots, noindex và SEO bài viết/trang chi tiết.

## E. Kiểm thử và giới hạn
npm run check && npm test: 7 nhóm kiểm thử cục bộ đạt (Safe Admin, SQLite, R2/payOS mô phỏng, danh mục, SEO, Google tags, consent với DOM mô phỏng). Chưa có Measurement ID / verification token thật, chưa thực hiện Verify, chưa gửi dữ liệu thật tới GA, chưa triển khai production và chưa kiểm tra bằng trình duyệt thực. 
Tài liệu Google:
- Measurement ID: https://support.google.com/analytics/answer/12270356
- Tùy chỉnh bảo mật và page_view: https://developers.google.com/tag-platform/security/guides/privacy
- Xác minh Search Console: https://support.google.com/webmasters/answer/9008080
