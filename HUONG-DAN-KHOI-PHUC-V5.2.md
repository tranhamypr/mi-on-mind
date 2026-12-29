# Mi on Mind V5.2 — FULL SOURCE khôi phục website
Ngày 29/12/2026. Gồm toàn bộ V5 Safe Admin, V5.1 danh mục, V5.2 Google Analytics và Search Console. Không chứa source Mộc Dưỡng. Đây không phải bản backup dữ liệu.

## Khôi phục sau khi upload nhầm source Mộc
1. Dừng chỉnh sửa/đăng bài hoặc thực hiện thêm giao dịch trên website cho đến khi xác minh đã khôi phục đúng. Tạo một bản sao database Mi đang dùng, giữ bản sao object R2, lưu commit GitHub hiện tại để đối chiếu. Nếu bản Mộc chỉ là một commit sai và có thể hoàn nguyên riêng commit đó an toàn, ưu tiên hoàn nguyên commit sai trước. Không xóa database/bucket để khôi phục code.
2. Kiểm tra đang mở đúng repository Mi on Mind (không phải repository Mộc) và đúng Worker mi-on-mind. Giải nén ZIP, upload TOÀN BỘ nội dung root vào repository Mi, giữ nguyên cấu trúc public/, src/, tests/. Không upload ZIP như một file, không lồng thêm thư mục cha. Cho phép thay thế các file Mi bị ghi đè. Với file riêng của Mộc còn sót lại mà không có trong ZIP, chỉ xóa sau khi chắc chắn nó là file thêm nhầm; có thể đối chiếu commit sai với bản trước. Không xóa bừa các file thiết lập GitHub/CD, dữ liệu hay secret.
3. Gói full có wrangler.jsonc dựa trên cấu hình Mi gốc, bao gồm Worker name mi-on-mind, binding ASSETS, DB → mi-on-mind-db (ID lấy từ source Mi gốc), EBOOKS → mi-on-mind-ebooks (tên bucket người dùng đã xác nhận ở Cloudflare) và keep_vars=true để giữ runtime variables đặt qua dashboard. Kiểm tra database ID trong Cloudflare trùng ID trong file trước khi triển khai. Nếu cấu hình production do bạn điều chỉnh còn có binding/domain khác, hợp nhất và giữ các giá trị đúng. Không thay D1 hay bucket hiện hữu bằng tài nguyên mới.
4. Cloudflare Worker Mi → Settings → Bindings: kiểm tra DB trỏ database Mi, EBOOKS trỏ đúng bucket private mi-on-mind-ebooks, ASSETS. Giữ ADMIN_PASSWORD, Google OAuth, payOS, AFF_TOKEN, PUBLIC_SITE_URL và mã GA/GSC nếu đã có. ZIP không chứa secret hay giá trị GA/GSC thực tế. Kiểm tra đúng Worker + đúng repo trước khi deploy. Nếu source Mộc đã ghi dữ liệu nhầm qua Worker Mi thì ZIP không thể tự hoàn tác các thay đổi dữ liệu đó; cần đối chiếu bản sao D1/R2 và nhật ký giao dịch.
5. Deploy, mở /api/health. Phải thấy version 2026.12.29-safe-admin-v5.2 và db/schema/media/payOS đúng cấu hình. Chưa cần chạy SQL/migration đối với D1 V5 đang hoạt động. Không import file schema/backup lên database chỉ vì up nhầm source.
6. Ctrl+F5. Kiểm tra trang chủ, Admin → Bài viết (dropdown 11 danh mục), /bai-viet/chu-de, Web Health, thư viện trẻ em, trang ebook, tài khoản và quyền tải của đơn PAID có sẵn. Kiểm tra giao dịch PayOS thực tế sau khi xác nhận các đơn cũ vẫn nguyên vẹn. GA4/GSC theo hướng dẫn V5.2; chưa cấu hình thì kết quả báo thiếu một cách trung thực.

## Cấu hình Mi đã xác nhận
- Worker: mi-on-mind
- D1 binding: DB — mi-on-mind-db
- R2 binding: EBOOKS — mi-on-mind-ebooks, private
- API Health: /api/health
- Webhook payOS: /api/commerce/webhook
- Mã GA4: GA4_MEASUREMENT_ID; GSC: GOOGLE_SITE_VERIFICATION (chưa có giá trị thực)

## Phạm vi và kiểm thử
Toàn bộ source, không phải patch. Giữ Safe Admin (PATCH, nháp, revision, recycle bin), bảo vệ đơn hàng/R2, danh mục, thành viên, AFF, trang chi tiết, SEO và phần Google. 7 nhóm kiểm thử tự động đạt ở môi trường local. Chưa deploy production, chưa kiểm tra live data hoặc xác minh Google, chưa test trình duyệt thực. Source không thể sửa chữa dữ liệu đã bị thay đổi/xóa ở production do upload nhầm. Nếu thấy dữ liệu bất thường, dừng và sao lưu để đối soát trước khi chỉnh tiếp.
