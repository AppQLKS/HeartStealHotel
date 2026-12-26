# SCRUM-32 · Báo cáo giữa kỳ

Mở [slides.html](slides.html) trong trình duyệt, dùng phím mũi tên hoặc in ngang thành PDF. [Dữ liệu Jira](jira.csv) gồm 39 mục có Sprint, tính theo ngày Việt Nam. Để dựng lại mốc 21/12/2026, cộng points nếu resolved có giá trị và không sau mốc. Phạm vi và điểm lấy theo lần truy vấn hiện tại, có thể khác lịch sử tại ngày chốt. Không cộng các công việc chưa phân sprint.

## EVM lũy kế ngày 30/11/2026

- BAC theo kịch bản dự toán của nhóm bằng 8 tuần × 20 giờ × (90.000 + 120.000 + 90.000) + 1.600.000 dịch vụ = 49.600.000 đồng. Không tính dự phòng 4.960.000 đồng.
- PV = 2 × 6.000.000 = 12.000.000 đồng. Chưa có đối soát giờ thực tế, tạm giả định AC = PV. Thay AC bằng tổng giờ thực tế nhân đơn giá từng người cộng chi phí dịch vụ phát sinh trước khi kết luận về chi phí.
- EV ước tính theo điểm = BAC × 17/126 = 6.692.063 đồng. SV = EV − PV = −5.307.937 đồng. SPI = EV/PV ≈ 0,558. Trong kịch bản AC = PV, CV = SV và CPI = SPI.
- Nếu phân bổ giá trị theo ngân sách từng sprint và 17/17 điểm đã hoàn thành thì EV = PV, SPI = 1. Hai cách phân bổ khác nhau. Chưa thể kết luận chậm lịch chỉ từ SPI theo điểm.

[project.xml](project.xml) là tệp nhập MS Project cho 6 mục Sprint 1–2. Mở dưới dạng dự án mới và kiểm tra ngày trạng thái, lịch cuối tuần, baseline và Notes trước khi lưu MPP. Ngày bắt đầu là đầu sprint theo kế hoạch, ngày kết thúc theo Jira. Số liệu theo điểm nằm trong Notes, có thể khác trường EVM tự tính của Project. Chưa đối soát với MPP gốc.

## Hồ sơ đề xuất để nhóm đối chiếu với mẫu môn học

D14 slide, D15 dữ liệu tiến độ, D16 bảng tính EVM ở trên, D17 XML kế hoạch, D18 biên bản phát hành còn chờ duyệt. Chưa gắn tag v0.2.
