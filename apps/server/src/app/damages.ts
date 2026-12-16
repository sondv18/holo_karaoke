// SPDX-License-Identifier: GPL-3.0-or-later
// HƯ HỎNG / MẤT ĐỒ (BR-P08): ghi trong phiên đang mở — có tiền bồi thường thì cộng vào hóa đơn của phiên;
// hư hỏng phát hiện lúc kiểm kê dọn phòng được ghi ở venue.cleanTable (nguồn 'check', không tính tiền).
import type { z } from 'zod';
import type { DamageDto, DamageInput, SessionDto } from '@karaoke/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { dayRange } from './reports.ts';
import { getSession } from './play.ts';

const SQL = 'SELECT d.*, u.full_name, s.code AS session_code FROM damages d LEFT JOIN users u ON u.id = d.user_id LEFT JOIN dining_sessions s ON s.id = d.session_id';

function damageDto(r: Row): DamageDto {
  return {
    id: r.id,
    tableName: r.table_name,
    sessionId: r.session_id,
    sessionCode: r.session_code ?? '',
    itemName: r.item_name,
    qty: r.qty,
    charge: r.charge,
    note: r.note,
    source: r.source,
    userName: r.full_name ?? '',
    createdAt: r.created_at,
  };
}

/** Hư hỏng ghi trong phiên (nguồn 'session'): các dòng bồi thường trên hóa đơn. */
export function damagesOf(ctx: AppContext, sessionId: string): DamageDto[] {
  return ctx.db.all<Row>(`${SQL} WHERE d.session_id = ? AND d.source = 'session' ORDER BY d.created_at`, sessionId).map(damageDto);
}

export function addDamage(ctx: AppContext, actor: Actor, sessionId: string, i: z.infer<typeof DamageInput>): SessionDto {
  requirePerm(actor, 'table.manage');
  // Thu tiền bồi thường là thao tác tiền: cần quyền thu ngân
  if (i.charge > 0) requirePerm(actor, 'payment.process');
  ctx.db.tx(() => {
    if (ctx.db.get('SELECT 1 FROM damages WHERE client_key = ?', i.clientKey)) return;
    const s = ctx.db.get<Row>('SELECT * FROM dining_sessions WHERE id = ?', sessionId);
    if (!s) throw notFound('Phiên hát');
    if (s.status === 'closed') throw conflict('SESSION_CLOSED', 'Phiên đã thanh toán, lập chứng từ điều chỉnh để thu thêm');
    const t = ctx.db.get<Row>('SELECT t.id, t.name FROM session_tables st JOIN dining_tables t ON t.id = st.table_id WHERE st.session_id = ?', sessionId)!;
    const id = uuidv7();
    ctx.db.run(
      'INSERT INTO damages(id, table_id, table_name, session_id, item_name, qty, charge, note, source, client_key, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id,
      t.id,
      t.name,
      sessionId,
      i.itemName,
      i.qty,
      i.charge,
      i.note,
      'session',
      i.clientKey,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'damage.add', 'session', sessionId, { itemName: i.itemName, qty: i.qty, charge: i.charge, note: i.note });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sessionId);
}

/** Xóa một dòng hư hỏng khi phiên còn mở (ghi nhầm) — cần quyền giảm giá, ghi nhật ký. */
export function removeDamage(ctx: AppContext, actor: Actor, damageId: string, reason: string): SessionDto {
  requirePerm(actor, 'order.price');
  let sid = '';
  ctx.db.tx(() => {
    const d = ctx.db.get<Row>('SELECT d.*, s.status FROM damages d JOIN dining_sessions s ON s.id = d.session_id WHERE d.id = ?', damageId);
    if (!d) throw notFound('Hư hỏng');
    if (d.status === 'closed') throw conflict('SESSION_CLOSED', 'Phiên đã thanh toán');
    sid = d.session_id;
    ctx.db.run('DELETE FROM damages WHERE id = ?', damageId);
    ctx.audit(actor, 'damage.remove', 'session', sid, { itemName: d.item_name, charge: d.charge, reason });
  });
  ctx.notify('tables', 'orders');
  return getSession(ctx, sid);
}

export function listDamages(ctx: AppContext, actor: Actor, from: string, to: string): DamageDto[] {
  requirePerm(actor, 'report.view');
  const [start, end] = dayRange(ctx, from, to);
  return ctx.db.all<Row>(`${SQL} WHERE d.created_at >= ? AND d.created_at < ? ORDER BY d.created_at DESC`, start, end).map(damageDto);
}
