# 01 · Mô tả sản phẩm — HOLO Karaoke

**HOLO Karaoke** — phần mềm quản lý quán karaoke: khai báo khu vực, loại phòng (thường / VIP / party),
sức chứa, đồ dùng trong phòng, bảng giá giờ theo ngày / khung giờ, phụ thu giờ khuya / ngày lễ / quá số
người; nhận khách vãng lai hoặc đặt phòng trước (kiểm tra trùng lịch), mở phiên hát và tính giờ theo đồng
hồ máy chủ, thêm giờ, tạm dừng theo chính sách, chuyển phòng tách giá theo từng phòng; gọi đồ uống /
trái cây / đồ ăn / thuê thêm theo phòng, quầy bar / bếp xác nhận mang vào; thu cọc, ưu đãi hội viên,
giảm giá có lý do, chia tiền nhóm, thanh toán nhiều hình thức; kiểm kê đồ dùng và ghi hư hỏng khi dọn
phòng; yêu cầu duyệt cho chỉnh giờ và hủy món đã làm; chi phí, ca thu ngân, báo cáo công suất phòng,
doanh thu phòng / dịch vụ, chi phí.

Thuộc bộ sản phẩm HOLO, dựng từ khuôn **HOLO Bida** (nhóm tính giờ): chạy **offline trên một máy
Windows** hoặc **trên VPS** (nhiều máy / điện thoại qua mạng), giao diện Việt / Anh, sáng / tối, mã
nguồn mở GPL-3.0-or-later.

## Khác biệt so với khuôn HOLO Bida
| Nghiệp vụ | Bida | Karaoke |
|---|---|---|
| Đơn vị tính giờ | Bàn | **Phòng** có loại phòng, **sức chứa**, đồ dùng |
| Phụ thu | Không | **Giờ khuya** (%), **ngày lễ** (%), **quá số người** (đ / người / giờ) |
| Nhận khách | Vãng lai | Vãng lai hoặc **đặt phòng trước**, giữ phòng, nhả phòng khi khách không tới |
| Giờ hẹn | Không | **Định hát N phút / thêm giờ**, kiểm tra trùng lượt đặt kế tiếp |
| Dọn | Xác nhận dọn | **Kiểm kê đồ dùng** (micro, điều khiển…), biên bản thiếu / hỏng |
| Hư hỏng | Không | Ghi hư hỏng trong phiên, **bồi thường** cộng vào hóa đơn |
| Chỉnh giờ / hủy món đã làm | Người có quyền tự làm | Người không có quyền **gửi yêu cầu duyệt** |
| Chi phí | Không | Phiếu chi (nhập hàng, điện nước, bản quyền nhạc…), chi tiền mặt trừ vào ca |

## Lõi nghiệp vụ
1. **Phiên hát** (`dining_sessions`) — một lượt khách từ lúc mở phòng tới lúc thanh toán; gồm các
   **đoạn hát** (`play_segments`: một phòng, một bảng giá chụp lúc bắt đầu đoạn), các lần tạm dừng,
   chỉnh giờ; có thể có **giờ hẹn kết thúc** và gắn với **lượt đặt phòng**. Đồng hồ suy ra từ mốc thời
   gian lưu trong cơ sở dữ liệu nên máy chủ khởi động lại hay mất mạng cũng không mất giờ.
2. **Bảng giá giờ** — giá giờ thường + khung giá theo thứ trong tuần (giờ vàng, cuối tuần), làm tròn,
   tối thiểu, miễn phí khi mở nhầm, chính sách tạm dừng, **phụ thu khuya / lễ / quá người**.
3. **Đặt phòng** — mã `DP…`, giờ bắt đầu – kết thúc, khách, SĐT, số người, ghi chú; máy chủ chặn trùng
   lịch; giữ phòng trước giờ đặt, chờ khách tối đa N phút; nhận khách mở phiên với giờ hẹn = giờ kết thúc.
4. **Gọi đồ & quầy bar / bếp** — đồ uống, đồ ăn, **trái cây**, **thuê thêm** (micro…); món cần làm gửi
   xuống quầy theo đợt, theo dõi số lượng theo trạng thái (đặt / làm xong / đã mang vào phòng / hủy).
5. **Tiền** — tiền giờ + phụ thu + đồ + bồi thường − hội viên − giảm giá − cọc; thanh toán nhiều hình
   thức, chia tiền nhóm, hóa đơn chốt bất biến, chứng từ điều chỉnh liên kết, ca thu ngân, chi phí.

## Quy trình
(Đặt phòng →) mở phòng (số khách, định hát bao lâu, hội viên) → đồng hồ chạy → *gọi đồ / thêm giờ /
tạm dừng / chuyển phòng / thu cọc / ghi hư hỏng* → dừng giờ → thanh toán → phòng **Chờ dọn** → kiểm kê
đồ dùng & xác nhận dọn → Trống.

## Trạng thái phòng
Trống · Đang hát · Tạm dừng · Đã dừng giờ (chờ thanh toán) · Chờ dọn · Tạm khóa; kèm nhãn **lượt đặt
kế tiếp** và **giờ hẹn kết thúc / quá giờ hẹn**.

## Phạm vi theo giai đoạn
- **Bản 0.1 (đã làm):** khu vực, loại phòng, phòng (sức chứa, đồ dùng), bảng giá giờ + phụ thu, sơ đồ
  phòng với đồng hồ và giờ hẹn, đặt phòng & nhận khách, mở / thêm giờ / tạm dừng / dừng / hát tiếp /
  chuyển phòng / chỉnh giờ, gọi đồ + quầy bar / bếp, cọc, hội viên, thanh toán & chia tiền, kiểm kê &
  hư hỏng, yêu cầu duyệt, chi phí, chứng từ điều chỉnh, ca thu ngân, báo cáo + Excel, nhật ký, sao lưu,
  dữ liệu mẫu.
- **Giai đoạn 2:** cọc giữ chỗ khi đặt phòng (thu trước, trừ khi nhận khách), nhắc hết giờ bằng âm thanh,
  in hóa đơn khổ 58 / 80 mm, kho đồ uống & giá vốn, gói giờ / combo, tích điểm hội viên, ghép phòng.
- **Giai đoạn 3:** nhiều chi nhánh, kết nối đầu karaoke (tắt nhạc khi hết giờ), khách gọi đồ bằng QR
  trong phòng.

Chi tiết đặc tả ở [02-dac-ta.md](02-dac-ta.md); kế hoạch & màn hình ở [03-ke-hoach.md](03-ke-hoach.md).
