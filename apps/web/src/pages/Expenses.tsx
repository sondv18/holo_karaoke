// SPDX-License-Identifier: GPL-3.0-or-later
// Chi phí (BR-E01, E02): ghi khoản chi theo ngày / khoản mục / hình thức; chi tiền mặt trừ vào tiền mặt phải có
// của ca. Không xóa: hủy phải ghi lý do (chủ quán / quản lý).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { EXPENSE_CATEGORIES, PAY_METHOD_LABELS, PAY_METHODS, type ExpenseDto, type PayMethod } from '@karaoke/shared';
import { api, errMsg } from '../lib/api.ts';
import { useStableKey } from '../lib/live.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui.tsx';

type Form = { day: string; category: string; amount: number; method: PayMethod; note: string };

export default function Expenses() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const [from, setFrom] = useState(todayIso().slice(0, 8) + '01');
  const [to, setTo] = useState(todayIso());
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['expenses', from, to, q], queryFn: () => api.get<ExpenseDto[]>(`/expenses?from=${from}&to=${to}&q=${encodeURIComponent(q)}`) });
  const [f, setF] = useState<Form | null>(null);
  const [key, resetKey] = useStableKey();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['expenses'] });
    void qc.invalidateQueries({ queryKey: ['shift'] });
  };
  const save = useMutation({
    mutationFn: (x: Form) => api.post('/expenses', { clientKey: key(), ...x }),
    onSuccess: () => {
      resetKey();
      refresh();
      setF(null);
      toast(t('Đã lưu'));
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  const voidIt = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/expenses/${id}/void`, { reason }),
    onSuccess: () => {
      refresh();
      toast(t('Đã hủy phiếu chi'));
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  const total = (list.data ?? []).filter((e) => !e.voided).reduce((n, e) => n + e.amount, 0);
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Chi phí')}
        actions={<Button data-tour="expenses-add" onClick={() => setF({ day: todayIso(), category: EXPENSE_CATEGORIES[0], amount: 0, method: 'cash', note: '' })}><Plus size={16} /> {t('Ghi chi phí')}</Button>}
      />
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2" data-tour="expenses-filter">
          <Input type="date" className="w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span>→</span>
          <Input type="date" className="w-44" value={to} onChange={(e) => setTo(e.target.value)} />
          <Input className="max-w-xs" placeholder={t('Tìm khoản chi, ghi chú…')} value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="ml-auto font-semibold">{t('Tổng chi')}: {fmtVnd(total)}</span>
        </div>
        <div data-tour="expenses-list">
          {!list.data ? <Loading /> : list.data.length === 0 ? <Empty title={t('Chưa có khoản chi')} /> : (
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th className="py-2">{t('Ngày')}</th><th>{t('Khoản chi')}</th><th className="text-right">{t('Số tiền')}</th><th>{t('Hình thức')}</th><th>{t('Ghi chú')}</th><th>{t('Người ghi')}</th><th /></tr>
              </thead>
              <tbody>
                {list.data.map((e) => (
                  <tr key={e.id} className={`border-t border-slate-100 ${e.voided ? 'text-slate-400 line-through' : ''}`}>
                    <td className="py-2">{fmtDate(e.day)}</td>
                    <td>{t(e.category)}</td>
                    <td className="text-right tabular-nums">{fmtVnd(e.amount)}</td>
                    <td>{t(PAY_METHOD_LABELS[e.method])}</td>
                    <td>{e.note}{e.voided && <span className="ml-1 no-underline"><Badge color="red">{t('Đã hủy')}: {e.voidReason}</Badge></span>}</td>
                    <td>{e.userName}</td>
                    <td className="text-right">
                      {!e.voided && can('expense.void') && (
                        <Button size="xs" variant="ghost" onClick={() => {
                          const reason = prompt(t('Lý do hủy phiếu chi?'));
                          if (reason !== null) voidIt.mutate({ id: e.id, reason });
                        }}>{t('Hủy')}</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
      {f && (
        <Modal open onClose={() => setF(null)} title={t('Ghi chi phí')}
          footer={<><Button variant="ghost" onClick={() => setF(null)}>{t('Hủy')}</Button><Button onClick={() => save.mutate(f)} loading={save.isPending} disabled={f.amount <= 0}>{t('Lưu')}</Button></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Ngày')}><Input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></Field>
            <Field label={t('Khoản chi')}>
              <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
              </Select>
            </Field>
            <Field label={t('Số tiền')}><Input type="number" min={0} step={10000} value={f.amount} onChange={(e) => setF({ ...f, amount: Math.max(0, Number(e.target.value)) })} autoFocus /></Field>
            <Field label={t('Hình thức')} hint={f.method === 'cash' ? t('Chi tiền mặt được trừ vào ca thu ngân đang mở của bạn') : undefined}>
              <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PayMethod })}>
                {PAY_METHODS.map((m) => <option key={m} value={m}>{t(PAY_METHOD_LABELS[m])}</option>)}
              </Select>
            </Field>
            <Field label={t('Ghi chú')} className="sm:col-span-2"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
