# HOLO Karaoke — ghi chú cho Claude

- Phần mềm quản lý quán karaoke, dựng từ khuôn **HOLO Bida** (nhóm tính giờ). Trong mã giữ tên của khuôn:
  `dining_tables` / `table` = **phòng**, `table_types` = loại phòng, `play_segments` = đoạn hát.
  Nghiệp vụ và mã quy tắc (BR-S phụ thu, BR-B đặt phòng, BR-T tính giờ, BR-P kiểm kê / hư hỏng, BR-A duyệt,
  BR-M tiền, BR-E chi phí, BR-C ca, BR-K kiểm soát, BR-R báo cáo) ở `docs/02-dac-ta.md`.
- **Lõi tính giờ** là hàm thuần ở `packages/shared/src/timing.ts` (bảng giá, tách lát theo khung / khung khuya /
  ngày / phòng, làm tròn trên tổng phiên, tối thiểu, miễn phí, `computeSurcharges` khuya / lễ / quá người).
  Máy chủ: `apps/server/src/app/play.ts` (phiên, đoạn hát, tạm dừng, chuyển phòng, thêm giờ, chỉnh giờ,
  `chargesOf`), `bookings.ts` (đặt phòng, trùng lịch, giữ phòng), `damages.ts`, `approvals.ts`, `expenses.ts`,
  `money.ts` (cọc, thanh toán, hóa đơn, điều chỉnh, ca), `venue.ts` (phòng, bảng giá, kiểm kê & dọn).
- Nghiệp vụ riêng karaoke test ở `tests/karaoke.test.ts`; lõi ở `tests/play.test.ts`, `tests/money.test.ts`,
  `packages/shared/src/timing.test.ts`.
- Đồng hồ **không** có bộ đếm trong bộ nhớ: thời gian luôn suy ra từ mốc lưu trong `play_segments` /
  `play_pauses`. Mốc do máy chủ ghi (`ctx.now()`); giao diện bù lệch giờ bằng `serverNow` (`apps/web/src/lib/clock.ts`).
- Mỗi đoạn chơi chụp bảng giá vào `plan_json` lúc bắt đầu; hóa đơn chụp `bill_json` lúc chốt — không đọc
  lại bảng giá hiện tại cho dữ liệu cũ.
- Thao tác tạo dữ liệu mang `clientKey` (web: `useStableKey`); máy chủ có chỉ mục duy nhất chống mở trùng phòng.
- Monorepo pnpm: `apps/server` (Fastify 5 + node:sqlite), `apps/web` (React 19 + Vite 7 + Tailwind 4),
  `packages/shared` (alias `@karaoke/shared`). Khuôn chung `D:/ai_code/content_holoai/docs/KHUON-DU-AN.md`.
- Tên kỹ thuật `KaraokeHoloAI`; tiền tố biến `KR_`; cổng 48040; localStorage `kr.`; cookie phiên `krsid`. Xem `docs/03-ke-hoach.md`.
- Node 26 portable trên máy dev: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"` (dạng `D:/` không
  chạy trong Git Bash). `npx` không chạy với node portable: dùng `pnpm exec vitest run <file>`.
- Kiểm tra trước khi commit: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
- Giao diện tiếng Việt qua `t()`; câu mới phải có bản tiếng Anh: `node scripts/i18n.mjs missing f.json` rồi `merge f.json`.
- Mọi route API ở `apps/server/src/http/routes.ts`; kiểm quyền bằng `requirePerm` theo `packages/shared/src/roles.ts`.
- Tiền lưu số nguyên đồng. Thời gian lưu mili-giây UTC; khung giờ bảng giá theo múi giờ quán.
- Migration chỉ thêm mới trong `db/migrations.ts`, không sửa migration đã phát hành.
- Máy chủ đọc `index.html` một lần lúc khởi động: build lại web thì phải khởi động lại máy chủ.
- Không font-weight 800 (dùng 700). Không nhúng khóa / mật khẩu mặc định vào mã. Giấy phép & miễn trừ
  bắt buộc (MIEN-TRU-TRACH-NHIEM / DIEU-KHOAN-BO-SUNG / SECURITY + ô đồng ý Thiết lập lần đầu).
