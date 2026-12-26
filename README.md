# HeartStealHotel

App dịch vụ phòng cho khách lưu trú (room service, dọn phòng) tích hợp chatbot AI, dành cho khách sạn mini, homestay, khách sạn boutique.
Viết lại từ AppQLKS trên stack: NestJS + PostgreSQL (Neon) · Expo (EAS) · React + Vite · JWT + RBAC · Socket.IO · FCM · chatbot LLM (RAG + Tool Calling).

## Cấu trúc monorepo

```
apps/
  backend/     NestJS – REST API (Swagger), Prisma + PostgreSQL, Socket.IO      (cổng 4000)
  staff-web/   React + Vite – web lễ tân, bếp, buồng phòng, quản lý            (cổng 5173)
  guest-app/   Expo (React Native) – app Android cho khách, build bằng EAS
```

`backend` và `staff-web` là npm workspaces (cài chung ở thư mục gốc). `guest-app` cài riêng
(`cd apps/guest-app && npm install`) để giữ đúng phiên bản React của Expo và build EAS gọn hơn.

## Chạy dự án

Yêu cầu Node.js 22.12 trở lên.

```bash
# Tạo file cấu hình nếu chưa có. Giữ nguyên .env đã thiết lập.
cp -n apps/backend/.env.example apps/backend/.env
npm ci                                        # backend + staff-web

# CSDL mới có pgvector (Docker Compose). Không dùng DB nhóm cho seed/test.
docker compose up -d --wait db

# Lần đầu (terminal khác): tạo bảng + dữ liệu mẫu
npm run db:deploy -w apps/backend
npm run db:seed -w apps/backend

# Terminal 2 – API:  http://localhost:4000/api · Swagger http://localhost:4000/api/docs
npm run dev:backend

# Terminal 3 – staff web: http://localhost:5173  (proxy /api và /socket.io sang cổng 4000)
npm run dev:web
```

### App khách (Expo)

```bash
cd apps/guest-app
npm install
cp .env.example .env        # EXPO_PUBLIC_API_URL: 10.0.2.2 cho máy ảo, IP máy tính cho điện thoại thật
npx expo start              # quét QR bằng Expo Go, hoặc bấm "a" để mở máy ảo Android
```

Build APK/AAB bằng EAS (cần tài khoản Expo, `npx eas-cli@latest login`):

```bash
npm run eas:preview         # APK cài thử
npm run eas:production      # AAB cho Google Play
```

### Dùng PostgreSQL trên Neon

Tạo project trên [neon.tech](https://neon.tech), copy connection string vào `apps/backend/.env`:

```
DATABASE_URL=postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=require
```

Chỉ chạy migration trên nhánh DB dev riêng đã kiểm tra. Seed sẽ xóa dữ liệu, chỉ dùng trên DB mẫu cục bộ.

## Test

```bash
docker compose --profile test up -d --wait test-db
export TEST_DATABASE_URL=postgresql://postgres:ephemeral@127.0.0.1:55476/heartsteal_test
DATABASE_URL="$TEST_DATABASE_URL" npm run db:deploy -w apps/backend
npm test
docker compose --profile test stop test-db
```

Bộ test xóa dữ liệu mẫu sau mỗi lần đặt lại. Vitest yêu cầu `TEST_DATABASE_URL` riêng trên localhost.
PostgreSQL nhúng cũ (`npm run db:dev`) thiếu extension vector. Dùng Compose hoặc PostgreSQL có pgvector
cho các migration mới. Dừng DB nhúng trước nếu nó đang chiếm cổng 5433.

Xem [tài liệu tuần 6](docs/week6.md) để chạy bằng PowerShell, nạp tri thức, thử API chat, Socket.IO và FCM.
Xem [quy trình triển khai](docs/deploy.md) trước khi dùng môi trường ngoài máy cá nhân.

## Xác thực & phân quyền (JWT + RBAC)

- **Khách:** `POST /api/auth/guest { code }` bằng mã phòng 6 ký tự → JWT khách. Token hết hiệu lực ngay khi
  trả phòng hoặc khi lễ tân đổi mã phòng (so `codeVersion` của lượt lưu trú).
- **Nhân viên:** `POST /api/auth/staff { login, password }` bằng mã nhân viên hoặc email → JWT 12 giờ. Token hết
  hiệu lực khi đổi mật khẩu, bị khoá hoặc đổi bộ phận (so `tokenVersion`).
- Sai 5 lần trong 5 phút thì khoá 5 phút. Đăng xuất thu hồi đúng token đó (bảng `revoked_tokens`).
- Route khai báo quyền bằng decorator: `@StaffAuth()` (mọi nhân viên), `@StaffAuth(Department.MANAGER)`
  (chỉ quản lý), `@GuestAuth()` (khách). Không gắn decorator thì route là công khai.
- `JWT_SECRET` trong `apps/backend/.env` phải dài ít nhất 32 ký tự (xem `.env.example`).

## Tài khoản demo (sau khi seed)

**Khách:** mã phòng `A8K-92P` (phòng 305) hoặc `X7M-41Q` (phòng 204).
**Nhân viên:** mật khẩu chung `shift2026` (đổi bằng `DEMO_STAFF_PASSWORD` trước khi seed).

| Mã | Tên | Bộ phận |
|---|---|---|
| `RC-01` | Maya Lin | Lễ tân |
| `KT-02` | Marco Rossi | Bếp |
| `HK-04` | Minh Anh | Buồng phòng |
| `HK-05` | Soraia Silva | Buồng phòng |
| `MG-01` | David Park | Quản lý |

Quy trình Git xem [CONTRIBUTING.md](CONTRIBUTING.md).
