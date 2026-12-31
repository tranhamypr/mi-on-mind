# Mi on Mind V5.13 — Sách Cũ Của My & Guest Checkout

## 1. Thay đổi đã làm
- Giữ nguyên thương hiệu, giao diện gốc, blog, Art, thư viện sách, AFF Master, các bảng D1 và binding/biến cấu hình Cloudflare cũ.
- Trang chủ thêm **Sách Cũ Của My** ngay sau Thư viện sách (bao gồm Sách cho trẻ em), trước Video cùng Mi. Danh sách theo thể loại, tìm kiếm tên/tác giả, trang chi tiết, tình trạng và tồn khả dụng.
- Admin → Quản lý sản phẩm vật lý → Sách Cũ Của My / Sách Ngoại Văn 2Hand: thêm/sửa/ẩn, upload ảnh qua kho media hiện có; tồn kho, nhật ký thay đổi tồn, đơn hàng vật lý và phí giao hàng.
- Chỉ PayOS; không COD hay chuyển khoản thủ công. Khách điền họ tên, điện thoại, địa chỉ giao sách; mua một đầu sách mỗi đơn với số lượng chọn được. Phí giao hàng cố định mỗi đơn, mặc định 0 đ, chỉnh trong Admin trước khi bán.
- Thanh toán ebook, sách cổ, tài liệu trả phí bằng PayOS không bắt buộc đăng nhập. Người đang đăng nhập vẫn giữ quyền sở hữu trong tài khoản như bản cũ. Giá được đọc từ server; không có quyền tải khi chưa xác nhận đủ tiền.
- Tài liệu miễn phí: nhập giá 0 trong Admin, tải PDF đầy đủ vào bucket R2 riêng tư qua trường fullKey; bắt buộc Google login tại API trước khi tải. Đọc thử (bản preview tách biệt) ebook trả phí vẫn giữ công khai như cũ. Không dùng URL công khai cho PDF đầy đủ. Tài liệu cũ có trường file kiểu URL phải đưa PDF riêng tư vào R2 và nhập giá tương ứng; hệ thống không tự tải hoặc di chuyển file từ link cũ. Nếu trước đó bản đầy đủ đã được phát hành qua /media hoặc R2 public thì việc đổi mã không tự thu hồi link bên ngoài — cần rà soát và thu hồi public access phù hợp.
- Tra cứu đơn tại /tra-cuu-don.html. Khách giữ link riêng hoặc tra cứu từ trình duyệt từng mua; không cấp quyền bằng mã đơn/số điện thoại. Link bí mật không được chia sẻ. Không tích hợp gửi email/OTP mới: nếu mất cả link và dữ liệu trình duyệt, cần liên hệ Admin, xác minh giao dịch thủ công.
- Danh mục sách vật lý bắt đầu trống, không tạo hàng mẫu và không tự publish nội dung của người dùng. Chức năng bán hoạt động bình thường khi có sản phẩm công khai và đủ cấu hình; không thêm công tắc tắt toàn site. Trong giai đoạn chưa mở bán, không publish sản phẩm trực tiếp (và kiểm tra các sản phẩm trả phí cũ nếu đã tồn tại). Các nội dung miễn phí và AFF cũ giữ nguyên.
- Google & SEO hiện có giữ cấu hình; tra cứu/checkout không nhúng analytics. Trang nhập thông tin giao hàng không nhúng GA; list sách cũ và tài liệu công khai được bổ sung đường dẫn phù hợp. Không có thay đổi Secrets.

## 2. Nâng cấp trên Cloudflare
1. Sao lưu D1 đầy đủ (không chỉ JSON Admin) và bucket R2, export source đang deploy. Duy trì database ID, bucket, domain/Worker name, secrets cũ. Không tạo lại database.
2. Chạy migration chỉ thêm bảng/triggers: `migration-v5.13-physical.sql` trên D1 binding DB hiện có. Ví dụ tại thư mục code:
   `npx wrangler d1 execute mi-on-mind-db --remote --file=migration-v5.13-physical.sql`
   Migration có IF NOT EXISTS, không DROP/DELETE dữ liệu cũ. Worker cũng kiểm tra tạo cấu trúc mới khi cần.
3. Deploy nguyên bộ source này theo workflow hiện tại (`npx wrangler deploy` nếu dùng CLI). Cấu hình cron mỗi 15 phút trong wrangler.jsonc để đối soát giữ tồn đơn hết hạn. Kiểm tra cron đã được tạo sau deploy.
4. Kiểm tra Cloudflare Variables & Secrets: ADMIN_PASSWORD, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI nếu có, PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY, AFF_TOKEN, GA4_MEASUREMENT_ID, GOOGLE_SITE_VERIFICATION. Webhook PayOS giữ /api/commerce/webhook. R2 EBOOKS phải private. Tuyệt đối không đổi giá trị đang hoạt động khi không cần.
5. Đăng nhập Admin → Quản lý sản phẩm vật lý, rà phí ship và tình trạng PayOS. Sách mới mặc định nháp, không công khai cho đến khi người quản trị chọn.
6. Trước mở bán, kiểm tra thủ tục pháp lý và thử đơn PayOS thật giá trị nhỏ: khách vãng lai ebook, khách vãng lai sách vật lý, trả tiền, tải lại, webhook, đối soát, hủy/hoàn tồn, vận chuyển. Chưa thể xác nhận giao dịch thật bằng bộ test giả lập.

## 3. Bảo toàn dữ liệu và giới hạn vận hành
- Đơn vật lý giữ tồn ngay lúc tạo đơn bằng trigger SQLite/D1; hủy/hết hạn/thất bại phải có trạng thái kết thúc từ PayOS mới trả tồn đúng một lần. Cron đối soát đơn hết hạn, admin có nút đối soát/hủy PayOS. Nếu không rõ provider đã tạo đơn hay chưa (mất kết nối, phản hồi ngoài dự kiến), giữ tồn để chống bán vượt. Admin cần đối soát ở PayOS, không chỉnh trực tiếp trạng thái thanh toán; trường hợp không tạo được payment link trên hệ thống PayOS có thể phải rà tay và điều chỉnh tồn có kiểm soát.
- Trạng thái thanh toán và giao hàng tách riêng; chỉ cho xử lý vận chuyển đơn đã thanh toán. Không tự hoàn tiền, không có giỏ hỗn hợp nhiều đầu sách.
- Tạo đơn chống trùng theo mã bí mật của từng giỏ trên trình duyệt, hạn chế 15 yêu cầu tạo mới/IP/giờ cho từng loại; không thể chặn tuyệt đối người đổi trình duyệt hoặc IP. Khách vãng lai cần giữ link bí mật. Bảng đơn vật lý lưu hash bí mật; đơn ebook khách dùng cấu trúc token cũ.
- Admin backup JSON cũ chỉ là backup nội dung/tham chiếu, không bao gồm toàn bộ bảng vật lý, file R2/media hoặc secrets. Luôn backup D1/R2 thực tế.
- Danh sách vật lý và đơn/nhật ký trong Admin hiện giới hạn 500 dòng mới nhất; không làm báo cáo kê khai thuế tự động. Không thay đổi tính năng SEO/GA cấu hình cũ, không thêm PayOS khác.

## 4. Kiểm thử
- `npm run check`: kiểm tra cú pháp JS cũ và mới.
- `npm test`: toàn bộ 9 nhóm test mặc định (8 cũ + test tích hợp V5.13). Đã PASS trên môi trường SQLite D1 giả lập, R2 và PayOS giả lập. Bao gồm cả quyền tải cũ, đơn mới, xác thực webhook, số tiền, chống trùng, chỉnh tồn đồng thời, hủy/hoàn tồn và lịch đối soát.
- Test trình duyệt tùy chọn: `python tests/mi-browser-v513.py` (cần Python playwright, Chromium cài thật; CHROMIUM_PATH tùy chọn). Fixture riêng chỉ dùng local, không deploy. Môi trường hiện tại thiếu file thực thi Chromium nên chưa chạy được test giao diện thực; chưa kiểm tra trực tiếp giao diện mobile hay hệ thống production.
