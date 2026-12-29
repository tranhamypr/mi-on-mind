# Mi on Mind V5 — Safe Admin, R2–payOS, thành viên, thư viện và SEO
Ngày 29/12/2026. Đây là toàn bộ source nâng cấp từ main(7) + V4. **Chưa triển khai lên website thật.** Hướng dẫn này thay thế phần triển khai của tài liệu V3/V4 và README cũ.

## 1. Sao lưu trước khi cập nhật
- Tạm ngừng chỉnh sửa/xuất bản ebook mới, không hủy đơn đang thanh toán.
- Giữ commit hiện tại của GitHub; tạo hoặc xác minh bản sao khôi phục D1 (tất cả các bảng, không chỉ records). Lưu riêng danh sách đơn đã PAID và quyền sở hữu để đối chiếu. Bảo vệ bản sao vì có thông tin tài khoản.
- Sao lưu các object PDF trong R2 private bằng phương thức sao lưu của bạn, không làm public bucket, không đổi tên/key hoặc xóa file cũ.
- Admin Backup JSON chỉ hỗ trợ nhập lại bản ghi còn thiếu, không ghi đè bản ghi có sẵn và không nhập dữ liệu tài chính/quyền sở hữu từ JSON. Khôi phục toàn hệ thống cần backup D1/R2 thực tế. Bản V5 xuất thêm lịch sử, bản nháp, và metadata đơn hàng/thành viên để đối soát.
- Nếu một trường hoặc file đã mất từ trước V5, chỉ có thể lấy lại từ bản sao cũ/nguyên liệu gốc. Revision History bắt đầu ghi từ khi V5 chạy; không suy ra dữ liệu đã mất.

## 2. Cập nhật trên GitHub / Cloudflare Workers
1. Giải nén ZIP. Cập nhật các đường dẫn tương ứng ở root repository hiện hữu (worker.js, src/, public/, tests/, migration-v5-safe-admin.sql, schema.sql, package.json). Commit riêng để có thể quay lại code trước đó nếu cần. Không tạo repo/DB/bucket mới.
2. **wrangler.jsonc trong ZIP là bản tham khảo từ main(7), có bổ sung các route chi tiết mới. Không ghi đè cấu hình production một cách máy móc.** Nếu cấu hình hiện tại có binding R2 hoặc các biến khác, giữ nguyên chúng; hợp nhất các route mới /ebook/*, /sach-co/*, /sach/*, /san-pham/* vào assets.run_worker_first. Kiểm tra binding DB vẫn trỏ đúng database hiện tại. Giữ binding ASSETS.
3. Cloudflare > Worker Mi on Mind > Settings > Bindings: EBOOKS phải trỏ đến **chính bucket R2 private đang lưu ebook trước đây**. Source gốc không ghi tên bucket R2 trong wrangler.jsonc, nên nếu GitHub/Wrangler quản lý bindings, bổ sung r2_buckets với binding EBOOKS và bucket_name chính xác của bucket đang dùng. Không lấy tên giả từ ví dụ hoặc tạo bucket trống. Giữ nguyên secrets ADMIN_PASSWORD, AFF_TOKEN, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI (nếu đang dùng), PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY. Giữ domain và các biến khác.
4. Deploy. V5 tự tạo các bảng/trigger mới theo kiểu CREATE IF NOT EXISTS trên D1 cũ, không DROP và không đổi cấu trúc cột bảng đơn hàng hiện hữu. Có thể chạy migration-v5-safe-admin.sql trên đúng D1 nếu muốn kiểm tra riêng trước khi deploy; chạy lại an toàn. Không xóa database, không import JSON đè lên D1.
5. Mở /api/health kiểm tra version **2026.12.29-safe-admin-v5**, schema OK. Vào /admin.html → Web Health, kiểm tra EBOOKS, Google, payOS, Safe Admin, SEO. Nếu lỗi schema, V5 chặn các lệnh nghiệp vụ thay vì cập nhật thiếu cơ chế bảo vệ.
6. Ctrl+F5 sau khi deploy. Nếu cần rollback, quay lại code bằng commit trước; không rollback dữ liệu bằng cách đè bản sao cũ lên DB đang có giao dịch mới. Không tiếp tục chỉnh sửa bằng Admin cũ nếu chưa đánh giá lỗi mất dữ liệu.

## 3. Admin an toàn
- Mở từng bản ghi qua API chi tiết mới, biểu mẫu gốc của phiên làm việc là mốc đối chiếu. Lưu gửi các trường đã thay đổi (PATCH) và version; API hợp nhất vào bản ghi cũ. Giá, ảnh, PDF đọc thử/đầy đủ, tên, mô tả, metadata không chỉnh được giữ nguyên. Bản ghi mới có ID cố định; chỉnh sửa không thay ID.
- Bản nháp tự động: lưu riêng vào D1 sau khoảng 900 ms không gõ, khi chuyển mục hoặc tab bị ẩn. Không xuất bản nội dung nháp; mục Bản nháp tự động để mở lại, tải bản sao hoặc bỏ nháp. Lỗi mạng được báo; nếu báo lưu chưa thành công, không đóng trang khi chưa sao chép phần chỉnh.
- Lịch sử: ghi bản trước mỗi lần cập nhật (kể cả dữ liệu AFF), có thể xem và phục hồi. Khi tab khác vừa lưu, bản cũ bị từ chối; mở lại bản mới rồi hợp nhất thay đổi cần thiết.
- Preview: xem bản nháp ngay trong Admin, không công khai, không thanh toán. Đây là preview nội dung (không phải render giống hệt mọi trang public).
- Xóa phải xác nhận và chuyển sang Thùng rác, không xóa vĩnh viễn. Khôi phục trạng thái trước đó. Nội dung thùng rác không hiện ở danh sách/SEO công khai. Không có nút xóa vĩnh viễn trong V5.
- PDF upload dùng key R2 duy nhất. Kiểm tra object mới tồn tại trước khi gắn; không cho xóa rỗng fullKey đang có, không tự xóa object cũ. Không chọn file thì không thay liên kết. Đọc thử được lưu riêng với bản đầy đủ. File đầy đủ giới hạn 30 MB theo cơ chế upload của bản này; ảnh/PDF đọc thử qua Media tối đa 900 KB.
- Khi thay PDF đầy đủ, đơn cũ giữ snapshot key PDF đã mua, kể cả sau khi ebook bị ẩn/bỏ bán. Đơn mới dùng phiên bản hiện tại. Không tự cấp bản mới miễn phí cho khách cũ; đây là quyết định bảo toàn bản mua gốc. Khách cũ không phải mua lại. File của đơn cũ không thể tải nếu object bị xóa thủ công ngoài ứng dụng.

## 4. Kiểm tra thanh toán
- Nút Mua tại trang chi tiết chỉ mở khi bản ghi xuất bản, giá hợp lệ, có cấu hình đăng nhập/thanh toán và R2 HEAD tìm thấy PDF thật. Admin có nút kiểm tra mở bán theo ebook và Web Health quét tối đa 15 ebook/sách cổ đang công khai.
- Giữ tài khoản Google đúng người mua. Không tạo thêm đơn nếu đã sở hữu; đơn chờ được đối soát trước khi thử tạo mới. Đơn cũ chưa rõ trạng thái hoặc đường dẫn thanh toán phải kiểm tra bên payOS; V5 không tự tạo một đơn trùng chỉ để vượt lỗi.
- URL webhook của Mi: https://mi-on-mind.tranhamypr.workers.dev/api/commerce/webhook (nếu domain thực tế khác, thay bằng domain hiện hữu). Kiểm tra cấu hình webhook/kênh thanh toán Mi trong payOS. V5 xác thực chữ ký HMAC và đối soát orderCode/số tiền/trạng thái bằng API payOS trước khi cấp quyền; không tin dữ liệu từ browser. Tài liệu chính thức: https://payos.vn/docs/api/
- Khi kiểm tra một đơn đã PAID, dùng tài khoản đã mua, mở Thư viện của tôi, tải PDF, rồi thử sửa tên/giá/giới thiệu ebook thử nghiệm. So sánh ID, key của đơn và quyền sở hữu. Không sửa sản phẩm đang bán thật chỉ để test.
- Khi test mua mới, dùng ebook thử nghiệm có PDF thật và giá phù hợp, kiểm tra trạng thái D1 + payOS + bản tải, đối chiếu cả khi bỏ/reload trang. Chỉ mở bán thêm sau khi toàn bộ checklist đạt.

## 5. Các hạng mục V4 được giữ và hoàn thiện
- Trang chi tiết riêng: /ebook/ID, /sach-co/ID, /bai-viet/ID, /sach/ID, /san-pham/ID; nội dung công khai mới hiện, title/meta/canonical theo dữ liệu, sitemap tự cập nhật; URL cũ vẫn được xử lý.
- Thư viện sách: 11 danh mục; sách trẻ em theo 6 nhóm tuổi 0–2, 3–4, 4–5, 5–6, 6–8, 8–10; lọc và tìm kiếm. Bản AFF Master V4.2 tương thích; không cần cập nhật lại nếu đã dùng. Nếu chưa, triển khai V5 Mi trước, rồi AFF Master V4.2, giữ MI_URL và MI_TOKEN khớp AFF_TOKEN, chọn Mi → Thư viện sách → Sách cho trẻ em → nhóm tuổi/thể loại. Cập nhật cùng ID; sản phẩm từ AFF được quản lý đồng bộ, không tự tạo bản sao.
- Dashboard thành viên V4: tổng quan, ebook đã mua, đơn hàng, tài khoản, lối vào trắc nghiệm/IFS; vẫn giữ nhật ký IFS tại trình duyệt.
- Website Health: D1, schema/trigger Safe Admin, R2, Google/payOS/AFF, ebook readiness; SEO title, description, canonical, OG, H1, robots/sitemap, noindex, viewport, trang chi tiết. Kiểm tra nội bộ không đồng nghĩa có điểm Google, thứ hạng, Core Web Vitals hoặc dịch vụ ngoài đã hoạt động thật.

## 6. Checklist kiểm thử trước khi mở bán
| Thử thao tác | Kết quả mong muốn |
|---|---|
| Mở ebook đã có | Biểu mẫu giữ đầy đủ dữ liệu |
| Đổi riêng tên, giá, mô tả | Chỉ trường tương ứng đổi |
| Không chọn ảnh/PDF | Liên kết cũ giữ nguyên |
| Chỉ đổi PDF đọc thử | fullKey không đổi |
| Thay bản PDF đầy đủ | Key mới hợp lệ, file cũ vẫn còn |
| Nhập/chuyển mục/quay lại | Mở lại bản nháp, chưa đổi nội dung công khai |
| Hai tab cùng chỉnh | Tab cũ bị báo xung đột |
| Khôi phục revision | Dữ liệu trước được khôi phục, ID giữ nguyên |
| Xóa và phục hồi | Ẩn khỏi công khai, có thể khôi phục, đơn cũ vẫn tải |
| Khách cũ đăng nhập | Thấy đơn PAID và tải được đúng bản đã mua |
| Khách mới mua | Đúng giá bản mới; kiểm tra payOS; tải đúng PDF mới |
| Sách trẻ em từ AFF | Về đúng tuổi, thể loại, không trùng ID |
| Web Health & sitemap | Có route chi tiết và không liệt kê bản nháp/thùng rác |

## 7. Kiểm thử source
Node.js 24 trở lên: npm run check && npm test. Năm bộ test tích hợp đã chạy đạt ở môi trường cục bộ, gồm SQLite schema cũ, R2/payOS mô phỏng, phép PATCH, bảo toàn quyền mua, kiểm tra giá/chữ ký, draft/revision/trash, phân loại AFF và SEO. Chưa kiểm thử trực quan bằng trình duyệt thực (môi trường không có browser binary); chưa truy cập D1/R2/payOS/Google thật, không thực hiện giao dịch thật, chưa deploy. Các mục checklist production phải được thực hiện sau khi cập nhật.
