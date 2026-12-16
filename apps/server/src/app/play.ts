// SPDX-License-Identifier: GPL-3.0-or-later
// LÕI PHIÊN TÍNH GIỜ (phía máy chủ, giữ từ khuôn HOLO Bida; "bàn" = PHÒNG): mở phòng, tạm dừng / tiếp
// tục, dừng giờ, hát tiếp, chuyển phòng, chỉnh giờ, gắn hội viên, xem phiên. Phần riêng karaoke: số khách,
// giờ hẹn kết thúc + thêm giờ (kiểm tra trùng lịch đặt phòng), phụ thu (computeSurcharges). Tính tiền giờ dùng hàm thuần computeTimeCharge (@karaoke/shared).
// Đồng hồ suy ra hoàn toàn từ các mốc đã lưu (play_segments / play_pauses) → khôi phục được sau khi
// máy chủ khởi động lại hoặc máy trạm mất mạng (BR-T08/BR-T09). Quy tắc: docs/02-dac-ta.md mục 3.
import type { z } from 'zod';
import {
  computeSurcharges,
  computeTimeCharge,
  MINUTE,
  type SurchargeLine,
  type AdjustTimeInput,
  type OpenSessionInput,
  type PlayInterval,
  type RatePlan,
  type SessionDto,
  type TimeCharge,
} from '@karaoke/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';
import { genCode, nextDailySeq, openSessionIdForTable, orderItemDto, sessionSubtotal } from './common.ts';
import { planOfTable } from './venue.ts';
import { assertNoBookingConflict, assertNotReserved } from './bookings.ts';
import { damagesOf } from './damages.ts';
import { approvalsOfSession } from './approvals.ts';

export const shopTz = (ctx: AppContext): string | undefined => getShop(ctx).timezone || undefined;

function parsePlan(json: string): RatePlan {
  return JSON.parse(json) as RatePlan;
}

function requireOpen(ctx: AppContext, sessionId: string): Row {
  const s = ctx.db.get<Row>('SELECT * FROM dining_sessions WHERE id = ?', sessionId);
  if (!s) throw notFound('Phiên hát');
  if (s.status === 'closed') throw conflict('SESSION_CLOSED', 'Phiên đã thanh toán, không sửa được');
  return s;
}

function currentTable(ctx: AppContext, sessionId: string): Row {
  const t = ctx.db.get<Row>('SELECT t.* FROM session_tables st JOIN dining_tables t ON t.id = st.table_id WHERE st.session_id = ? LIMIT 1', sessionId);
  if (!t) throw notFound('Phòng');
  return t;
}

/** Đổi lỗi ràng buộc duy nhất (hai máy mở cùng một bàn cùng lúc) thành lỗi nghiệp vụ dễ hiểu. */
function guardUnique<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed: play_segments/.test(e.message)) throw conflict('TABLE_BUSY', 'Phòng đang có khách');
    throw e;
  }
}

// ---------- tính các đoạn chơi của phiên tại thời điểm `now`

export interface SessionTimeline {
  intervals: PlayInterval[];
  segments: Row[];
  pauses: Row[];
  /** Thời gian tạm dừng miễn phí còn lại (ms); null = không giới hạn / không áp dụng. */
  pauseLeftMs: number | null;
  lastPlan: RatePlan | null;
}

/**
 * Các đoạn tính tiền của phiên (BR-T06): đoạn đã lưu + (nếu đang tạm dừng mà vượt hạn mức tạm dừng)
 * một đoạn ảo từ lúc hết hạn mức tới `now`, trên bàn và bảng giá của đoạn trước đó.
 */
export function timeline(ctx: AppContext, sessionId: string, now: number): SessionTimeline {
  const segments = ctx.db.all<Row>('SELECT * FROM play_segments WHERE session_id = ? ORDER BY started_at, created_at', sessionId);
  const pauses = ctx.db.all<Row>('SELECT * FROM play_pauses WHERE session_id = ? ORDER BY started_at', sessionId);
  const intervals: PlayInterval[] = segments.map((g) => ({ from: g.started_at, to: g.ended_at ?? now, tableId: g.table_id, tableName: g.table_name, plan: parsePlan(g.plan_json) }));
  const last = segments[segments.length - 1];
  const lastPlan = last ? parsePlan(last.plan_json) : null;
  let pauseLeftMs: number | null = null;
  if (lastPlan && lastPlan.pausePolicy === 'limited') {
    let left = lastPlan.maxPauseMinutes * MINUTE;
    for (const p of pauses) {
      const end = p.ended_at ?? now;
      const free = Math.min(Math.max(0, end - p.started_at), left);
      left -= free;
      if (p.ended_at == null && end - p.started_at > free && last) {
        // Đang tạm dừng quá hạn mức: phần vượt tính như đang chơi
        intervals.push({ from: p.started_at + free, to: now, tableId: last.table_id, tableName: last.table_name, plan: lastPlan });
      }
    }
    pauseLeftMs = Math.max(0, left);
  }
  return { intervals, segments, pauses, pauseLeftMs, lastPlan };
}

export function timeChargeOf(ctx: AppContext, sessionId: string, now = ctx.now()): TimeCharge {
  return computeTimeCharge(timeline(ctx, sessionId, now).intervals, shopTz(ctx));
}

/** Sức chứa phòng hiện tại của phiên (0 = không giới hạn). */
function capacityOf(ctx: AppContext, sessionId: string): number {
  return (ctx.db.get<Row>('SELECT t.capacity FROM session_tables st JOIN dining_tables t ON t.id = st.table_id WHERE st.session_id = ? LIMIT 1', sessionId)?.capacity as number) ?? 0;
}

/**
 * Tiền giờ + phụ thu của phiên tại `now` (BR-T03..T07, BR-S01..S04). Phụ thu quá người theo sức chứa phòng
 * HIỆN TẠI và số khách của phiên; % khuya / lễ và đồng / người / giờ theo bảng giá đã chốt của từng đoạn
 * (quá người: theo đoạn cuối).
 */
export function chargesOf(ctx: AppContext, sessionId: string, now: number): { time: TimeCharge; surcharges: SurchargeLine[]; surchargeTotal: number; tl: SessionTimeline } {
  const s = ctx.db.get<Row>('SELECT guests FROM dining_sessions WHERE id = ?', sessionId);
  const tl = timeline(ctx, sessionId, now);
  const time = computeTimeCharge(tl.intervals, shopTz(ctx));
  const sc = computeSurcharges(time, {
    holidays: getShop(ctx).holidays,
    guests: s?.guests ?? 0,
    capacity: capacityOf(ctx, sessionId),
    extraGuestPerHour: tl.lastPlan?.extraGuestPerHour ?? 0,
    amountRound: tl.lastPlan?.amountRound ?? 1,
  });
  return { time, surcharges: sc.lines, surchargeTotal: sc.total, tl };
}

/** Toàn bộ phiên: bàn, đoạn chơi, tạm dừng, chỉnh giờ, tiền giờ tạm tính, đồ đã gọi, cọc. */
export function getSession(ctx: AppContext, sessionId: string): SessionDto {
  const s = ctx.db.get<Row>('SELECT * FROM dining_sessions WHERE id = ?', sessionId);
  if (!s) throw notFound('Phiên hát');
  const now = s.status === 'closed' ? (s.closed_at ?? ctx.now()) : ctx.now();
  const ch = chargesOf(ctx, sessionId, now);
  const tl = ch.tl;
  const damages = damagesOf(ctx, sessionId);
  const booking = s.booking_id ? ctx.db.get<Row>('SELECT code FROM bookings WHERE id = ?', s.booking_id) : null;
  const table = ctx.db.get<Row>(
    `SELECT t.id, t.name, t.capacity, COALESCE(tt.name,'') AS type_name FROM session_tables st JOIN dining_tables t ON t.id = st.table_id
     LEFT JOIN table_types tt ON tt.id = t.type_id WHERE st.session_id = ? LIMIT 1`,
    sessionId,
  );
  const lastSeg = tl.segments[tl.segments.length - 1];
  const member = s.member_id ? ctx.db.get<Row>('SELECT * FROM members WHERE id = ?', s.member_id) : null;
  const items = ctx.db.all<Row>('SELECT oi.*, r.round_no FROM order_items oi JOIN order_rounds r ON r.id = oi.round_id WHERE oi.session_id = ? ORDER BY r.round_no, oi.created_at', sessionId);
  const rounds = ctx.db.get<Row>('SELECT COALESCE(MAX(round_no), 0) AS n FROM order_rounds WHERE session_id = ?', sessionId)!.n as number;
  const deposits = ctx.db.all<Row>("SELECT * FROM payments WHERE session_id = ? AND kind = 'deposit' ORDER BY created_at", sessionId);
  const adjustments = ctx.db.all<Row>('SELECT a.*, u.full_name FROM time_adjustments a LEFT JOIN users u ON u.id = a.user_id WHERE a.session_id = ? ORDER BY a.created_at', sessionId);
  return {
    sessionId: s.id,
    code: s.code,
    status: s.status,
    timerState: s.timer_state,
    guests: s.guests,
    note: s.note,
    table: { id: table?.id ?? '', name: table?.name ?? lastSeg?.table_name ?? '', typeName: table?.type_name ?? lastSeg?.type_name ?? '', capacity: table?.capacity ?? 0 },
    plannedEndAt: s.planned_end_at ?? null,
    bookingCode: booking?.code ?? '',
    surcharges: ch.surcharges,
    surchargeTotal: ch.surchargeTotal,
    damages,
    damageTotal: damages.reduce((n, d) => n + d.charge, 0),
    approvals: approvalsOfSession(ctx, sessionId),
    member: member ? { id: member.id, name: member.name, timeDiscountPct: member.time_discount_pct, itemDiscountPct: member.item_discount_pct } : null,
    openedAt: s.opened_at,
    pausePolicy: tl.lastPlan?.pausePolicy ?? 'none',
    pauseLeftMs: tl.pauseLeftMs,
    segments: tl.segments.map((g) => ({ id: g.id, tableId: g.table_id, tableName: g.table_name, planName: parsePlan(g.plan_json).name, startedAt: g.started_at, endedAt: g.ended_at, endReason: g.end_reason })),
    pauses: tl.pauses.map((p) => ({ id: p.id, startedAt: p.started_at, endedAt: p.ended_at, reason: p.reason })),
    adjustments: adjustments.map((a) => ({ id: a.id, segmentId: a.segment_id, field: a.field, oldValue: a.old_value, newValue: a.new_value, reason: a.reason, userName: a.full_name ?? '', createdAt: a.created_at })),
    time: ch.time,
    rounds,
    items: items.map(orderItemDto),
    itemsTotal: sessionSubtotal(ctx, sessionId),
    deposits: deposits.map((d) => ({ id: d.id, method: d.method, amount: d.amount, note: d.note, createdAt: d.created_at })),
    depositTotal: deposits.reduce((n, d) => n + d.amount, 0),
    serverNow: ctx.now(),
  };
}

// ---------- vòng đời phiên

export function assertTableFree(ctx: AppContext, tableId: string): Row {
  const t = ctx.db.get<Row>('SELECT * FROM dining_tables WHERE id = ?', tableId);
  if (!t || !t.active) throw notFound('Phòng');
  if (t.locked) throw conflict('TABLE_LOCKED', 'Phòng đang tạm khóa');
  if (t.needs_cleaning) throw conflict('TABLE_DIRTY', 'Phòng chưa dọn, cần kiểm kê và xác nhận dọn trước');
  if (openSessionIdForTable(ctx, tableId)) throw conflict('TABLE_BUSY', 'Phòng đang có khách');
  return t;
}

function insertSegment(ctx: AppContext, actor: Actor, sessionId: string, table: Row, planJson: string | null, startedAt: number): void {
  let json = planJson;
  let typeName = '';
  if (!json) {
    const p = planOfTable(ctx, table.id);
    json = JSON.stringify(p.plan);
    typeName = p.typeName;
  } else {
    typeName = ctx.db.get<Row>('SELECT name FROM table_types WHERE id = ?', table.type_id)?.name ?? '';
  }
  guardUnique(() =>
    ctx.db.run(
      'INSERT INTO play_segments(id, session_id, table_id, table_name, type_name, plan_json, started_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      uuidv7(),
      sessionId,
      table.id,
      table.name,
      typeName,
      json,
      startedAt,
      actor.userId,
      ctx.now(),
    ),
  );
}

function endRunning(ctx: AppContext, sessionId: string, at: number, reason: 'pause' | 'move' | 'stop'): Row | undefined {
  const seg = ctx.db.get<Row>('SELECT * FROM play_segments WHERE session_id = ? AND ended_at IS NULL', sessionId);
  if (seg) ctx.db.run('UPDATE play_segments SET ended_at = ?, end_reason = ? WHERE id = ?', Math.max(at, seg.started_at), reason, seg.id);
  return seg;
}

/**
 * Mở phòng: tạo phiên + đoạn đầu tiên, đồng hồ chạy theo giờ máy chủ (BR-T01). clientKey chống mở trùng khi
 * gửi lại. Khách vãng lai không vào được phòng đang giữ cho khách đặt (BR-B03); có số phút định hát thì
 * kiểm tra trùng lịch đặt phòng. `bookingId` chỉ dùng nội bộ khi nhận khách đặt (bookings.checkIn).
 */
export function openSession(ctx: AppContext, actor: Actor, i: z.infer<typeof OpenSessionInput>, bookingId?: string, plannedEndAt?: number): SessionDto {
  requirePerm(actor, 'table.manage');
  const day = shopDay(ctx);
  let sid = '';
  guardUnique(() =>
    ctx.db.tx(() => {
      const dup = ctx.db.get<Row>('SELECT id FROM dining_sessions WHERE client_key = ?', i.clientKey);
      if (dup) {
        sid = dup.id;
        return;
      }
      const t = assertTableFree(ctx, i.tableId);
      if (i.memberId && !ctx.db.get('SELECT 1 FROM members WHERE id = ? AND active = 1', i.memberId)) throw badRequest('Hội viên không tồn tại');
      const now = ctx.now();
      const planned = plannedEndAt ?? (i.plannedMinutes > 0 ? now + i.plannedMinutes * MINUTE : null);
      if (!bookingId) assertNotReserved(ctx, t.id, now);
      if (planned != null) assertNoBookingConflict(ctx, t.id, now, planned, bookingId);
      sid = uuidv7();
      const code = genCode('PH', day, nextDailySeq(ctx, 'session', day));
      ctx.db.run(
        'INSERT INTO dining_sessions(id, code, client_key, status, timer_state, guests, member_id, note, opened_by, opened_at, created_at, updated_at, planned_end_at, booking_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        sid,
        code,
        i.clientKey,
        'open',
        'running',
        i.guests,
        i.memberId ?? null,
        i.note,
        actor.userId,
        now,
        now,
        now,
        planned,
        bookingId ?? null,
      );
      ctx.db.run('INSERT INTO session_tables(session_id, table_id) VALUES (?,?)', sid, t.id);
      if (bookingId) ctx.db.run("UPDATE bookings SET status = 'checked_in', session_id = ?, updated_at = ? WHERE id = ?", sid, now, bookingId);
      insertSegment(ctx, actor, sid, t, null, now);
      ctx.audit(actor, 'session.open', 'session', sid, { tableId: t.id, table: t.name, guests: i.guests, plannedEndAt: planned, bookingId: bookingId ?? null });
    }),
  );
  ctx.notify('tables', 'orders');
  return getSession(ctx, sid);
}

/** Tạm dừng đồng hồ — chỉ khi bảng giá cho phép (BR-T06). */
export function pause(ctx: AppContext, actor: Actor, sessionId: string, reason: string): SessionDto {
  requirePerm(actor, 'time.pause');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    if (s.timer_state !== 'running') throw conflict('NOT_RUNNING', 'Đồng hồ không chạy');
    const tl = timeline(ctx, sessionId, ctx.now());
    const policy = tl.lastPlan?.pausePolicy ?? 'none';
    if (policy === 'none') throw conflict('PAUSE_NOT_ALLOWED', 'Bảng giá của phòng này không cho tạm dừng');
    if (policy === 'limited' && (tl.pauseLeftMs ?? 0) <= 0) throw conflict('PAUSE_EXHAUSTED', 'Đã dùng hết thời gian tạm dừng cho phép');
    const now = ctx.now();
    endRunning(ctx, sessionId, now, 'pause');
    ctx.db.run('INSERT INTO play_pauses(id, session_id, started_at, reason, user_id, created_at) VALUES (?,?,?,?,?,?)', uuidv7(), sessionId, now, reason, actor.userId, now);
    ctx.db.run("UPDATE dining_sessions SET timer_state = 'paused', updated_at = ? WHERE id = ?", now, sessionId);
    ctx.audit(actor, 'time.pause', 'session', sessionId, { reason });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/**
 * Tiếp tục sau tạm dừng. Phần tạm dừng vượt hạn mức (chính sách 'limited') được tính như thời gian chơi:
 * đoạn mới bắt đầu từ lúc hết hạn mức thay vì lúc bấm tiếp tục (BR-T06).
 */
function resumeInTx(ctx: AppContext, actor: Actor, s: Row): void {
  const now = ctx.now();
  const tl = timeline(ctx, s.id, now);
  const open = tl.pauses.find((p) => p.ended_at == null);
  const last = tl.segments[tl.segments.length - 1];
  if (!open || !last) throw conflict('NOT_PAUSED', 'Đồng hồ không ở trạng thái tạm dừng');
  let startAt = now;
  if (tl.lastPlan?.pausePolicy === 'limited') {
    // hạn mức còn lại TRƯỚC lần tạm dừng này
    const before = tl.pauses.filter((p) => p.id !== open.id && p.ended_at != null);
    let left = tl.lastPlan.maxPauseMinutes * MINUTE;
    for (const p of before) left -= Math.min(Math.max(0, p.ended_at - p.started_at), Math.max(0, left));
    startAt = Math.min(now, open.started_at + Math.max(0, left));
  }
  ctx.db.run('UPDATE play_pauses SET ended_at = ? WHERE id = ?', now, open.id);
  const table = currentTable(ctx, s.id);
  insertSegment(ctx, actor, s.id, table, last.plan_json, startAt);
  ctx.db.run("UPDATE dining_sessions SET timer_state = 'running', updated_at = ? WHERE id = ?", now, s.id);
}

export function resume(ctx: AppContext, actor: Actor, sessionId: string): SessionDto {
  requirePerm(actor, 'time.pause');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    if (s.timer_state !== 'paused') throw conflict('NOT_PAUSED', 'Đồng hồ không ở trạng thái tạm dừng');
    resumeInTx(ctx, actor, s);
    ctx.audit(actor, 'time.resume', 'session', sessionId, null);
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/** Dừng giờ (khách hát xong, chuẩn bị thanh toán). Đang tạm dừng thì chốt phần vượt hạn mức rồi dừng. */
export function stop(ctx: AppContext, actor: Actor, sessionId: string): SessionDto {
  requirePerm(actor, 'table.manage');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    if (s.timer_state === 'stopped') return; // bấm hai lần / gửi lại: không đổi gì
    if (s.timer_state === 'paused') resumeInTx(ctx, actor, s);
    const now = ctx.now();
    endRunning(ctx, sessionId, now, 'stop');
    ctx.db.run("UPDATE dining_sessions SET timer_state = 'stopped', status = 'paying', updated_at = ? WHERE id = ?", now, sessionId);
    ctx.audit(actor, 'time.stop', 'session', sessionId, null);
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/** Hát tiếp sau khi đã dừng giờ (chưa thanh toán): mở đoạn mới ở phòng hiện tại. */
export function continuePlay(ctx: AppContext, actor: Actor, sessionId: string): SessionDto {
  requirePerm(actor, 'table.manage');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    if (s.timer_state !== 'stopped') throw conflict('NOT_STOPPED', 'Đồng hồ đang chạy');
    const last = ctx.db.get<Row>('SELECT plan_json FROM play_segments WHERE session_id = ? ORDER BY started_at DESC LIMIT 1', sessionId);
    const now = ctx.now();
    insertSegment(ctx, actor, sessionId, currentTable(ctx, sessionId), last?.plan_json ?? null, now);
    ctx.db.run("UPDATE dining_sessions SET timer_state = 'running', status = 'open', updated_at = ? WHERE id = ?", now, sessionId);
    ctx.audit(actor, 'time.continue', 'session', sessionId, null);
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/**
 * Chuyển phòng: chốt đoạn ở phòng cũ, mở đoạn mới ở phòng mới với bảng giá của loại phòng mới (BR-T07).
 * Lịch sử từng đoạn giá được giữ nguyên; phòng cũ chuyển sang chờ dọn (kiểm kê).
 */
export function moveSession(ctx: AppContext, actor: Actor, sessionId: string, tableId: string): SessionDto {
  requirePerm(actor, 'table.manage');
  guardUnique(() =>
    ctx.db.tx(() => {
      const s = requireOpen(ctx, sessionId);
      if (s.timer_state === 'paused') throw conflict('PAUSED', 'Tiếp tục đồng hồ trước khi chuyển phòng');
      const old = currentTable(ctx, sessionId);
      if (old.id === tableId) throw badRequest('Khách đang ở phòng này');
      const t = assertTableFree(ctx, tableId);
      const now = ctx.now();
      // Phòng mới phải không bị giữ cho khách đặt và còn trống tới giờ hẹn kết thúc (BR-B03)
      assertNotReserved(ctx, t.id, now);
      if (s.planned_end_at != null && s.planned_end_at > now) assertNoBookingConflict(ctx, t.id, now, s.planned_end_at);
      if (s.timer_state === 'running') {
        endRunning(ctx, sessionId, now, 'move');
        insertSegment(ctx, actor, sessionId, t, null, now);
      }
      ctx.db.run('DELETE FROM session_tables WHERE session_id = ?', sessionId);
      ctx.db.run('INSERT INTO session_tables(session_id, table_id) VALUES (?,?)', sessionId, t.id);
      ctx.db.run('UPDATE dining_tables SET needs_cleaning = 1, updated_at = ? WHERE id = ?', now, old.id);
      ctx.db.run('UPDATE dining_sessions SET updated_at = ? WHERE id = ?', now, sessionId);
      ctx.audit(actor, 'session.move', 'session', sessionId, { from: old.name, to: t.name });
    }),
  );
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/**
 * Chỉnh giờ bắt đầu / kết thúc của một đoạn (BR-T10): cần quyền time.adjust và lý do; không cho tạo
 * chồng lấn với đoạn khác hay vượt quá giờ máy chủ; lưu giá trị cũ / mới vào time_adjustments.
 */
export function adjustTime(ctx: AppContext, actor: Actor, sessionId: string, i: z.infer<typeof AdjustTimeInput>): SessionDto {
  requirePerm(actor, 'time.adjust');
  ctx.db.tx(() => {
    requireOpen(ctx, sessionId);
    const segs = ctx.db.all<Row>('SELECT * FROM play_segments WHERE session_id = ? ORDER BY started_at, created_at', sessionId);
    const idx = segs.findIndex((g) => g.id === i.segmentId);
    if (idx < 0) throw notFound('Đoạn hát');
    const g = segs[idx]!;
    const prev = segs[idx - 1];
    const next = segs[idx + 1];
    const now = ctx.now();
    if (i.at > now) throw badRequest('Không chỉnh giờ vượt quá giờ hiện tại');
    let old: number | null;
    if (i.field === 'start') {
      old = g.started_at;
      const upper = g.ended_at ?? now;
      if (i.at >= upper) throw badRequest('Giờ bắt đầu phải trước giờ kết thúc');
      if (prev && i.at < prev.ended_at) throw badRequest('Giờ bắt đầu chồng lên đoạn trước');
      ctx.db.run('UPDATE play_segments SET started_at = ? WHERE id = ?', i.at, g.id);
      if (idx === 0) ctx.db.run('UPDATE dining_sessions SET opened_at = ? WHERE id = ?', i.at, sessionId);
    } else {
      if (g.ended_at == null) throw conflict('SEGMENT_RUNNING', 'Đoạn đang chạy, dừng giờ trước khi chỉnh giờ kết thúc');
      old = g.ended_at;
      if (i.at <= g.started_at) throw badRequest('Giờ kết thúc phải sau giờ bắt đầu');
      if (next && i.at > next.started_at) throw badRequest('Giờ kết thúc chồng lên đoạn sau');
      ctx.db.run('UPDATE play_segments SET ended_at = ? WHERE id = ?', i.at, g.id);
    }
    ctx.db.run(
      'INSERT INTO time_adjustments(id, session_id, segment_id, field, old_value, new_value, reason, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      uuidv7(),
      sessionId,
      g.id,
      i.field,
      old,
      i.at,
      i.reason,
      actor.userId,
      now,
    );
    ctx.audit(actor, 'time.adjust', 'session', sessionId, { segmentId: g.id, field: i.field, old, new: i.at, reason: i.reason });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/** Gắn / bỏ hội viên cho phiên (ưu đãi tính khi thanh toán). */
export function setMember(ctx: AppContext, actor: Actor, sessionId: string, memberId: string | null): SessionDto {
  requirePerm(actor, 'table.manage');
  ctx.db.tx(() => {
    requireOpen(ctx, sessionId);
    if (memberId && !ctx.db.get('SELECT 1 FROM members WHERE id = ? AND active = 1', memberId)) throw badRequest('Hội viên không tồn tại');
    ctx.db.run('UPDATE dining_sessions SET member_id = ?, updated_at = ? WHERE id = ?', memberId, ctx.now(), sessionId);
    ctx.audit(actor, 'session.member', 'session', sessionId, { memberId });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/**
 * Thêm giờ (BR-B05): dời giờ hẹn kết thúc thêm N phút (tính từ giờ hẹn cũ, hoặc từ bây giờ nếu đã quá giờ
 * hẹn / hát tự do). Kiểm tra trùng lịch với lượt đặt kế tiếp của phòng.
 */
export function extendSession(ctx: AppContext, actor: Actor, sessionId: string, minutes: number): SessionDto {
  requirePerm(actor, 'table.manage');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    const now = ctx.now();
    const base = Math.max(s.planned_end_at ?? now, now);
    const next = base + minutes * MINUTE;
    const t = currentTable(ctx, sessionId);
    assertNoBookingConflict(ctx, t.id, now, next, s.booking_id ?? undefined);
    ctx.db.run('UPDATE dining_sessions SET planned_end_at = ?, updated_at = ? WHERE id = ?', next, now, sessionId);
    ctx.audit(actor, 'session.extend', 'session', sessionId, { minutes, old: s.planned_end_at ?? null, new: next });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/** Sửa số khách (ảnh hưởng phụ thu quá số người, BR-S03). */
export function setGuests(ctx: AppContext, actor: Actor, sessionId: string, guests: number): SessionDto {
  requirePerm(actor, 'table.manage');
  ctx.db.tx(() => {
    const s = requireOpen(ctx, sessionId);
    ctx.db.run('UPDATE dining_sessions SET guests = ?, updated_at = ? WHERE id = ?', guests, ctx.now(), sessionId);
    ctx.audit(actor, 'session.guests', 'session', sessionId, { old: s.guests, new: guests });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}
