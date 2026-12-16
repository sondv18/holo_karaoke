# 02 · Đặc tả nghiệp vụ và kỹ thuật — HOLO Karaoke

Tiền lưu **số nguyên đồng**. Thời gian lưu **mili-giây UTC**; khung giờ của bảng giá, khung khuya, ngày
lễ, "ngày", giờ mở cửa tính theo **múi giờ của quán** (cài đặt). Máy chủ luôn tự tính lại tiền, không
tin số do giao diện gửi lên. Test đặt tên theo mã quy tắc (`tests/*.test.ts`,
`packages/shared/src/*.test.ts`; nghiệp vụ riêng karaoke ở `tests/karaoke.test.ts`).

> Trong mã giữ tên của khuôn HOLO Bida để dễ đồng bộ lõi: `dining_tables` / `table` = **phòng**,
> `table_types` = **loại phòng**, `play_segments` = **đoạn hát**.

---

## 1. Khu vực, loại phòng, phòng
- Khu vực (`areas`): tên (Tầng 1, Tầng 2 · VIP…), thứ tự. Loại phòng (`table_types`): tên (Thường, VIP,
  Party…) + **bảng giá**.
- Phòng (`dining_tables`): khu vực, loại phòng, tên, thứ tự, **sức chứa** (`capacity`, 0 = không giới
  hạn), **đồ dùng** (`items_json`: tên + số lượng phải có, ví dụ 2 micro, 1 điều khiển), `active`,
  `locked`, `needs_cleaning`.
- Trạng thái phòng **suy ra**: có đoạn hát đang chạy → *Đang hát*; phiên mở đang tạm dừng → *Tạm
  dừng*; phiên mở đã dừng giờ → *Đã dừng giờ*; `needs_cleaning` → *Chờ dọn*; `locked` → *Tạm khóa*;
  còn lại *Trống*. Sơ đồ phòng kèm giờ hẹn kết thúc và lượt đặt kế tiếp trong 24 giờ.
- **BR-P06** Thanh toán xong (hoặc chuyển phòng) phòng cũ chuyển *Chờ dọn*. Phòng chưa dọn / tạm khóa
  không mở được.
- **BR-P07 Kiểm kê khi dọn.** Xác nhận dọn (`clean.confirm`) phải khai đủ số lượng thực tế của **mọi**
  đồ dùng đã khai báo cho phòng. Thiếu hoặc hỏng → ghi `damages` (nguồn `check`, không kèm tiền) và
  biên bản `room_checks` (người, lúc, từng món phải có / thực tế / hỏng, ghi chú). Muốn thu khách sau khi
  hóa đơn đã chốt thì lập chứng từ điều chỉnh (BR-K03).
- **BR-P08 Hư hỏng trong phiên.** Ghi hư hỏng (`damages`, nguồn `session`, `clientKey`) khi phiên còn
  mở; kèm tiền bồi thường thì cần `payment.process`, tiền cộng vào hóa đơn. Ghi nhầm thì xóa (cần
  `order.price` + lý do) khi chưa thanh toán. Phiên đã đóng → `SESSION_CLOSED`.

## 2. Bảng giá giờ (`rate_plans`)
| Trường | Ý nghĩa |
|---|---|
| `basePricePerHour` | Giá giờ thường (ngoài mọi khung) |
| `bands[]` | Khung giá: tên, ngày áp dụng (bit 0 = CN … bit 6 = T7), `startMin`–`endMin` (phút trong ngày, giờ địa phương), giá / giờ, cờ cao điểm |
| `roundingMinutes`, `roundingMode` | Làm tròn tổng thời gian theo bội số phút: `up` / `nearest` / `down` |
| `minMinutes` | Thời gian tính tối thiểu mỗi phiên |
| `graceMinutes` | Hát dưới số phút này không tính tiền giờ (mở nhầm phòng); 0 = tắt |
| `pausePolicy`, `maxPauseMinutes` | `none` không cho tạm dừng · `free` tự do · `limited` tối đa N phút / phiên |
| `amountRound` | Làm tròn tiền giờ / từng khoản phụ thu tới bội số (ví dụ 1.000đ) |
| `latePercent`, `lateStartMin`, `lateEndMin` | Phụ thu giờ khuya (%), khung khuya (được qua nửa đêm, ví dụ 23:00–06:00); 0 = tắt |
| `holidayPercent` | Phụ thu ngày lễ (%); ngày lễ khai báo ở Cài đặt (`holidays`, yyyy-mm-dd) |
| `extraGuestPerHour` | Phụ thu quá sức chứa: đồng / người vượt / giờ |

- **BR-T02** Khung giá trong cùng một ngày không chồng lấn; `startMin < endMin`; khung qua nửa đêm khai
  báo thành hai dòng. Khung khuya `lateStartMin ≠ lateEndMin`. Bảng giá sai bị từ chối khi lưu.
- Sửa bảng giá **không** ảnh hưởng đoạn hát đang chạy: mỗi đoạn chụp bảng giá lúc bắt đầu vào
  `play_segments.plan_json`. Mọi lần sửa ghi nhật ký giá trị trước / sau.

## 3. Phụ thu (hàm thuần `computeSurcharges` ở `packages/shared/src/timing.ts`)
- **BR-S01 Giờ khuya.** Lát thời gian được cắt thêm tại mép khung khuya; phụ thu = Σ tiền lát rơi trong
  khung khuya × `latePercent` của bảng giá đoạn đó. Khung qua nửa đêm (start > end) hợp lệ.
- **BR-S02 Ngày lễ.** Phụ thu = Σ tiền lát có **ngày địa phương** nằm trong danh sách ngày lễ ×
  `holidayPercent`. Lát vừa khuya vừa lễ chịu cả hai khoản (cộng trên tiền gốc, không nhân dồn).
- **BR-S03 Quá số người.** Số khách > sức chứa phòng (> 0) → (khách − sức chứa) × `extraGuestPerHour` ×
  giờ tính tiền (sau làm tròn / tối thiểu). Sửa số khách (`/sessions/:id/guests`) thì tính lại.
- **BR-S04** Phụ thu hiện riêng từng dòng trên phiên, bill, hóa đơn; hóa đơn chốt `surcharge_amount`
  và chi tiết trong `bill_json`. Tiền giờ trên sơ đồ phòng đã cộng phụ thu.

## 4. Đặt phòng (`bookings`)
Trường: mã `DP…`, phòng, khách, SĐT, số người, `start_at`, `end_at`, ghi chú, trạng thái `booked` /
`checked_in` / `cancelled` / `no_show`, `session_id`, lý do hủy, `client_key`. Cài đặt quán:
`bookingHoldMinutes` (giữ phòng trước giờ đặt, mặc định 30) và `bookingGraceMinutes` (chờ khách tối đa
sau giờ đặt, mặc định 30).
- **BR-B01** Tạo lượt đặt cần `booking.manage`; `clientKey` chống tạo trùng.
- **BR-B02 Trùng lịch.** Lượt đặt `booked` cùng phòng không được chồng giờ (`SCHEDULE_CONFLICT`); kề nhau
  (kết thúc = bắt đầu) hoặc khác phòng thì được. Lượt đã hủy / không tới không chiếm lịch. Hủy bắt buộc lý
  do; đánh dấu *khách không tới* là một kiểu hủy.
- **BR-B03 Giữ phòng.** Trong khoảng [giờ đặt − giữ phòng, giờ đặt + chờ khách) khách vãng lai không mở
  được phòng (`ROOM_RESERVED`). Khách vãng lai khai *định hát N phút* mà giờ kết thúc chồng lượt đặt sau
  → từ chối.
- **BR-B04 Nhận khách.** Mở phiên trên phòng đã đặt, giờ hẹn kết thúc = max(giờ kết thúc lượt đặt, bây
  giờ + 15 phút); lượt đặt → `checked_in`; gọi lại trả phiên đã mở. Quá thời gian chờ khách thì phòng nhả
  cho khách khác.
- **BR-B05 Giờ hẹn & thêm giờ.** Thêm giờ dời giờ hẹn từ max(giờ hẹn, bây giờ); chuyển phòng, thêm giờ
  mà chồng lượt đặt kế tiếp thì từ chối. Giờ hẹn chỉ để nhắc và chặn trùng lịch; tiền vẫn tính theo
  đồng hồ thực.

## 5. Phiên tính giờ (lõi giữ từ khuôn nhóm tính giờ)
Dữ liệu: `dining_sessions` (phiên mã `PH…`, `timer_state` running / paused / stopped, `client_key`,
`member_id`, `guests`, `planned_end_at`, `booking_id`), `play_segments` (phòng, `started_at`,
`ended_at`, `end_reason` pause / move / stop, `plan_json`), `play_pauses`, `time_adjustments`.

- **BR-T01 Chống mở trùng phòng.** Chỉ mở được phòng trống; chỉ mục duy nhất: mỗi phòng tối đa một
  đoạn đang chạy — hai máy bấm cùng lúc thì một bên nhận `TABLE_BUSY`. Gửi lại cùng `clientKey` trả lại
  phiên đã mở.
- **BR-T03 Tách đoạn giá.** Tiền giờ cắt mỗi đoạn thành **lát** tại mép khung giá, mép khung khuya, nửa
  đêm địa phương và lúc **chuyển phòng**. Mỗi lát một đơn giá; hóa đơn gộp lát cùng phòng + khung + đơn giá.
- **BR-T04 Làm tròn** trên **tổng thời gian cả phiên** theo bảng giá đoạn cuối; chênh lệch dồn vào lát cuối.
- **BR-T05 Tối thiểu và miễn phí.** Tổng < `graceMinutes` → 0đ; tổng < `minMinutes` → tính bằng `minMinutes`.
- **BR-T06 Tạm dừng** theo `pausePolicy` (`none` chặn, `free`, `limited` phần vượt tính như đang hát).
- **BR-T07 Chuyển phòng.** Đóng đoạn ở phòng cũ, mở đoạn ở phòng mới với bảng giá phòng mới; giờ đã hát
  ở phòng cũ giữ giá cũ; phòng cũ *Chờ dọn*. Phòng mới phải trống, không bị giữ cho lượt đặt (BR-B03/B05).
- **BR-T08/T09 Đồng hồ theo giờ máy chủ**, không có bộ đếm trong bộ nhớ: khởi động lại / mất mạng không mất giờ.
- **BR-T10 Chỉnh giờ** cần `time.adjust` + lý do; không vượt hiện tại, không chồng đoạn; lưu `time_adjustments`.

## 6. Gọi đồ & quầy bar / bếp
- Món: `kind` = `drink` / `food` / `fruit` (trái cây) / `rental` (thuê thêm micro…) / `other`, `no_prep`.
- **BR-O01** Gọi thêm một **đợt** có `clientKey`; chỉ phần mới gửi xuống quầy; giá chốt lúc gọi.
- **BR-O02** Số lượng theo trạng thái `qty` / `done_qty` / `served_qty` / `void_qty`. Hủy phần đã làm
  cần `order.void` + lý do — người không có quyền gửi yêu cầu duyệt (BR-A03).
- Quầy bar / bếp đánh dấu làm xong; nhân viên xác nhận **đã mang vào phòng**.

## 7. Yêu cầu duyệt (`approvals`)
- **BR-A01** Người không có `time.adjust` / `order.void` gọi thẳng bị 403; thay vào đó gửi yêu cầu
  (`time.adjust`: đoạn, trường, giá trị mới, lý do; `order.void`: dòng món, số lượng, lý do).
- **BR-A02** Người có quyền tương ứng duyệt → máy chủ thực hiện thao tác với tư cách người duyệt, lý do
  ghi kèm tên người yêu cầu; từ chối bắt buộc ghi chú. Yêu cầu đã xử lý không xử lý lại (`APPROVAL_DONE`).
- **BR-A03** Phiên còn yêu cầu chờ duyệt thì chưa thanh toán được (`PENDING_APPROVAL`).

## 8. Tiền
- **BR-M01** Bill = tiền giờ + phụ thu + tiền đồ + bồi thường − ưu đãi hội viên − giảm giá − cọc.
  Thanh toán khi đồng hồ còn chạy thì máy chủ tự dừng giờ.
- **BR-M02 Cọc** trong phiên (cần ca, BR-C01); cọc thừa hoàn tiền mặt.
- **BR-M03 Giảm giá** cần `order.price` + lý do.
- **BR-M04 Chia tiền nhóm**, nhiều hình thức (tiền mặt / chuyển khoản / QR / thẻ), tiền thối.
- **BR-M05 Hóa đơn bất biến** (`bill_json`, `surcharge_amount`, `damage_amount`).
- **BR-M06 Chống thu hai lần** bằng `clientKey`. **BR-M07 Hội viên** % giảm giờ / đồ.

## 9. Chi phí (`expenses`)
- **BR-E01** Ghi phiếu chi (`expense.manage`): ngày, nhóm (Nhập hàng, Điện nước, Lương, Sửa chữa, Bản
  quyền nhạc, Khác), số tiền, hình thức, ghi chú, `clientKey`. Không xóa: hủy (`expense.void`) bắt buộc lý
  do, ca đã đóng thì không hủy. Báo cáo trừ chi phí ra *Thu trừ chi*.
- **BR-E02** Chi tiền mặt gắn vào ca đang mở của người ghi và trừ vào *tiền mặt phải có*; bật bắt buộc
  mở ca mà chưa mở ca thì không chi tiền mặt được (`NO_SHIFT`).

## 10. Ca thu ngân
- **BR-C01** Bật *Bắt buộc mở ca* thì chưa mở ca không thu cọc / thanh toán / chi tiền mặt được.
- **BR-C02 Đối soát cuối ca.** Tiền mặt phải có = đầu ca + tiền mặt thu (cọc, thanh toán, trừ thối /
  hoàn) − chi tiền mặt. Đóng ca nhập tiền đếm được → chênh lệch.

## 11. Kiểm soát chung
- **BR-K01 Nhật ký**: ai, lúc nào, cũ / mới, lý do — bảng giá, chỉnh giờ, hủy món, giảm giá, điều chỉnh
  hóa đơn, đặt / hủy phòng, duyệt, hư hỏng, chi phí, đóng ca, chuyển phòng…
- **BR-K02 Phân quyền** theo vai trò (mục 13); máy chủ luôn kiểm lại.
- **BR-K03 Chứng từ điều chỉnh** liên kết hóa đơn đã chốt (mã `DC…`), không sửa / xóa hóa đơn.
- **BR-K04 Chống gửi trùng** bằng `clientKey` cho mọi thao tác tạo dữ liệu.
- Tìm kiếm & lọc; xuất Excel; sao lưu tự động + sao lưu ngay.

## 12. Báo cáo
- **BR-R01 Công suất phòng** = giờ hát / (giờ mở cửa × số phòng), theo phòng và tổng.
- **BR-R02 Giờ hát** theo khung giờ và theo loại phòng.
- **BR-R03 Doanh thu** tách tiền phòng (giờ + phụ thu) / dịch vụ (đồ) / bồi thường / giảm giá / điều
  chỉnh, theo ngày; chi phí theo nhóm và *Thu trừ chi*; danh sách hư hỏng; món bán chạy.
- **BR-R04 Ca thu ngân** trong kỳ; xuất Excel nhiều trang tính (thêm *Chi phí*, *Hư hỏng*).

## 13. Phân quyền
| Quyền | Chủ | Quản lý | Thu ngân | Phục vụ | Bar / bếp |
|---|---|---|---|---|---|
| Sơ đồ phòng, mở / dừng / chuyển phòng, thêm giờ (`table.*`) | ✓ | ✓ | ✓ | ✓ | |
| Đặt phòng, nhận khách, hủy đặt (`booking.manage`) | ✓ | ✓ | ✓ | ✓ | |
| Tạm dừng (`time.pause`) | ✓ | ✓ | ✓ | ✓ | |
| Chỉnh giờ / duyệt chỉnh giờ (`time.adjust`) | ✓ | ✓ | gửi yêu cầu | gửi yêu cầu | |
| Gọi đồ, sửa (`order.create/edit`) | ✓ | ✓ | ✓ | ✓ | |
| Hủy món đã làm / duyệt (`order.void`) | ✓ | ✓ | gửi yêu cầu | gửi yêu cầu | |
| Giảm giá, xóa hư hỏng ghi nhầm (`order.price`) | ✓ | ✓ | ✓ | | |
| Màn quầy (`bar.*`) | ✓ | ✓ | | | ✓ |
| Xác nhận mang vào phòng (`serve.confirm`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thu cọc, thanh toán, bồi thường (`payment.process`) | ✓ | ✓ | ✓ | | |
| Điều chỉnh hóa đơn (`invoice.adjust`) | ✓ | ✓ | | | |
| Ca của mình / mọi ca (`shift.own/all`) | ✓/✓ | ✓/✓ | ✓/ | | |
| Kiểm kê & dọn phòng (`clean.confirm`) | ✓ | ✓ | ✓ | ✓ | |
| Ghi chi phí / hủy phiếu chi (`expense.manage/void`) | ✓/✓ | ✓/✓ | ✓/ | | |
| Hội viên (`member.manage`) | ✓ | ✓ | ✓ | | |
| Báo cáo, nhật ký (`report.view`, `audit.view`) | ✓ | ✓ | | | |
| Thực đơn, phòng & bảng giá (`menu/venue.manage`) | ✓ | ✓ | | | |
| Sao lưu, cài đặt, tài khoản | ✓ | | | | |

## 14. Dữ liệu (migration `apps/server/src/db/migrations.ts`)
`0001_init` · `0002_venue` (areas, rate_plans, table_types, dining_tables) · `0003_menu` (thêm kind
`fruit`) · `0004_sessions` · `0005_money` · `0006_karaoke` (sức chứa, đồ dùng phòng; cột phụ thu bảng
giá; `planned_end_at`, `booking_id` của phiên; `surcharge_amount`, `damage_amount` hóa đơn; bảng
`bookings`, `room_checks`, `damages`, `approvals`, `expenses`). Chưa phát hành nên 0003 được sửa; từ bản
phát hành đầu tiên migration chỉ thêm mới.
