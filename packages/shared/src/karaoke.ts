// SPDX-License-Identifier: GPL-3.0-or-later
// Schema dữ liệu vào (Zod) và DTO trả về cho nghiệp vụ quán karaoke: khu vực, loại phòng, bảng giá giờ
// (kèm phụ thu khuya / lễ / quá người), phòng (sức chứa, đồ dùng), phiên hát (tính giờ), đặt phòng, gọi
// đồ uống / trái cây, quầy, cọc, thanh toán, hư hỏng, duyệt, chi phí, ca thu ngân, hội viên, báo cáo.
// Trong mã giữ tên "table" của khuôn HOLO Bida: table = PHÒNG, table_types = loại phòng.
// Tiền là số nguyên đồng; thời gian là mili-giây UTC.
import { z } from 'zod';
import type { PausePolicy, RoundingMode, SurchargeLine, TimeCharge } from './timing.ts';

const str = (max: number) => z.string().trim().max(max);
const money = z.coerce.number().int().min(0).max(1_000_000_000);
const qty = z.coerce.number().int().min(1).max(999);
const reason = str(200).min(3, 'Nhập lý do (tối thiểu 3 ký tự)');
export const PAY_METHODS = ['cash', 'transfer', 'card'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_METHOD_LABELS: Record<PayMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };

// ---------- trạm chế biến (quầy pha chế, bếp) — mặc định 'quay'
export const STATIONS = ['quay', 'bep'] as const;
export const STATION_LABELS: Record<string, string> = { quay: 'Quầy', bep: 'Bếp' };

// ---------- loại món: đồ uống, đồ ăn, trái cây, thuê thêm (micro, loa…), khác
export const ITEM_KINDS = ['drink', 'food', 'fruit', 'rental', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const ITEM_KIND_LABELS: Record<ItemKind, string> = { drink: 'Đồ uống', food: 'Đồ ăn', fruit: 'Trái cây', rental: 'Thuê thêm', other: 'Khác' };

// ---------- khu vực
export const AreaInput = z.object({ name: str(80).min(1, 'Nhập tên khu vực'), sort: z.coerce.number().int().default(0), active: z.boolean().default(true) });
export interface AreaDto {
  id: string;
  name: string;
  sort: number;
  active: boolean;
}

// ---------- bảng giá giờ
export const RateBandInput = z.object({
  label: str(40).min(1, 'Nhập tên khung giờ'),
  days: z.coerce.number().int().min(1).max(127).default(127),
  startMin: z.coerce.number().int().min(0).max(1440),
  endMin: z.coerce.number().int().min(0).max(1440),
  pricePerHour: money,
  peak: z.boolean().default(false),
});
export const RatePlanInput = z.object({
  name: str(80).min(1, 'Nhập tên bảng giá'),
  basePricePerHour: money,
  bands: z.array(RateBandInput).max(30).default([]),
  roundingMinutes: z.coerce.number().int().min(1).max(120).default(1),
  roundingMode: z.enum(['up', 'nearest', 'down']).default('up'),
  minMinutes: z.coerce.number().int().min(0).max(600).default(0),
  graceMinutes: z.coerce.number().int().min(0).max(60).default(0),
  pausePolicy: z.enum(['none', 'free', 'limited']).default('none'),
  maxPauseMinutes: z.coerce.number().int().min(0).max(600).default(0),
  amountRound: z.coerce.number().int().min(0).max(100_000).default(1000),
  latePercent: z.coerce.number().int().min(0).max(300).default(0),
  lateStartMin: z.coerce.number().int().min(0).max(1440).default(22 * 60),
  lateEndMin: z.coerce.number().int().min(0).max(1440).default(6 * 60),
  holidayPercent: z.coerce.number().int().min(0).max(300).default(0),
  extraGuestPerHour: money.default(0),
  active: z.boolean().default(true),
});
export interface RateBandDto {
  label: string;
  days: number;
  startMin: number;
  endMin: number;
  pricePerHour: number;
  peak: boolean;
}
export interface RatePlanDto {
  id: string;
  name: string;
  basePricePerHour: number;
  bands: RateBandDto[];
  roundingMinutes: number;
  roundingMode: RoundingMode;
  minMinutes: number;
  graceMinutes: number;
  pausePolicy: PausePolicy;
  maxPauseMinutes: number;
  amountRound: number;
  latePercent: number;
  lateStartMin: number;
  lateEndMin: number;
  holidayPercent: number;
  extraGuestPerHour: number;
  active: boolean;
}

// ---------- loại phòng (Thường, VIP, Party…) gắn bảng giá
export const TableTypeInput = z.object({ name: str(60).min(1, 'Nhập tên loại phòng'), ratePlanId: str(64).min(1, 'Chọn bảng giá'), sort: z.coerce.number().int().default(0), active: z.boolean().default(true) });
export interface TableTypeDto {
  id: string;
  name: string;
  ratePlanId: string;
  sort: number;
  active: boolean;
}

// ---------- phòng (sức chứa + đồ dùng trong phòng để kiểm kê khi dọn)
export const RoomItemInput = z.object({ name: str(60).min(1, 'Nhập tên đồ dùng'), qty: z.coerce.number().int().min(1).max(999).default(1) });
export const TableInput = z.object({
  areaId: str(64).min(1, 'Chọn khu vực'),
  typeId: str(64).min(1, 'Chọn loại phòng'),
  name: str(40).min(1, 'Nhập tên phòng'),
  capacity: z.coerce.number().int().min(0).max(200).default(0),
  items: z.array(RoomItemInput).max(40).default([]),
  sort: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
});
export interface RoomItemDto {
  name: string;
  qty: number;
}
export const TableLockInput = z.object({ locked: z.boolean() });
export interface TableDto {
  id: string;
  areaId: string;
  typeId: string;
  name: string;
  sort: number;
  active: boolean;
  locked: boolean;
  needsCleaning: boolean;
  capacity: number;
  items: RoomItemDto[];
}

// ---------- dọn phòng + kiểm kê đồ dùng (BR-P06, BR-P07)
export const CleanInput = z.object({
  checks: z
    .array(z.object({ name: str(60).min(1), expected: z.coerce.number().int().min(0).max(999), actual: z.coerce.number().int().min(0).max(999), damaged: z.coerce.number().int().min(0).max(999).default(0) }))
    .max(40)
    .default([]),
  note: str(300).default(''),
});
export interface RoomCheckDto {
  id: string;
  tableName: string;
  checks: { name: string; expected: number; actual: number; damaged: number }[];
  problems: number;
  note: string;
  userName: string;
  createdAt: number;
}

// ---------- hư hỏng (ghi trong phiên → tính vào hóa đơn; ghi lúc dọn → chỉ ghi nhận)
export const DamageInput = z.object({
  clientKey: str(64).min(1),
  itemName: str(80).min(1, 'Nhập đồ bị hỏng'),
  qty: z.coerce.number().int().min(1).max(999).default(1),
  charge: money.default(0),
  note: str(300).default(''),
});
export interface DamageDto {
  id: string;
  tableName: string;
  sessionId: string | null;
  sessionCode: string;
  itemName: string;
  qty: number;
  charge: number;
  note: string;
  source: 'session' | 'check';
  userName: string;
  createdAt: number;
}

// ---------- thực đơn
export const CategoryInput = z.object({ name: str(80).min(1, 'Nhập tên nhóm'), sort: z.coerce.number().int().default(0), active: z.boolean().default(true) });
export interface CategoryDto {
  id: string;
  name: string;
  sort: number;
  active: boolean;
}

export const MenuOptionInput = z.object({ groupName: str(40).default(''), name: str(60).min(1), priceDelta: z.coerce.number().int().min(-1_000_000).max(1_000_000).default(0), sort: z.coerce.number().int().default(0) });
export const MenuItemInput = z.object({
  categoryId: str(64).min(1, 'Chọn nhóm món'),
  name: str(120).min(1, 'Nhập tên món'),
  kind: z.enum(ITEM_KINDS).default('drink'),
  unit: str(20).default(''),
  price: money,
  station: str(20).default('quay'),
  noCook: z.boolean().default(false),
  available: z.boolean().default(true),
  prepMinutes: z.coerce.number().int().min(0).max(600).default(0),
  imageUrl: str(500).default(''),
  note: str(300).default(''),
  sort: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
  options: z.array(MenuOptionInput).max(50).default([]),
});
export const AvailabilityInput = z.object({ available: z.boolean() });
export interface MenuOptionDto {
  id: string;
  groupName: string;
  name: string;
  priceDelta: number;
  sort: number;
}
export interface MenuItemDto {
  id: string;
  categoryId: string;
  name: string;
  kind: ItemKind;
  unit: string;
  price: number;
  station: string;
  noCook: boolean;
  available: boolean;
  prepMinutes: number;
  imageUrl: string;
  note: string;
  sort: number;
  active: boolean;
  options: MenuOptionDto[];
}

// ---------- hội viên
export const MemberInput = z.object({
  name: str(100).min(1, 'Nhập tên hội viên'),
  phone: str(20).default(''),
  code: str(30).default(''),
  timeDiscountPct: z.coerce.number().int().min(0).max(100).default(0),
  itemDiscountPct: z.coerce.number().int().min(0).max(100).default(0),
  note: str(200).default(''),
  active: z.boolean().default(true),
});
export interface MemberDto {
  id: string;
  name: string;
  phone: string;
  code: string;
  timeDiscountPct: number;
  itemDiscountPct: number;
  note: string;
  active: boolean;
  visits: number;
  createdAt: number;
}

// ---------- sơ đồ phòng
export type TableStatus = 'free' | 'playing' | 'paused' | 'stopped' | 'cleaning' | 'locked';
export interface MapTableDto {
  id: string;
  name: string;
  typeName: string;
  capacity: number;
  /** Giờ hẹn kết thúc của phiên (đặt phòng / thêm giờ), null = hát tự do. */
  plannedEndAt: number | null;
  /** Lượt đặt phòng kế tiếp (chưa nhận) trong 24 giờ tới. */
  nextBooking: { id: string; code: string; customerName: string; startAt: number; endAt: number; guests: number } | null;
  status: TableStatus;
  sessionId: string | null;
  code: string;
  guests: number;
  memberName: string;
  /** Giờ mở phiên (đoạn đầu tiên). */
  openedAt: number | null;
  /** Mốc bắt đầu đoạn đang chạy (null nếu tạm dừng / đã dừng). */
  runningSince: number | null;
  /** Thời gian hát đã tính tới serverNow (ms, không tính lúc tạm dừng). */
  playMs: number;
  timeAmount: number;
  itemsTotal: number;
  deposit: number;
  pending: number;
  /** Giá giờ hiện hành của phòng (khung giá lúc này). */
  priceNow: number;
  bandNow: string;
  peakNow: boolean;
}
export interface MapAreaDto {
  id: string;
  name: string;
  tables: MapTableDto[];
}
export interface TableMapDto {
  serverNow: number;
  areas: MapAreaDto[];
}

// ---------- phiên hát + gọi đồ
export const OpenSessionInput = z.object({
  tableId: str(64).min(1),
  clientKey: str(64).min(1),
  guests: z.coerce.number().int().min(0).max(200).default(0),
  memberId: str(64).optional(),
  /** Số phút khách định hát (0 = tự do). Dùng kiểm tra trùng lịch đặt phòng (BR-B03). */
  plannedMinutes: z.coerce.number().int().min(0).max(24 * 60).default(0),
  note: str(200).default(''),
});
export const ExtendInput = z.object({ minutes: z.coerce.number().int().min(5).max(12 * 60) });
export const GuestsInput = z.object({ guests: z.coerce.number().int().min(0).max(200) });
export const PauseInput = z.object({ reason: str(200).default('') });
export const AdjustTimeInput = z.object({
  segmentId: str(64).min(1),
  field: z.enum(['start', 'end']),
  at: z.coerce.number().int().min(0),
  reason,
});
export const MoveSessionInput = z.object({ tableId: str(64).min(1) });
export const SessionMemberInput = z.object({ memberId: str(64).nullable() });
export const SelectedOptionInput = z.object({ name: str(60).min(1), priceDelta: z.coerce.number().int().min(-1_000_000).max(1_000_000).default(0) });
export const AddItemsInput = z.object({
  sessionId: str(64).min(1),
  clientKey: str(64).min(1),
  items: z
    .array(
      z.object({
        itemId: str(64).min(1),
        qty,
        note: str(200).default(''),
        options: z.array(SelectedOptionInput).max(20).default([]),
      }),
    )
    .min(1, 'Chưa chọn món'),
});
export const EditItemInput = z.object({ qty: z.coerce.number().int().min(0).max(999).optional(), note: str(200).optional() });
export const VoidItemInput = z.object({ qty, reason: str(200).default('') });

export type TimerState = 'running' | 'paused' | 'stopped';
export type OrderItemStatus = 'void' | 'served' | 'ready' | 'cooking' | 'queued';
export interface SelectedOptionDto {
  name: string;
  priceDelta: number;
}
export interface OrderItemDto {
  id: string;
  roundNo: number;
  itemId: string;
  name: string;
  kind: ItemKind;
  unitPrice: number;
  options: SelectedOptionDto[];
  optionsPrice: number;
  qty: number;
  note: string;
  station: string;
  noCook: boolean;
  doneQty: number;
  servedQty: number;
  voidQty: number;
  status: OrderItemStatus;
  lineTotal: number;
  createdAt: number;
}
export interface SegmentDto {
  id: string;
  tableId: string;
  tableName: string;
  planName: string;
  startedAt: number;
  endedAt: number | null;
  endReason: string;
}
export interface PauseDto {
  id: string;
  startedAt: number;
  endedAt: number | null;
  reason: string;
}
export interface TimeAdjustmentDto {
  id: string;
  segmentId: string;
  field: 'start' | 'end';
  oldValue: number | null;
  newValue: number;
  reason: string;
  userName: string;
  createdAt: number;
}
export interface DepositDto {
  id: string;
  method: PayMethod;
  amount: number;
  note: string;
  createdAt: number;
}
export interface SessionDto {
  sessionId: string;
  code: string;
  status: 'open' | 'paying' | 'closed';
  timerState: TimerState;
  guests: number;
  note: string;
  table: { id: string; name: string; typeName: string; capacity: number };
  plannedEndAt: number | null;
  bookingCode: string;
  surcharges: SurchargeLine[];
  surchargeTotal: number;
  damages: DamageDto[];
  damageTotal: number;
  approvals: ApprovalDto[];
  member: { id: string; name: string; timeDiscountPct: number; itemDiscountPct: number } | null;
  openedAt: number;
  pausePolicy: PausePolicy;
  pauseLeftMs: number | null;
  segments: SegmentDto[];
  pauses: PauseDto[];
  adjustments: TimeAdjustmentDto[];
  time: TimeCharge;
  rounds: number;
  items: OrderItemDto[];
  itemsTotal: number;
  deposits: DepositDto[];
  depositTotal: number;
  serverNow: number;
}

// ---------- quầy (màn chế biến)
export interface KdsTableRef {
  sessionId: string;
  orderItemId: string;
  tableName: string;
  pending: number;
  note: string;
}
export interface KdsDishDto {
  key: string;
  name: string;
  station: string;
  options: SelectedOptionDto[];
  totalPending: number;
  tables: KdsTableRef[];
}
export interface KdsItemDto {
  orderItemId: string;
  name: string;
  station: string;
  options: SelectedOptionDto[];
  note: string;
  qty: number;
  doneQty: number;
  pending: number;
  waitingMs: number;
}
export interface KdsTableGroupDto {
  sessionId: string;
  tableName: string;
  openedAt: number;
  items: KdsItemDto[];
}
export interface KdsDto {
  totalPending: number;
  dishes: KdsDishDto[];
  tables: KdsTableGroupDto[];
}
export const MarkDoneInput = z.object({ orderItemId: str(64).min(1), qty });
export const ServeInput = z.object({ orderItemId: str(64).min(1), qty });
export interface ReadyItemDto {
  orderItemId: string;
  sessionId: string;
  tableName: string;
  name: string;
  station: string;
  options: SelectedOptionDto[];
  note: string;
  readyQty: number;
}

// ---------- cọc
export const DepositInput = z.object({
  sessionId: str(64).min(1),
  clientKey: str(64).min(1),
  method: z.enum(PAY_METHODS),
  amount: money.refine((v) => v > 0, 'Nhập số tiền cọc'),
  note: str(200).default(''),
});

// ---------- thanh toán
export const PayInput = z.object({
  sessionId: str(64).min(1),
  clientKey: str(64).min(1),
  discount: money.default(0),
  discountReason: str(200).default(''),
  note: str(200).default(''),
  payments: z.array(z.object({ method: z.enum(PAY_METHODS), amount: money, payer: str(60).default('') })).default([]),
});
export interface BillTimeLineDto {
  tableName: string;
  label: string;
  peak: boolean;
  pricePerHour: number;
  billedMs: number;
  amount: number;
  from: number;
  to: number;
}
export interface BillLineDto {
  name: string;
  kind: ItemKind;
  options: SelectedOptionDto[];
  qty: number;
  unitPrice: number;
  amount: number;
}
export interface BillDto {
  sessionId: string;
  code: string;
  tableName: string;
  capacity: number;
  guests: number;
  memberName: string;
  timerState: TimerState;
  openedAt: number;
  closedAt: number;
  playMs: number;
  billedMs: number;
  timeRule: TimeCharge['rule'];
  timeLines: BillTimeLineDto[];
  timeRounding: number;
  timeAmount: number;
  surcharges: SurchargeLine[];
  surchargeAmount: number;
  lines: BillLineDto[];
  itemsAmount: number;
  damageLines: { itemName: string; qty: number; charge: number; note: string }[];
  damageAmount: number;
  memberDiscount: number;
  /** Tiền trước giảm giá tay = giờ + phụ thu + đồ + bồi thường − ưu đãi hội viên */
  subtotal: number;
  depositTotal: number;
  pendingCount: number;
  serverNow: number;
}
export interface InvoicePaymentDto {
  kind: 'deposit' | 'payment' | 'refund' | 'adjust';
  method: PayMethod;
  amount: number;
  payer: string;
  createdAt: number;
}
export interface InvoiceDto {
  id: string;
  code: string;
  kind: 'sale' | 'adjust';
  refInvoiceId: string | null;
  refCode: string;
  sessionId: string | null;
  status: 'paid' | 'void';
  bill: BillDto | null;
  timeAmount: number;
  itemsAmount: number;
  memberDiscount: number;
  discount: number;
  discountReason: string;
  depositApplied: number;
  total: number;
  paid: number;
  change: number;
  payments: InvoicePaymentDto[];
  adjustments: { id: string; code: string; total: number; note: string; createdAt: number }[];
  note: string;
  cashierName: string;
  createdAt: number;
}
export const InvoiceAdjustInput = z.object({
  clientKey: str(64).min(1),
  amount: z.coerce.number().int().min(-1_000_000_000).max(1_000_000_000).refine((v) => v !== 0, 'Số tiền điều chỉnh khác 0'),
  method: z.enum(PAY_METHODS),
  reason,
});
export const InvoiceQuery = z.object({
  q: str(60).default(''),
  from: str(10).default(''),
  to: str(10).default(''),
  kind: z.enum(['', 'sale', 'adjust']).default(''),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export interface InvoiceRowDto {
  id: string;
  code: string;
  kind: 'sale' | 'adjust';
  refCode: string;
  tableName: string;
  memberName: string;
  playMs: number;
  timeAmount: number;
  itemsAmount: number;
  discount: number;
  total: number;
  cashierName: string;
  createdAt: number;
}

// ---------- ca thu ngân
export const OpenShiftInput = z.object({ openingCash: money.default(0), note: str(200).default('') });
export const CloseShiftInput = z.object({ countedCash: money, note: str(200).default('') });
export interface ShiftDto {
  id: string;
  userId: string;
  userName: string;
  status: 'open' | 'closed';
  openedAt: number;
  closedAt: number | null;
  openingCash: number;
  /** Thu theo hình thức (đã trừ tiền thối / hoàn). */
  byMethod: Record<PayMethod, number>;
  deposits: number;
  invoices: number;
  expectedCash: number;
  countedCash: number | null;
  diff: number | null;
  note: string;
  /** Phiên còn đang mở lúc đóng ca (cảnh báo). */
  openSessions: number;
  /** Chi phí chi bằng tiền mặt trong ca (đã trừ trong tiền mặt phải có). */
  expenses: number;
}

// ---------- báo cáo
export const ReportQuery = z.object({ from: str(10).min(10), to: str(10).min(10) });
export interface ReportDto {
  from: string;
  to: string;
  revenue: { time: number; surcharge: number; items: number; rental: number; damage: number; memberDiscount: number; discount: number; adjust: number; total: number; invoices: number };
  byDay: { day: string; time: number; items: number; total: number; expenses: number }[];
  expenses: { total: number; byCategory: { category: string; amount: number }[]; profit: number };
  damages: DamageDto[];
  utilization: { tableId: string; tableName: string; typeName: string; playMs: number; sessions: number; availableMs: number; pct: number }[];
  playByHour: { hour: number; playMs: number }[];
  playByType: { typeName: string; playMs: number; amount: number }[];
  topItems: { name: string; kind: ItemKind; qty: number; amount: number }[];
  shifts: ShiftDto[];
}
export interface DashboardDto {
  serverNow: number;
  revenueToday: number;
  timeRevenueToday: number;
  itemRevenueToday: number;
  sessionsToday: number;
  playMsToday: number;
  tablesPlaying: number;
  tablesTotal: number;
  pendingBar: number;
  byHour: { hour: number; revenue: number }[];
  topItems: { name: string; qty: number; amount: number }[];
}

// ---------- nhật ký thao tác
export const AuditQuery = z.object({ q: str(60).default(''), action: str(40).default(''), from: str(10).default(''), to: str(10).default(''), limit: z.coerce.number().int().min(1).max(500).default(200) });
export interface AuditRowDto {
  id: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  meta: unknown;
  createdAt: number;
}

// ---------- đặt phòng trước (BR-B01..B05)
export const BOOKING_STATUSES = ['booked', 'checked_in', 'cancelled', 'no_show'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const BookingInput = z.object({
  clientKey: str(64).min(1),
  tableId: str(64).min(1, 'Chọn phòng'),
  customerName: str(100).min(1, 'Nhập tên khách'),
  phone: str(20).default(''),
  guests: z.coerce.number().int().min(0).max(200).default(0),
  startAt: z.coerce.number().int().min(0),
  endAt: z.coerce.number().int().min(0),
  note: str(300).default(''),
});
export const BookingUpdateInput = BookingInput.omit({ clientKey: true });
export const BookingCancelInput = z.object({ reason, noShow: z.boolean().default(false) });
export const BookingQuery = z.object({ from: str(10).default(''), to: str(10).default(''), status: z.enum(['', ...BOOKING_STATUSES]).default(''), q: str(60).default('') });
export interface BookingDto {
  id: string;
  code: string;
  tableId: string;
  tableName: string;
  customerName: string;
  phone: string;
  guests: number;
  startAt: number;
  endAt: number;
  status: BookingStatus;
  note: string;
  cancelReason: string;
  sessionId: string | null;
  createdBy: string;
  createdAt: number;
}

// ---------- yêu cầu duyệt (chỉnh giờ, hủy món) — BR-A01..A03
export const APPROVAL_KINDS = ['time.adjust', 'order.void'] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];
export const ApprovalRequestInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('time.adjust'), clientKey: str(64).min(1), sessionId: str(64).min(1), segmentId: str(64).min(1), field: z.enum(['start', 'end']), at: z.coerce.number().int().min(0), reason }),
  z.object({ kind: z.literal('order.void'), clientKey: str(64).min(1), orderItemId: str(64).min(1), qty, reason }),
]);
export const ApprovalDecideInput = z.object({ approve: z.boolean(), note: str(200).default('') });
export interface ApprovalDto {
  id: string;
  kind: ApprovalKind;
  sessionId: string;
  sessionCode: string;
  tableName: string;
  /** Mô tả ngắn: tên món + số lượng, hoặc trường giờ + giá trị cũ → mới. */
  summary: { itemName?: string; qty?: number; field?: 'start' | 'end'; oldValue?: number | null; newValue?: number };
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  requestedAt: number;
  decidedBy: string;
  decidedAt: number | null;
  decideNote: string;
}

// ---------- chi phí (BR-E01, E02)
export const EXPENSE_CATEGORIES = ['Nhập hàng', 'Điện nước', 'Lương', 'Sửa chữa', 'Bản quyền nhạc', 'Khác'] as const;
export const ExpenseInput = z.object({
  clientKey: str(64).min(1),
  day: str(10).regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ'),
  category: str(40).min(1, 'Chọn khoản chi'),
  amount: money.refine((v) => v > 0, 'Nhập số tiền'),
  method: z.enum(PAY_METHODS),
  note: str(300).default(''),
});
export const ExpenseVoidInput = z.object({ reason });
export const ExpenseQuery = z.object({ from: str(10).default(''), to: str(10).default(''), q: str(60).default('') });
export interface ExpenseDto {
  id: string;
  day: string;
  category: string;
  amount: number;
  method: PayMethod;
  note: string;
  shiftId: string | null;
  userName: string;
  voided: boolean;
  voidReason: string;
  createdAt: number;
}
