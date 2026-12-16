// SPDX-License-Identifier: GPL-3.0-or-later
// YÊU CẦU DUYỆT (BR-A01..A03): nhân viên không có quyền chỉnh giờ / hủy món đã làm gửi yêu cầu kèm lý do;
// người có quyền (time.adjust / order.void) duyệt thì thao tác mới được thực hiện (nhân danh người duyệt,
// nhật ký ghi cả người yêu cầu), từ chối thì giữ bản ghi kèm ghi chú. Phiên còn yêu cầu chờ duyệt thì chưa
// thanh toán được.
import type { z } from 'zod';
import { roleCan, type ApprovalDecideInput, type ApprovalDto, type ApprovalRequestInput } from '@karaoke/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { adjustTime } from './play.ts';
import { voidItem } from './orders.ts';

const SQL = `SELECT a.*, s.code AS session_code, ru.full_name AS req_name, du.full_name AS dec_name,
  (SELECT t.name FROM session_tables st JOIN dining_tables t ON t.id = st.table_id WHERE st.session_id = a.session_id LIMIT 1) AS table_name
  FROM approvals a JOIN dining_sessions s ON s.id = a.session_id LEFT JOIN users ru ON ru.id = a.requested_by LEFT JOIN users du ON du.id = a.decided_by`;

function approvalDto(r: Row): ApprovalDto {
  const p = JSON.parse(r.payload_json);
  return {
    id: r.id,
    kind: r.kind,
    sessionId: r.session_id,
    sessionCode: r.session_code,
    tableName: r.table_name ?? '',
    summary: p.summary ?? {},
    reason: r.reason,
    status: r.status,
    requestedBy: r.req_name ?? '',
    requestedAt: r.requested_at,
    decidedBy: r.dec_name ?? '',
    decidedAt: r.decided_at,
    decideNote: r.decide_note,
  };
}

export function approvalsOfSession(ctx: AppContext, sessionId: string): ApprovalDto[] {
  return ctx.db.all<Row>(`${SQL} WHERE a.session_id = ? ORDER BY a.requested_at`, sessionId).map(approvalDto);
}

export function pendingCount(ctx: AppContext, sessionId: string): number {
  return ctx.db.get<Row>("SELECT COUNT(*) AS n FROM approvals WHERE session_id = ? AND status = 'pending'", sessionId)!.n as number;
}

/** BR-A01 Gửi yêu cầu. clientKey chống gửi trùng. */
export function requestApproval(ctx: AppContext, actor: Actor, i: z.infer<typeof ApprovalRequestInput>): ApprovalDto {
  requirePerm(actor, i.kind === 'time.adjust' ? 'table.manage' : 'order.edit');
  let id = '';
  ctx.db.tx(() => {
    const dup = ctx.db.get<Row>('SELECT id FROM approvals WHERE client_key = ?', i.clientKey);
    if (dup) {
      id = dup.id;
      return;
    }
    let sessionId: string;
    let payload: Record<string, unknown>;
    if (i.kind === 'time.adjust') {
      const g = ctx.db.get<Row>('SELECT * FROM play_segments WHERE id = ? AND session_id = ?', i.segmentId, i.sessionId);
      if (!g) throw notFound('Đoạn hát');
      if (i.at > ctx.now()) throw badRequest('Không chỉnh giờ vượt quá giờ hiện tại');
      sessionId = i.sessionId;
      payload = { segmentId: i.segmentId, field: i.field, at: i.at, summary: { field: i.field, oldValue: i.field === 'start' ? g.started_at : g.ended_at, newValue: i.at } };
    } else {
      const it = ctx.db.get<Row>('SELECT * FROM order_items WHERE id = ?', i.orderItemId);
      if (!it) throw notFound('Món');
      sessionId = it.session_id;
      payload = { orderItemId: i.orderItemId, qty: i.qty, summary: { itemName: it.name, qty: i.qty } };
    }
    const s = ctx.db.get<Row>('SELECT status FROM dining_sessions WHERE id = ?', sessionId);
    if (!s) throw notFound('Phiên hát');
    if (s.status === 'closed') throw conflict('SESSION_CLOSED', 'Phiên đã thanh toán');
    id = uuidv7();
    ctx.db.run(
      'INSERT INTO approvals(id, kind, session_id, payload_json, reason, status, client_key, requested_by, requested_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id,
      i.kind,
      sessionId,
      JSON.stringify(payload),
      i.reason,
      'pending',
      i.clientKey,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'approval.request', 'session', sessionId, { kind: i.kind, reason: i.reason, ...payload });
  });
  ctx.notify('approvals', 'orders');
  return getApproval(ctx, id);
}

export function getApproval(ctx: AppContext, id: string): ApprovalDto {
  const r = ctx.db.get<Row>(`${SQL} WHERE a.id = ?`, id);
  if (!r) throw notFound('Yêu cầu duyệt');
  return approvalDto(r);
}

/** Danh sách yêu cầu (người duyệt xem tất cả; người khác chỉ xem yêu cầu của mình). */
export function listApprovals(ctx: AppContext, actor: Actor, status: string): ApprovalDto[] {
  const canDecide = roleCan(actor.role, 'time.adjust') || roleCan(actor.role, 'order.void');
  if (!canDecide) requirePerm(actor, 'table.view');
  const where: string[] = [];
  const params: string[] = [];
  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (!canDecide) {
    where.push('a.requested_by = ?');
    params.push(actor.userId);
  }
  return ctx.db.all<Row>(`${SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.requested_at DESC LIMIT 300`, ...params).map(approvalDto);
}

/**
 * BR-A02 Duyệt / từ chối. Người duyệt phải có quyền của thao tác. Duyệt → thực hiện ngay (cùng giao dịch);
 * thao tác không còn hợp lệ (vd món đã mang ra) thì báo lỗi và yêu cầu vẫn chờ.
 */
export function decideApproval(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ApprovalDecideInput>): ApprovalDto {
  const a = ctx.db.get<Row>('SELECT a.*, u.full_name FROM approvals a LEFT JOIN users u ON u.id = a.requested_by WHERE a.id = ?', id);
  if (!a) throw notFound('Yêu cầu duyệt');
  if (!roleCan(actor.role, a.kind === 'time.adjust' ? 'time.adjust' : 'order.void')) throw forbidden();
  if (a.status !== 'pending') throw conflict('APPROVAL_DONE', 'Yêu cầu đã được xử lý');
  if (!i.approve && i.note.trim().length < 3) throw badRequest('Nhập lý do từ chối (tối thiểu 3 ký tự)');
  ctx.db.tx(() => {
    const p = JSON.parse(a.payload_json);
    const by = `${a.reason} (yêu cầu: ${a.full_name ?? ''}${i.note ? `; duyệt: ${i.note}` : ''})`.slice(0, 200);
    if (i.approve) {
      if (a.kind === 'time.adjust') adjustTime(ctx, actor, a.session_id, { segmentId: p.segmentId, field: p.field, at: p.at, reason: by });
      else voidItem(ctx, actor, p.orderItemId, { qty: p.qty, reason: by });
    }
    ctx.db.run('UPDATE approvals SET status = ?, decided_by = ?, decided_at = ?, decide_note = ? WHERE id = ?', i.approve ? 'approved' : 'rejected', actor.userId, ctx.now(), i.note, id);
    ctx.audit(actor, i.approve ? 'approval.approve' : 'approval.reject', 'session', a.session_id, { approvalId: id, kind: a.kind, note: i.note });
  });
  ctx.notify('approvals', 'orders', 'tables');
  return getApproval(ctx, id);
}
