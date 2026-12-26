# SCRUM-49 · Triển khai backend

## Kiểm tra pull request

`.github/workflows/ci.yml` chạy trên mọi PR với quyền đọc. Job API và web dùng Node 24, lockfile gốc và PostgreSQL 16 có pgvector tạm thời. Job Android cài riêng theo lockfile Expo, chạy lint, TypeScript, kiểm thử và xuất bundle. Workflow không dùng khóa thật hay triển khai. Giữ bước kiểm tra bắt buộc trên GitHub sau khi nhóm thống nhất.

## Cấu hình

| Nơi dùng | Biến và yêu cầu |
| --- | --- |
| Dev | Sao chép `apps/backend/.env.example` một lần. Dùng DB Docker cục bộ, cổng 5433. |
| Test | `TEST_DATABASE_URL` chỉ được trỏ tới `heartsteal_test` trên loopback. Dùng cùng URL cho `DATABASE_URL` khi chạy migration test. |
| Production | Đặt `NODE_ENV=production` từ môi trường chạy, `PORT`, `DATABASE_URL` PostgreSQL có TLS và vector, `CORS_ORIGINS` gồm các origin HTTPS của web, `JWT_SECRET` ngẫu nhiên riêng tối thiểu 32 ký tự. Server bỏ qua .env khi chạy production. |
| AI | `GOOGLE_GENERATIVE_AI_API_KEY` trong secret manager backend, `GEMINI_CHAT_MODEL` nếu cần chọn model khác. |
| Firebase | `FCM_ENABLED`, Application Default Credentials bằng danh tính dịch vụ hoặc `GOOGLE_APPLICATION_CREDENTIALS` trỏ tới tệp bên ngoài repo. |
| Client | `EXPO_PUBLIC_API_URL` là origin HTTPS, `EXPO_PUBLIC_ENABLE_FCM` là cờ build. `GOOGLE_SERVICES_JSON` là đường dẫn file cấu hình Android do EAS cấp. |

Không sao chép .env dev lên server, không cấp `DEMO_STAFF_PASSWORD` hay biến test cho production. Prisma CLI đọc cấu hình riêng. Chạy lệnh release trong checkout sạch, kiểm tra tên host và DB đích, không in URL chứa mật khẩu. Không chạy seed hoặc reset.

## Phát hành khi có phê duyệt

1. Ghi lại mã commit đang chạy và bản sao lưu DB đã kiểm tra khôi phục được. Dùng môi trường staging độc lập. Cấp extension `vector` trước nếu tài khoản migration không có quyền tạo extension.
2. Tại gốc repo chạy `npm ci`, `npm run lint` và `npm run build -w apps/backend` với Node 24. Chạy `npm run db:deploy -w apps/backend` một lần trên đích đã duyệt. Khởi động bằng `npm start -w apps/backend` dưới trình quản lý tiến trình của máy chủ.
3. Ban đầu chạy một instance vì Socket.IO dùng bộ nhớ cục bộ. Reverse proxy cần TLS, hỗ trợ Upgrade cho `/socket.io/`, chuyển nguyên header Authorization, tắt buffering cho `/api/me/chat` và đặt timeout trên 45 giây. Áp hạn mức theo IP và phiên cho chat trước khi mở Internet. Giới hạn truy cập Swagger nếu có yêu cầu nội bộ.
4. Chạy `node apps/backend/scripts/health.mjs https://<host-thật>`. Lệnh không theo redirect, kiểm tra chứng chỉ TLS, HTTP 2xx và cả hai giá trị `ok`, `up`. Dùng dữ liệu thử ở staging để xác minh chat, phân quyền phòng và đăng nhập. Lưu URL health, giờ thử, SHA và liên kết lượt Actions trên PR.

## Quay lại phiên bản trước

Nếu health hoặc kiểm thử tối thiểu lỗi, dừng chuyển lưu lượng, đưa bản phát hành trước trở lại và kiểm tra lại health. Các bảng thêm mới có thể giữ nguyên khi quay lại mã cũ. Nếu DB có lỗi, ngừng ghi và phục hồi bản sao sang một DB riêng để kiểm tra trước khi chuyển kết nối. Không tự xóa bảng hoặc extension dùng chung.
