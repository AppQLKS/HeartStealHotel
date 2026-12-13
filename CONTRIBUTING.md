# Quy trình Git (Git Flow) – HeartStealHotel

| Nhánh | Mục đích | Ai được push |
|---|---|---|
| `main` | Code chạy production, gắn tag `v0.1`, `v1.0`… | Chỉ admin |
| `develop` | Tích hợp các feature | Chỉ qua Pull Request |
| `feature/*` | Mỗi chức năng một nhánh, tách từ `develop` | Thành viên |
| `release/vX.Y` | Chuẩn bị phát hành, tách từ `develop` → merge vào `main` + `develop` | Admin |
| `hotfix/*` | Sửa lỗi gấp, tách từ `main` → merge vào `main` + `develop` | Admin |

## Các phần chuyển từ AppQLKS

1. `feature/scaffold` – monorepo, NestJS + Swagger, Prisma schema, staff web, app Expo
2. `feature/auth-rbac` – JWT, phân quyền theo bộ phận, quản lý tài khoản nhân viên
3. `feature/stay-room-code` – nhận phòng tạo lượt lưu trú + mã phòng 6 ký tự, đổi mã, phòng sẵn sàng
4. `feature/room-service` – thực đơn, đặt món
5. `feature/housekeeping-dispatch` – dọn phòng, tiện nghi, hàng đợi + Claim
6. `feature/realtime-push` – Socket.IO + Firebase Cloud Messaging
7. `feature/ai-chatbot` – chatbot LLM, RAG trên kiến thức khách sạn, Tool Calling
8. `feature/reports` – báo cáo cho quản lý
9. `feature/express-checkout` – trả phòng nhanh

## Luồng làm việc

```bash
git checkout develop && git pull
git checkout -b feature/<ten-feature>
# ... code & commit ...
git push origin feature/<ten-feature>
# Mở Pull Request: feature/<ten-feature> → develop
```

Commit message: `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `test:`.
