// SPDX-License-Identifier: GPL-3.0-or-later
// ĐẶT PHÒNG TRƯỚC (karaoke, docs/02-dac-ta.md mục 4, BR-B01..B05): tạo / sửa / hủy / đánh dấu không tới,
// nhận khách (mở phiên trên phòng đã đặt), kiểm tra trùng lịch giữa các lượt đặt và với phiên đang hát
// có giờ hẹn kết thúc, giữ phòng cho khách đặt trước giờ hẹn.
import type { z } from 'zod';
import type { BookingCancelInput, BookingDto, BookingInput, BookingQuery, BookingUpdateInput, SessionDto } from '@karaoke/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';
import { genCode, nextDailySeq, openSessionIdForTable } from './common.ts';
import { dayRange } from './reports.ts';
import { getSession, openSession } from './play.ts';

const MIN = 60_000;

function bookingDto(r: Row): BookingDto {
  return {
    id: r.id,
    code: r.code,
    tableId: r.table_id,
    tableName: r.table_name ?? '',
    customerName: r.customer_name,
    phone: r.phone,
    guests: r.guests,
    startAt: r.start_at,
    endAt: r.end_at,
    status: r.status,
    note: r.note,
    cancelReason: r.cancel_reason,
    sessionId: r.session_id,
    createdBy: r.full_name ?? '',
    createdAt: r.created_at,
  };
}

const SQL = 'SELECT b.*, t.name AS table_name, u.full_name FROM bookings b JOIN dining_tables t ON t.id = b.table_id LEFT JOIN users u ON u.id = b.created_by';

/** Lượt đặt còn hiệu lực = 'booked' và chưa quá hạn giữ phòng (giờ hẹn + bookingGraceMinutes). */
function liveBookingsSql(): string {
  return "status = 'booked' AND start_at + ? > ?";
}

/**
 * BR-B02 Trùng lịch: khoảng [from, to) trên phòng không được chồng lên lượt đặt còn hiệu lực nào khác.
 * Hai khoảng chồng nhau khi a.from < b.to và b.from < a.to (kề nhau thì không trùng).
 */
export function assertNoBookingConflict(ctx: AppContext, tableId: string, from: number, to: number, excludeBookingId?: string): void {
  const grace = getShop(ctx).bookingGraceMinutes * MIN;
  const hit = ctx.db.get<Row>(
    `SELECT code, customer_name, start_at FROM bookings WHERE table_id = ? AND ${liveBookingsSql()} AND start_at < ? AND end_at > ? AND id <> ? ORDER BY start_at LIMIT 1`,
    tableId,
    grace,
    ctx.now(),
    to,
    from,
    excludeBookingId ?? '',
  );
  if (hit) throw conflict('SCHEDULE_CONFLICT', `Trùng lịch đặt phòng ${hit.code} (${hit.customer_name})`);
}

/**
 * BR-B03 Giữ phòng: trong khoảng [giờ hẹn − bookingHoldMinutes, giờ hẹn + bookingGraceMinutes) phòng được giữ
 * cho khách đặt — khách vãng lai không mở / chuyển vào được (ROOM_RESERVED).
 */
export function assertNotReserved(ctx: AppContext, tableId: string, now: number): void {
  const shop = getShop(ctx);
  const hit = ctx.db.get<Row>(
    "SELECT code, customer_name FROM bookings WHERE table_id = ? AND status = 'booked' AND start_at - ? <= ? AND start_at + ? > ? LIMIT 1",
    tableId,
    shop.bookingHoldMinutes * MIN,
    now,
    shop.bookingGraceMinutes * MIN,
    now,
  );
  if (hit) throw conflict('ROOM_RESERVED', `Phòng đang giữ cho khách đặt ${hit.code} (${hit.customer_name})`);
}

/** Phòng đang có khách hát: lượt đặt không được bắt đầu trước giờ hẹn kết thúc (hoặc trong thời gian giữ phòng nếu hát tự do). */
function assertRoomFreeAt(ctx: AppContext, tableId: string, startAt: number): void {
  const sid = openSessionIdForTable(ctx, tableId);
  if (!sid) return;
  const s = ctx.db.get<Row>('SELECT planned_end_at FROM dining_sessions WHERE id = ?', sid)!;
  const now = ctx.now();
  const busyUntil = s.planned_end_at != null ? Math.max(s.planned_end_at, now) : now + getShop(ctx).bookingHoldMinutes * MIN;
  if (startAt < busyUntil) throw conflict('SCHEDULE_CONFLICT', 'Phòng đang có khách hát tới sau giờ đặt');
}

function validate(ctx: AppContext, i: z.infer<typeof BookingUpdateInput>, excludeId?: string): Row {
  const t = ctx.db.get<Row>('SELECT * FROM dining_tables WHERE id = ? AND active = 1', i.tableId);
  if (!t) throw notFound('Phòng');
  if (i.endAt <= i.startAt) throw badRequest('Giờ kết thúc phải sau giờ bắt đầu');
  if (i.endAt - i.startAt > 24 * 60 * MIN) throw badRequest('Một lượt đặt tối đa 24 giờ');
  if (i.startAt < ctx.now() - 5 * MIN) throw badRequest('Giờ đặt đã qua');
  if (t.capacity > 0 && i.guests > t.capacity * 2) throw badRequest('Số khách vượt quá xa sức chứa của phòng');
  assertNoBookingConflict(ctx, t.id, i.startAt, i.endAt, excludeId);
  assertRoomFreeAt(ctx, t.id, i.startAt);
  return t;
}

/** BR-B01 Tạo lượt đặt. clientKey chống tạo trùng khi gửi lại. */
export function createBooking(ctx: AppContext, actor: Actor, i: z.infer<typeof BookingInput>): BookingDto {
  requirePerm(actor, 'booking.manage');
  let id = '';
  ctx.db.tx(() => {
    const dup = ctx.db.get<Row>('SELECT id FROM bookings WHERE client_key = ?', i.clientKey);
    if (dup) {
      id = dup.id;
      return;
    }
    validate(ctx, i);
    const now = ctx.now();
    const day = shopDay(ctx);
    id = uuidv7();
    const code = genCode('DP', day, nextDailySeq(ctx, 'booking', day));
    ctx.db.run(
      `INSERT INTO bookings(id, code, client_key, table_id, customer_name, phone, guests, start_at, end_at, status, note, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      code,
      i.clientKey,
      i.tableId,
      i.customerName,
      i.phone,
      i.guests,
      i.startAt,
      i.endAt,
      'booked',
      i.note,
      actor.userId,
      now,
      now,
    );
    ctx.audit(actor, 'booking.create', 'booking', id, { code, tableId: i.tableId, startAt: i.startAt, endAt: i.endAt, customer: i.customerName });
  });
  ctx.notify('tables', 'bookings');
  return getBooking(ctx, id);
}

export function getBooking(ctx: AppContext, id: string): BookingDto {
  const r = ctx.db.get<Row>(`${SQL} WHERE b.id = ?`, id);
  if (!r) throw notFound('Lượt đặt');
  return bookingDto(r);
}

export function updateBooking(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof BookingUpdateInput>): BookingDto {
  requirePerm(actor, 'booking.manage');
  ctx.db.tx(() => {
    const b = ctx.db.get<Row>('SELECT * FROM bookings WHERE id = ?', id);
    if (!b) throw notFound('Lượt đặt');
    if (b.status !== 'booked') throw conflict('BOOKING_CLOSED', 'Lượt đặt đã nhận / đã hủy, không sửa được');
    validate(ctx, i, id);
    ctx.db.run(
      'UPDATE bookings SET table_id=?, customer_name=?, phone=?, guests=?, start_at=?, end_at=?, note=?, updated_at=? WHERE id=?',
      i.tableId,
      i.customerName,
      i.phone,
      i.guests,
      i.startAt,
      i.endAt,
      i.note,
      ctx.now(),
      id,
    );
    ctx.audit(actor, 'booking.update', 'booking', id, { before: bookingDto(b), after: i });
  });
  ctx.notify('tables', 'bookings');
  return getBooking(ctx, id);
}

/** Hủy lượt đặt (lý do bắt buộc) hoặc đánh dấu khách không tới — giữ lại bản ghi, không xóa. */
export function cancelBooking(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof BookingCancelInput>): BookingDto {
  requirePerm(actor, 'booking.manage');
  ctx.db.tx(() => {
    const b = ctx.db.get<Row>('SELECT * FROM bookings WHERE id = ?', id);
    if (!b) throw notFound('Lượt đặt');
    if (b.status !== 'booked') throw conflict('BOOKING_CLOSED', 'Lượt đặt đã nhận / đã hủy');
    const status = i.noShow ? 'no_show' : 'cancelled';
    ctx.db.run('UPDATE bookings SET status = ?, cancel_reason = ?, updated_at = ? WHERE id = ?', status, i.reason, ctx.now(), id);
    ctx.audit(actor, i.noShow ? 'booking.noshow' : 'booking.cancel', 'booking', id, { code: b.code, reason: i.reason });
  });
  ctx.notify('tables', 'bookings');
  return getBooking(ctx, id);
}

/**
 * BR-B04 Nhận khách đặt: mở phiên trên phòng đã đặt (phòng phải trống, đã dọn), giờ hẹn kết thúc = giờ kết
 * thúc của lượt đặt. Nhận sớm được; quá hạn giữ phòng thì vẫn nhận được nếu phòng còn trống. Gửi lại cùng
 * clientKey trả lại phiên đã mở.
 */
export function checkIn(ctx: AppContext, actor: Actor, id: string, clientKey: string): SessionDto {
  requirePerm(actor, 'booking.manage');
  const b = ctx.db.get<Row>('SELECT * FROM bookings WHERE id = ?', id);
  if (!b) throw notFound('Lượt đặt');
  if (b.status === 'checked_in' && b.session_id) return getSession(ctx, b.session_id); // gửi lại

  if (b.status !== 'booked') throw conflict('BOOKING_CLOSED', 'Lượt đặt đã hủy');
  const now = ctx.now();
  const planned = Math.max(b.end_at, now + 15 * MIN);
  return openSession(ctx, actor, { tableId: b.table_id, clientKey, guests: b.guests, plannedMinutes: 0, note: b.note ? `${b.code}: ${b.note}` : b.code }, id, planned);
}

/** Danh sách lượt đặt: lọc theo ngày giờ hẹn, trạng thái, tìm theo mã / tên / SĐT / phòng. */
export function listBookings(ctx: AppContext, actor: Actor, q: z.infer<typeof BookingQuery>): BookingDto[] {
  requirePerm(actor, 'table.view');
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.from || q.to) {
    const [start, end] = dayRange(ctx, q.from || q.to, q.to || q.from);
    where.push('b.start_at >= ? AND b.start_at < ?');
    params.push(start, end);
  }
  if (q.status) {
    where.push('b.status = ?');
    params.push(q.status);
  }
  if (q.q) {
    const like = `%${q.q.replace(/[%_]/g, '')}%`;
    where.push('(b.code LIKE ? OR b.customer_name LIKE ? OR b.phone LIKE ? OR t.name LIKE ?)');
    params.push(like, like, like, like);
  }
  return ctx.db.all<Row>(`${SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY b.start_at LIMIT 500`, ...params).map(bookingDto);
}
