# Mi on Mind V5.13.1 — Commerce Stability

Bản nâng cấp đầy đủ từ V5.13. Không đổi tên Worker, database, R2, tên miền, nội dung hay giao diện chính. Mi on Mind chỉ thanh toán PayOS; không thêm COD. Tài liệu miễn phí vẫn yêu cầu Google login, tài liệu trả phí và sách cũ mua không cần tài khoản.

## Triển khai (bắt buộc đúng thứ tự)

1. Sao lưu D1 `mi-on-mind-db`, lưu bản Worker đang chạy và kiểm tra binding DB/R2, secrets PayOS, OAuth. Không thay secrets bằng giá trị mẫu.
2. Mở Cloudflare Dashboard → D1 → mi-on-mind-db → Console. Chạy toàn bộ nội dung `migration-v5.13-physical.sql` trước, sau đó `migration-v5.13.1-commerce.sql`. Hai migration tạo bổ sung bảng/chỉ mục/trigger theo schema chuẩn, không xóa dữ liệu. Nếu DB từng bị sửa tay hoặc migration báo lỗi, dừng và kiểm tra schema trước khi deploy. Không chạy lại schema.sql trên DB đang sử dụng, không dùng SQL của Dino. Nếu dùng Wrangler: từ thư mục source chạy lần lượt:
   - `npx wrangler d1 execute mi-on-mind-db --remote --file=migration-v5.13-physical.sql`
   - `npx wrangler d1 execute mi-on-mind-db --remote --file=migration-v5.13.1-commerce.sql`
3. Kiểm tra các bảng mới có tồn tại bằng truy vấn:
   `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'mi_%' ORDER BY name;`
4. Giải nén source, cập nhật toàn bộ nội dung thư mục mi-on-mind-main vào repo Mi on Mind đang liên kết với Workers (không tạo thêm một thư mục lồng). Deploy Worker qua Git hoặc Wrangler như trước; không cần tạo Worker mới. Cron đối soát cấu hình 5 phút/lần; kiểm tra trigger trên Dashboard sau deploy.
5. Mở Admin/Web Health, xác nhận phiên bản 2026.12.31-mi-commerce-stability-v5.13.1 và không có thiếu sót schema. Kiểm tra cấu hình PayOS, webhook, R2, Google và thử giao dịch nhỏ trên môi trường kiểm thử hoặc sản phẩm chưa công bố trước khi mở bán. Không thử bằng cách gửi tiền hoặc thay đổi sản phẩm thật nếu chưa sẵn sàng.

## Thay đổi thanh toán và tồn kho

- Đối chiếu mã đơn, số tiền, mã link và URL PayOS; chỉ cấp tài liệu/giao hàng sau xác minh thanh toán từ server.
- Đơn sách mới giữ tồn 15 phút; phân biệt số đang giữ, đã bán, còn bán. Hết hạn, chỉ trả tồn sau khi có xác nhận trạng thái cuối của PayOS và không có tiền nhận. Cron 5 phút/lần. Đơn không rõ trạng thái hoặc nhận tiền một phần được cảnh báo đối soát, không tự trả tồn. Trường hợp PayOS chưa từng tạo link có thể giải phóng thủ công sau thời hạn + 5 phút; Admin phải xác nhận rõ bằng mã đơn, tra dashboard và API PayOS phải xác nhận không tồn tại link. Không dùng khi lỗi mạng hoặc không chắc.
- Đơn PDF mới có thời hạn link 30 phút; đơn chưa rõ trạng thái hiển thị tra cứu. Đóng thủ công đơn chắc chắn không tạo link chỉ sau 35 phút theo xác minh tương tự.
- Thanh toán muộn hoặc nhận một phần hiển thị cảnh báo xử lý; đơn sách đã hủy không tự mở lại. Admin đối chiếu PayOS trước khi xử lý hoàn tiền/giao hàng.
- Khách vãng lai lưu mã tra cứu trước khi chuyển PayOS. Nếu trình duyệt không lưu được, trang hiển thị mã để khách lưu thủ công. Không cần đăng nhập để mua PDF hoặc sách; không cung cấp file trả phí khi chưa xác minh.
- Giữ nguyên Affiliate, Google/SEO, quản trị nội dung và các luồng trước.

## Kiểm thử trước công bố

`npm run check` và `npm test` đều đạt (10 nhóm kiểm thử tự động). Các kiểm thử giả lập PayOS và D1 bao gồm trạng thái sai, link lỗi, hủy/giữ tồn, thanh toán muộn/một phần, lặp webhook, quyền tải PDF, và chế độ không lưu được mã tra cứu.
Chưa chạy kiểm thử giao diện trình duyệt thực hoặc giao dịch PayOS thật trên Worker đang chạy; cần kiểm tra thực tế login Google, tải free, mua PDF khách vãng lai, tải lại, đặt sách rồi bỏ thanh toán, sách giữ/hoàn tồn, thanh toán sách và quản lý đơn hàng. Không coi bản test giả lập là xác nhận tích hợp production. Sao lưu trước triển khai.
