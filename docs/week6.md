# Tuần 6 · Chạy thử dịch vụ cho khách lưu trú

## 1. Dựng DB thử riêng và chạy kiểm thử

Từ gốc repo trên PowerShell, dùng Node 24, Docker Compose và một cửa sổ terminal dành riêng cho test. Lệnh dưới chỉ đưa URL tạm vào tiến trình đó. Không dùng chuỗi kết nối Neon chung. Nếu cổng 55476 bận, kiểm tra tiến trình đang dùng trước khi tiếp tục.

```powershell
docker compose --profile test up -d --wait test-db
$env:TEST_DATABASE_URL = 'postgresql://postgres:ephemeral@127.0.0.1:55476/heartsteal_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:JWT_SECRET = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
$env:FCM_ENABLED = 'false'
npm ci
npm run db:deploy -w apps/backend
npm run lint
npm test -w apps/backend
npm run build
Push-Location apps/guest-app
npm ci
npx expo lint
npm run typecheck
npm test
npx expo export --platform android
Pop-Location
```

Vitest đặt lại dữ liệu mẫu và vô hiệu hóa nhà cung cấp bên ngoài. PostgreSQL và Socket.IO chạy thật. Kiểm thử AI dùng vector giả, luồng giả và phản hồi HTTP mô phỏng cho Google SDK. FCM được thay bằng hàm gửi giả. Bundle Expo chưa chứng minh điện thoại nhận push.

## 2. Thử kho tri thức và API chat

Chỉ trên DB thử mới tạo, sau khi test xong, có thể chạy `npm run db:seed -w apps/backend` để nạp lại tài khoản mẫu. Dùng khóa Gemini thử thuộc dự án được cấp quyền trong biến server `GOOGLE_GENERATIVE_AI_API_KEY`. Không thêm khóa vào JSON, client, log hay Git.

### SCRUM-30 · Điểm nối với SCRUM-29

Tài phụ trách quản trị HotelKnowledgeBase. Đã đối chiếu nhánh Tài tại `88e5c32`. API tự xếp lịch đồng bộ sau khi đăng bài, sửa hoặc xóa. Nếu mất kết nối hoặc dịch vụ dừng giữa chừng, kiểm tra khóa Gemini rồi chạy lại `npm run knowledge:ingest -w apps/backend -- --hotel` khi không có tác vụ đồng bộ đang chạy. Lệnh chỉ đọc `hotel_knowledge_base`, lấy `title` và `content` khi `published=true`, dùng ID dạng `hotel:<id>` và tăng phiên bản khi `updated_at` đổi. Bản nháp hoặc ID biến mất sẽ bị thu hồi khi đồng bộ. Trước khi dùng và trả từng câu, backend kiểm tra lại trạng thái công bố và thời gian cập nhật. Cần Tài bảo đảm mỗi lần sửa đều tăng thời gian cập nhật. Không chạy đồng thời nhiều tác vụ đồng bộ.

Trước khi tích hợp có thể nhập tệp JSON dạng mảng độc lập, không dùng tiền tố `hotel:`.  Mỗi bản ghi có `id` ổn định, `version` nguyên dương tăng khi sửa, ẩn hoặc xóa, `updatedAt` ISO 8601 có múi giờ, hai cờ bắt buộc `public` và `deleted`, cùng `text` tối đa 60.000 ký tự. Bản ghi công khai còn hiệu lực bắt buộc có nội dung. Tệp phải do người được phép quản trị cung cấp, không được chứa thông tin khách.

Chạy `npm run knowledge:ingest -w apps/backend -- D:\duong-dan\knowledge.json` trên dữ liệu đã duyệt. Không có bước tự nhập mẫu. Bộ giả lập nằm trong `test/rag.e2e.spec.ts`. Nạp lại cùng phiên bản không tạo thêm đoạn. Cập nhật dùng transaction, không giữ các đoạn cũ khi ẩn hoặc xóa. Bản ghi chỉ biến mất khỏi tệp chưa đủ để thu hồi, nguồn cần gửi phiên bản mới với `deleted=true`. Nếu nạp lỗi, kiểm tra và chạy lại. Các tài liệu đã xử lý trước lỗi không bị nhân đôi.

`KnowledgeService.retrieve(question, signal)` trả về tối đa 4 đoạn gồm `sourceId`, `version` và `text`. Mỗi đoạn tối đa 1.000 đơn vị UTF-16. Dùng `gemini-embedding-2` với 768 chiều cho cả nhập và hỏi. Điểm cosine tối thiểu 0,72 là đề xuất, cần hiệu chỉnh trên câu hỏi thật. Khi đổi model phải nạp lại toàn bộ với phiên bản tăng và đổi cột vector nếu đổi số chiều.

Năm lớp giới hạn đề xuất chờ nhóm duyệt gồm JWT còn hiệu lực, bộ lọc chủ đề Việt/Anh, nguồn công khai đang hoạt động, ngưỡng tương đồng và xác minh nguyên câu từ nguồn đang đúng phiên bản. Gemini chọn tối đa ba câu. Server gửi dần từng câu đã kiểm chứng, không phát token chưa kiểm tra. Cách này có thể từ chối câu diễn đạt khác nguồn hoặc tên địa điểm chưa nằm trong bộ lọc. Không gọi nghiệp vụ tuần 7. Hạn chế quyền xem bảng `chat_logs` và thống nhất lịch xóa dữ liệu trước khi mở dịch vụ.

### SCRUM-53 · Hợp đồng với SCRUM-50

Chạy `npm run dev:backend` ở terminal đã cấu hình. Trong PowerShell khác, mint token thử và xem lịch sử. Các lệnh bên dưới chỉ dùng máy cục bộ.

```powershell
$base = 'http://127.0.0.1:4000/api'
$session = Invoke-RestMethod -Method Post -Uri "$base/auth/guest" -ContentType 'application/json' -Body '{"code":"A8K-92P"}'
$headers = @{Authorization = "Bearer $($session.token)"}
Invoke-RestMethod -Uri "$base/me/chat" -Headers $headers
$body = [Text.Encoding]::UTF8.GetBytes('{"message":"Ăn sáng lúc nào?"}')
Invoke-RestMethod -Method Post -Uri "$base/me/chat" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body
$history = Invoke-RestMethod -Uri "$base/me/chat" -Headers $headers
$id = $history[-1].id
Invoke-RestMethod -Method Patch -Uri "$base/me/chat/$id/rating" -Headers $headers -ContentType 'application/json' -Body '{"helpful":true}'
```

| Endpoint dưới /api | Kết quả |
| --- | --- |
| GET /me/chat | Mảng `role` và `content` từ cũ đến mới. Tin assistant có thêm `id` và `helpful`. |
| POST /me/chat | `message` 1–2.000 ký tự có nội dung. HTTP 200 `text/plain; charset=utf-8` theo luồng, không SSE. Thiếu bằng chứng thì từ chối lịch sự. |
| PATCH /me/chat/:id/rating | Đề xuất với Tài. `helpful` là boolean. Tin thuộc phiên khác trả 404. |
| Khi gặp lỗi | 400 nếu câu trống, 401 nếu phiên sai, 429 trước byte đầu và gợi ý thử lại, 503 khi dịch vụ không sẵn sàng. Lỗi sau khi đã gửi dữ liệu sẽ ngắt luồng. |

Một lượt hoàn chỉnh ghi một dòng `ChatLogs` cho cả câu hỏi lẫn câu trả lời, kể cả từ chối. Không ghi lượt dở dang. Chỉ dùng `CurrentStay`, bỏ qua thông tin phòng do khách gửi. Đối chiếu client nhánh Tài tại `88e5c32`, không sửa màn hình chat. Cần xác nhận cấu trúc đánh giá, danh sách chủ đề, phiên bản nguồn, quy trình thu hồi và ngưỡng tìm kiếm với Tài.

## 3. Thử timeline và FCM trên Android

- Đặt `EXPO_PUBLIC_API_URL` theo máy chủ. Đăng nhập phòng 204 bằng mã thử `X7M-41Q`, mở **Theo dõi yêu cầu**. Đăng nhập web bằng tài khoản bếp mẫu trên môi trường thử. Nhận đơn 412 rồi hoàn tất. Kiểm tra timeline trên app, đồng thời phòng 101 không nhận sự kiện. Thử lại với yêu cầu dọn phòng.
- Socket.IO dùng WebSocket với `auth.token`. Server kiểm tra JWT, chọn phòng socket theo stay ID, kiểm tra lại khi gửi. Sự kiện `request.updated` có `eventId` từ lịch sử, `requestId` và `status`. App bỏ qua ID lặp/cũ, gọi lại `GET /api/me/requests` khi có sự kiện, kết nối lại hoặc quay lại app. Tắt mạng, đổi trạng thái, bật lại mạng và so với REST.
- Bật `FCM_ENABLED=true` ở backend có Firebase Admin credentials. Cấu hình Firebase cho package `vn.heartsteal.guest`. Đặt `google-services.json` đã gitignore ở app hoặc biến file EAS `GOOGLE_SERVICES_JSON`. Bật `EXPO_PUBLIC_ENABLE_FCM=true` trước khi tạo bản Android mới. Dùng development build có native module, không kiểm tra FCM bằng Expo Go.
- App tạo kênh `requests`, xin quyền và gửi token FCM gốc qua `POST /api/me/devices` với `token`. Mỗi lần đăng nhập có jti riêng. Khi từ chối quyền, app gọi `DELETE /api/me/devices`. Backend thu hồi liên kết lúc đăng xuất thành công, đổi mã hoặc trả phòng. Mất mạng khi đăng xuất có thể trì hoãn thu hồi tới khi liên kết được thay thế, hết hạn hoặc trả phòng. Push không chứa tên khách, số phòng hoặc nội dung đơn.
- Kiểm tra máy thật khi chạy nền, từ chối quyền, đổi token, đăng xuất, đổi khách cùng phòng. Không dùng thông tin xác thực sản xuất. Kết thúc bằng cách dừng server rồi chạy `docker compose --profile test stop test-db`. DB test dùng bộ nhớ tạm nên dữ liệu thử mất khi dừng.

## Biên bản kiểm tra ngày 26/12/2026

- Nhánh feature/tien-week6 tại ef884fa, chưa stage hay commit. Đã đọc Jira trực tiếp. SCRUM-49 đang Done, cần đối chiếu bằng chứng HTTPS và CI. SCRUM-28, SCRUM-30, SCRUM-53 đang To Do, đề xuất In Progress cho đến khi kiểm tra tích hợp thật.
- PostgreSQL 16.16, pgvector 1.0.0. Cả bốn migration chạy trên DB mới. 70 test backend, 3 test app và 4 test client đọc từ nhánh Tài tại 88e5c32 đều đạt. Đã chạy lint, typecheck, build backend và staff-web, xuất bundle Android. Health cục bộ trả ok/up.
- Máy ảo Android API 37 x86_64, APK debug build tạm qua Gradle với NDK 28.2 và giảm chiều dài đường dẫn CMake trên Windows. Gọi API nhân viên, quan sát đơn 412 từ chờ sang chuẩn bị và hoàn tất, yêu cầu 413 sang đang dọn. Dừng backend thấy thông báo mất kết nối và lịch sử còn nguyên. Tự kết nối lại được kiểm tra riêng bằng socket client.
- Chưa kiểm tra push thật, Gemini thật, HTTPS công khai, GitHub Actions trên PR hoặc dữ liệu của nhóm. npm audit gốc báo 0, guest-app còn 5 moderate và 2 high. npm 11.13 có thể báo invalid khi xem overrides, npm 11.21.3 nhận đúng các phiên bản đã ghim.
- Khi ghép với Tài lưu ý app.module.ts, schema.prisma và home.tsx. Giữ cả route báo cáo, tri thức, đặt món, chat và theo dõi. Khi chia commit cần tách từng phần trong tệp dùng chung, đặc biệt hai lockfile, cấu hình và schema.

### Tệp đã thay đổi hoặc thêm

- `.github/workflows/ci.yml`
- `apps/backend/.env.example`
- `apps/backend/package.json`
- `apps/backend/prisma/migrations/20261226010100_scrum30_knowledge/migration.sql`
- `apps/backend/prisma/migrations/20261226010200_scrum28_push/migration.sql`
- `apps/backend/prisma/schema.prisma`
- `apps/backend/scripts/health.mjs`
- `apps/backend/scripts/ingest.ts`
- `apps/backend/src/app.module.ts`
- `apps/backend/src/auth/auth.service.ts`
- `apps/backend/src/chat/chat.controller.ts`
- `apps/backend/src/chat/chat.service.ts`
- `apps/backend/src/environment.ts`
- `apps/backend/src/knowledge/knowledge.service.ts`
- `apps/backend/src/requests/devices.controller.ts`
- `apps/backend/src/requests/firebase-push.ts`
- `apps/backend/src/requests/requests.module.ts`
- `apps/backend/src/requests/requests.service.ts`
- `apps/backend/src/requests/tracking.gateway.ts`
- `apps/backend/src/rooms/rooms.service.ts`
- `apps/backend/test/chat.e2e.spec.ts`
- `apps/backend/test/env.ts`
- `apps/backend/test/production.spec.ts`
- `apps/backend/test/rag.e2e.spec.ts`
- `apps/backend/test/tracking.e2e.spec.ts`
- `apps/backend/vitest.config.ts`
- `apps/guest-app/.env.example`
- `apps/guest-app/app.config.js`
- `apps/guest-app/eslint.config.js`
- `apps/guest-app/package-lock.json`
- `apps/guest-app/package.json`
- `apps/guest-app/src/app/(guest)/_layout.tsx`
- `apps/guest-app/src/app/(guest)/home.tsx`
- `apps/guest-app/src/app/(guest)/housekeeping.tsx`
- `apps/guest-app/src/app/(guest)/tracking.tsx`
- `apps/guest-app/src/app/index.tsx`
- `apps/guest-app/src/lib/api.ts`
- `apps/guest-app/src/lib/locales.ts`
- `apps/guest-app/src/lib/requests.tsx`
- `apps/guest-app/src/lib/requestUpdates.ts`
- `apps/guest-app/tracking.test.mjs`
- `compose.yaml`
- `docs/deploy.md`
- `docs/week6.md`
- `eslint.config.mjs`
- `package-lock.json`
- `package.json`
- `README.md`
