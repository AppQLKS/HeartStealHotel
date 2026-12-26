# Quản trị tri thức khách sạn

Chạy `npm run db:deploy -w apps/backend` với DATABASE_URL của môi trường cần nâng cấp. Mở /api/docs, chọn HotelKnowledgeBase và xác thực bằng token nhân viên MANAGER. Đặc tả JSON tại /api/docs-json.

GET /api/knowledge trả cả bản nháp. POST cùng đường dẫn tạo bài. Với /api/knowledge/{id}, GET đọc từng bài, PUT thay toàn bộ nội dung và DELETE xóa bài (204).

```json
{"category":"breakfast","title":"Giờ phục vụ","content":"Ví dụ minh họa, cần xác minh trước khi đăng.","published":false}
```

Các nhóm gồm policy, breakfast, amenity và nearby. Lỗi 400 khi dữ liệu sai, 401 khi chưa xác thực, 403 khi thiếu quyền và 404 khi bài không tồn tại.

Khi tích hợp chatbot, chỉ lấy bản ghi có published = true. Cần loại nội dung cũ khỏi chỉ mục khi sửa, ẩn hoặc xóa bài.

Sau khi xuất bản, sửa hoặc xóa, API đồng bộ chỉ mục nền theo thứ tự từng lần lưu. Lưu thành công chưa đảm bảo chỉ mục đã cập nhật. Khi gặp cảnh báo Knowledge sync failed, xem [hướng dẫn chạy lại](week6.md).
