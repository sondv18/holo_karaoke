# 03 · Kế hoạch xây dựng — HOLO Karaoke

Nguyên tắc:
- **Dựng từ khuôn HOLO Bida** (nhóm tính giờ): sao chép, giữ đăng nhập, phân quyền, i18n, giao diện sáng /
  tối, launcher Windows, bộ cài, Docker, CI, sao lưu và **lõi phiên tính giờ**; đổi "bàn" thành **phòng**
  (loại phòng, sức chứa), thêm phụ thu, đặt phòng, kiểm kê & hư hỏng, yêu cầu duyệt, chi phí.
- **Mỗi giai đoạn kết thúc bằng một bản dùng được.**
- Quy tắc nghiệp vụ theo mã trong `02-dac-ta.md`; test đặt tên theo mã (ví dụ `BR-B02 trùng lịch: …`).
- Giấy phép & miễn trừ bắt buộc theo khuôn: `MIEN-TRU-TRACH-NHIEM.md`, `DIEU-KHOAN-BO-SUNG.md`,
  `SECURITY.md`, ô đồng ý ở màn Thiết lập lần đầu.

## Tên

| | Giá trị |
|---|---|
| Tên hiển thị | HOLO Karaoke |
| Tên kỹ thuật (exe, thư mục dữ liệu, registry, mutex) | `KaraokeHoloAI` |
| Repo | GitHub `sondv18/holo_karaoke` (chưa tạo) — thư mục máy `D:/ai_code/holo_karaoke` |
| Thư mục dữ liệu Windows | `%LOCALAPPDATA%\KaraokeHoloAI\data` |
| Tiền tố biến môi trường | `KR_` (`KR_DATA_DIR`, `KR_WEB_DIR`, `KR_PORT`, `KR_MODE`, `KR_ALLOW_LAN`, `KR_PUBLIC_HOSTS`) |
| Khóa localStorage | `kr.` |
| Gói | `@karaoke/shared`, `@karaoke/web`, `@karaoke/server` |
| Cổng mặc định | 48040 |
| Cookie phiên đăng nhập | `krsid` |
| Ảnh Docker | `ghcr.io/sondv18/holo_karaoke` |

> Đã phát hành thì **không đổi tên kỹ thuật** (thư mục dữ liệu, exe, registry) — máy đã cài sẽ mất dữ
> liệu. Chỉ đổi tên hiển thị.

## Giai đoạn 0 — Dựng khung ✅
- Sao chép HOLO Bida (bỏ node_modules, release, .git, dữ liệu) → đổi tên theo bảng trên, phiên bản 0.1.0
  ở 4 `package.json`, cookie phiên `krsid`, biểu tượng micro.
- Vai trò owner / manager / cashier / waiter / bar và bảng quyền mục 13 của `02-dac-ta.md`
  (thêm `booking.manage`, `expense.manage`, `expense.void`).
- Migration `0006_karaoke` thêm trên lõi; giữ tên bảng của khuôn (`dining_tables` = phòng).

**Xong khi:** typecheck, lint, test, build qua; đăng nhập được.

## Giai đoạn 1 — Phòng, phụ thu, đặt phòng, kiểm soát → bản 0.1 ✅

| STT | Màn hình | Ghi chú |
|---|---|---|
| 1 | Tổng quan | phòng đang hát, lượt hát & giờ hát, doanh thu, món chờ quầy |
| 2 | Sơ đồ phòng | đồng hồ theo giờ máy chủ, tiền tạm tính (gồm phụ thu), giờ hẹn / quá giờ, lượt đặt kế tiếp, sức chứa; mở phòng (số khách, định hát), kiểm kê & dọn (BR-T01, B03, P07) |
| 3 | Phiên hát | tạm dừng / tiếp / dừng / hát tiếp / thêm giờ / chuyển phòng / số khách / chỉnh giờ hoặc xin duyệt / hư hỏng / hội viên / cọc, gọi đồ (BR-T03..T10, B05, P08, A01) |
| 4 | Đặt phòng | tạo / sửa / hủy / không tới / nhận khách, lọc theo ngày, trạng thái, tìm (BR-B01..B04) |
| 5 | Yêu cầu duyệt | chờ duyệt / đã xử lý, duyệt / từ chối có ghi chú (BR-A02, A03) |
| 6 | Thanh toán | tiền giờ theo đoạn, phụ thu, đồ, bồi thường, hội viên, giảm giá, cọc, chia tiền (BR-S04, M01..M07) |
| 7 | Quầy bar / bếp, Mang vào phòng | giữ từ khuôn (KDS) |
| 8 | Thực đơn | đồ uống, đồ ăn, trái cây, thuê thêm |
| 9 | Phòng & bảng giá | khu vực, loại phòng, phòng (sức chứa, đồ dùng), bảng giá + phụ thu (BR-T02, S01..S03) |
| 10 | Chi phí | phiếu chi theo nhóm, hủy có lý do (BR-E01, E02) |
| 11 | Ca thu ngân | mở / đóng ca & đối soát, chi tiền mặt (BR-C01, C02) |
| 12 | Hóa đơn, Hội viên, Nhật ký | giữ từ khuôn (BR-K01, K03) |
| 13 | Báo cáo | công suất phòng, giờ hát, doanh thu phòng / dịch vụ, chi phí, hư hỏng, ca, Excel (BR-R01..R04) |
| 14 | Cài đặt | giờ mở cửa, bắt buộc mở ca, giữ phòng / chờ khách, ngày lễ, sao lưu, dữ liệu mẫu |

**Xong khi:** typecheck, lint, test, build qua; chạy thử trên cổng 48040 với dữ liệu mẫu.

## Giai đoạn 2
Cọc giữ chỗ khi đặt phòng; nhắc hết giờ bằng âm thanh / thông báo; in hóa đơn khổ 58 / 80 mm; kho đồ
uống & giá vốn; combo / gói giờ; tích điểm hội viên; ghép phòng; báo cáo tỉ lệ khách không tới.

## Giai đoạn 3
Nhiều chi nhánh (phân quyền theo chi nhánh, báo cáo gộp); kết nối đầu karaoke (tắt nhạc khi hết giờ);
khách gọi đồ bằng QR trong phòng.

## Đồng bộ lõi với khuôn
Lõi giữ gần nguyên khuôn HOLO Bida: `packages/shared/src/timing.ts` (thêm cắt lát khung khuya +
`computeSurcharges`), `apps/server/src/app/play.ts` (thêm giờ hẹn, thêm giờ, số khách), `money.ts`
(phụ thu, bồi thường, chi tiền mặt trong ca). Khi khuôn sửa lỗi lõi, so sánh từng file rồi mang sang.
Cookie phiên `SESSION_COOKIE` ở `apps/server/src/http/app.ts` là `krsid` — không trùng phần mềm HOLO khác
chạy cùng `127.0.0.1`.
