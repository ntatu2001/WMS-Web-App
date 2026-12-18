# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Ba vai trò, thao tác trên máy tính để bàn hoặc máy tính bảng:

- **Nhân viên kho (Staff):** tạo phiếu nhập kho, phiếu xuất kho và kiểm kê.
- **Quản lý (Manager):** như Staff, thêm theo dõi lô chưa hoàn thành, quản lý phiếu, xem sơ đồ lưu trữ, tra cứu lịch sử và danh mục.
- **Quản trị (Admin):** như Manager, thêm trang Tổng quan, tạo mới danh mục, tạo tài khoản và quản lý tài liệu cho trợ lý AI.

## Product Purpose

Hệ thống quản lý kho (WMS) cho nhập kho, xuất kho, kiểm kê, vị trí lưu trữ, lịch sử và danh mục.

Đây là **đồ án** lấy bài toán kho của doanh nghiệp Trường Nguyên (sản phẩm cao su) làm mẫu; hệ thống không được mô tả như đang vận hành thật.

## Positioning

Ngoài ghi chép phiếu, hệ thống dùng một dịch vụ lập lịch riêng để phân bổ vị trí lưu trữ khi nhập và xuất, và hiển thị kết quả trên sơ đồ kho.

## Operating Context

- Phiếu nhập/xuất tạo bằng tay hoặc nhập từ file Excel theo mẫu.
- Dữ liệu xuất ra Excel và PDF; chứng từ kế toán PDF luôn bằng tiếng Việt.
- Trang Tổng quan cập nhật theo thời gian thực.

## Capabilities and Constraints

- Frontend React + Vite; backend (WarehouseAPI) và dịch vụ lập lịch nằm ngoài repo này.
- Phải giữ khi thiết kế lại:
  - Giao diện sáng và tối.
  - Hai ngôn ngữ Việt và Anh.
  - Luồng thao tác, cấu trúc menu/tab và phân quyền theo vai trò; chỉ thay đổi giao diện.
  - Mẫu Excel nhập liệu và chứng từ PDF.
- Trợ lý AI là tính năng tùy cấu hình, có thể không bật.

## Brand Commitments

- Tên và logo hiện có: Trường Nguyên (`src/assets/truong_nguyen_logo.png`).
- Khi thiết kế lại: giữ nguyên logo Trường Nguyên và màu nhận diện navy + teal (người dùng xác nhận).

## Evidence on Hand

- Dữ liệu mẫu và bảng tra cứu trong `src/app/mockData/`.
- Mẫu Excel trong `public/` và `ExcelTemplate/`.
- Không có số liệu hiệu quả, khách hàng hay nhận xét người dùng thật; không được bịa ra.

## Product Principles

1. Việc hằng ngày (tạo phiếu, kiểm kê, tra cứu) phải rõ ràng và làm được trên cả màn hình lớn lẫn tablet.
2. Mỗi vai trò chỉ thấy những gì mình được làm.
3. Thiết kế lại thay đổi cách trình bày, không thay đổi nghiệp vụ.
4. Giao diện phải đủ chuyên nghiệp và nhất quán để trình bày như một sản phẩm hoàn chỉnh.
