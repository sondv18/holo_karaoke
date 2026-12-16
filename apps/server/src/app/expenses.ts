// SPDX-License-Identifier: GPL-3.0-or-later
// CHI PHÍ (BR-E01, E02): ghi khoản chi theo ngày / khoản mục / hình thức. Chi tiền mặt gắn ca thu ngân đang
// mở của người ghi và được trừ vào tiền mặt phải có khi đối soát cuối ca. Không xóa: hủy có lý do.
import type { z } from 'zod';
import type { ExpenseDto, ExpenseInput, ExpenseQuery } from '@karaoke/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop } from './shop.ts';

const SQL = 'SELECT e.*, u.full_name FROM expenses e LEFT JOIN users u ON u.id = e.user_id';

function expenseDto(r: Row): ExpenseDto {
  return {
    id: r.id,
    day: r.day,
    category: r.category,
    amount: r.amount,
    method: r.method,
    note: r.note,
    shiftId: r.shift_id,
    userName: r.full_name ?? '',
    voided: r.voided_at != null,
    voidReason: r.void_reason,
    createdAt: r.created_at,
  };
}

export function addExpense(ctx: AppContext, actor: Actor, i: z.infer<typeof ExpenseInput>): ExpenseDto {
  requirePerm(actor, 'expense.manage');
  let id = '';
  ctx.db.tx(() => {
    const dup = ctx.db.get<Row>('SELECT id FROM expenses WHERE client_key = ?', i.clientKey);
    if (dup) {
      id = dup.id;
      return;
    }
    let shiftId: string | null = null;
    if (i.method === 'cash') {
      shiftId = ctx.db.get<Row>("SELECT id FROM shifts WHERE user_id = ? AND status = 'open'", actor.userId)?.id ?? null;
      if (!shiftId && getShop(ctx).requireShift) throw conflict('NO_SHIFT', 'Chưa mở ca thu ngân. Mở ca trước khi chi tiền mặt');
    }
    id = uuidv7();
    ctx.db.run(
      'INSERT INTO expenses(id, day, category, amount, method, note, shift_id, client_key, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id,
      i.day,
      i.category,
      i.amount,
      i.method,
      i.note,
      shiftId,
      i.clientKey,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'expense.add', 'expense', id, { day: i.day, category: i.category, amount: i.amount, method: i.method });
  });
  ctx.notify('expenses');
  return expenseDto(ctx.db.get<Row>(`${SQL} WHERE e.id = ?`, id)!);
}

export function voidExpense(ctx: AppContext, actor: Actor, id: string, reason: string): ExpenseDto {
  requirePerm(actor, 'expense.void');
  ctx.db.tx(() => {
    const e = ctx.db.get<Row>('SELECT e.*, sh.status AS shift_status FROM expenses e LEFT JOIN shifts sh ON sh.id = e.shift_id WHERE e.id = ?', id);
    if (!e) throw notFound('Phiếu chi');
    if (e.voided_at != null) throw conflict('EXPENSE_VOID', 'Phiếu chi đã hủy');
    if (e.shift_status === 'closed') throw conflict('SHIFT_CLOSED', 'Ca của phiếu chi đã đóng, ghi một phiếu điều chỉnh thay vì hủy');
    ctx.db.run('UPDATE expenses SET voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ?', ctx.now(), actor.userId, reason, id);
    ctx.audit(actor, 'expense.void', 'expense', id, { amount: e.amount, category: e.category, reason });
  });
  ctx.notify('expenses');
  return expenseDto(ctx.db.get<Row>(`${SQL} WHERE e.id = ?`, id)!);
}

export function listExpenses(ctx: AppContext, actor: Actor, q: z.infer<typeof ExpenseQuery>): ExpenseDto[] {
  requirePerm(actor, 'expense.manage');
  const where: string[] = [];
  const params: string[] = [];
  if (q.from) {
    where.push('e.day >= ?');
    params.push(q.from);
  }
  if (q.to) {
    where.push('e.day <= ?');
    params.push(q.to);
  }
  if (q.q) {
    const like = `%${q.q.replace(/[%_]/g, '')}%`;
    where.push('(e.category LIKE ? OR e.note LIKE ?)');
    params.push(like, like);
  }
  return ctx.db.all<Row>(`${SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.day DESC, e.created_at DESC LIMIT 500`, ...params).map(expenseDto);
}

/** Tổng chi (chưa hủy) theo khoản mục trong khoảng ngày (yyyy-mm-dd, gồm cả hai đầu). */
export function expenseTotals(ctx: AppContext, from: string, to: string): { total: number; byCategory: { category: string; amount: number }[]; byDay: Map<string, number> } {
  const rows = ctx.db.all<Row>('SELECT day, category, amount FROM expenses WHERE voided_at IS NULL AND day >= ? AND day <= ?', from, to);
  const cat = new Map<string, number>();
  const byDay = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    total += r.amount;
    cat.set(r.category, (cat.get(r.category) ?? 0) + r.amount);
    byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.amount);
  }
  return { total, byCategory: [...cat].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount), byDay };
}
