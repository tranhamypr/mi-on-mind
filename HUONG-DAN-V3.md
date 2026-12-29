# Triển khai 2026.12.29-storefront-v3
1. Sao lưu trước: `npx wrangler d1 export <TEN_D1> --remote --output=backup.sql` (file chứa dữ liệu cá nhân và phiên đăng nhập, cất nơi riêng tư).
2. Chép đè source vào repo. Không có wrangler.jsonc trong gói, giữ file đang dùng.
3. Tùy chọn: `npx wrangler d1 execute <TEN_D1> --remote --file=migration-v3.sql` (Worker cũng tự tạo bảng còn thiếu). Deploy.
4. R2: `npx wrangler r2 bucket create mi-on-mind-ebooks` (nếu chưa có), rồi thêm vào wrangler: "r2_buckets":[{"binding":"EBOOKS","bucket_name":"mi-on-mind-ebooks"}]. Không bật public access. Nếu đã có bucket ebook, dùng đúng tên đó.

Secrets đã có: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET. GOOGLE_REDIRECT_URI không còn bắt buộc (nếu đã đặt phải đúng URL callback).
Cần có: ADMIN_PASSWORD (>=16 ký tự), PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY, AFF_TOKEN. Bindings: DB, ASSETS, EBOOKS.

## Kiểm tra thật
- Google: mở /account.html, đăng nhập, đăng xuất, đăng nhập lại; Admin > Thành viên chỉ có 1 dòng. Nếu ứng dụng OAuth đang ở chế độ Testing, thêm email vào Test users.
- PayOS: đặt một ebook giá nhỏ, trả tiền, mở lại trang đơn, tải file; dùng tài khoản khác thử link đó phải bị chặn.

## Sao lưu / khôi phục
- Admin > Backup: nội dung, đơn, quyền sở hữu, độc giả. Khôi phục giữ nguyên đơn/độc giả đã có, ghi đè nội dung trùng ID; tối đa 500 bản ghi nội dung.
- Không gồm ảnh media (dùng d1 export) và PDF trên R2 (tải từng object bằng `wrangler r2 object get <bucket>/<key> --file=x.pdf --remote`; key là filekey trong backup).
