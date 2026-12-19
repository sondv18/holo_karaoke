// SPDX-License-Identifier: GPL-3.0-or-later
// Đặt phòng trước (BR-B01..B05): danh sách theo ngày / trạng thái, tìm theo mã / tên / SĐT / phòng; tạo,
// sửa, hủy (lý do), đánh dấu không tới, nhận khách (mở phiên hát trên phòng đã đặt).
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, Plus } from 'lucide-react';
import type { BookingDto, BookingStatus, SessionDto, TableDto } from '@karaoke/shared';
import { api, errMsg } from '../lib/api.ts';
import { newKey, useStableKey } from '../lib/live.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtTime, fromLocalInput, toLocalInput, todayIso } from '../lib/format.ts';
import { serverNow } from '../lib/clock.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Textarea } from '../components/ui.tsx';

const STATUS: Record<BookingStatus, { label: string; color: string }> = {
  booked: { label: 'Đã đặt', color: 'blue' },
  checked_in: { label: 'Đã nhận', color: 'emerald' },
  cancelled: { label: 'Đã hủy', color: 'slate' },
  no_show: { label: 'Không tới', color: 'red' },
};

type Form = { id: string | null; tableId: string; customerName: string; phone: string; guests: number; start: string; end: string; note: string };

export default function Bookings() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const [day, setDay] = useState(todayIso());
  const [status, setStatus] = useState<'' | BookingStatus>('');
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['bookings', day, status, q],
    queryFn: () => api.get<BookingDto[]>(`/bookings?from=${day}&to=${day}&status=${status}&q=${encodeURIComponent(q)}`),
  });
  const tables = useQuery({ queryKey: ['tables'], queryFn: () => api.get<TableDto[]>('/tables') });
  const [f, setF] = useState<Form | null>(null);
  const [cancel, setCancel] = useState<{ b: BookingDto; noShow: boolean } | null>(null);
  const [key, resetKey] = useStableKey();

  const refresh = () => void qc.invalidateQueries({ queryKey: ['bookings'] });
  const save = useMutation({
    mutationFn: (x: Form) => {
      const body = { tableId: x.tableId, customerName: x.customerName, phone: x.phone, guests: x.guests, startAt: fromLocalInput(x.start), endAt: fromLocalInput(x.end), note: x.note };
      return x.id ? api.put(`/bookings/${x.id}`, body) : api.post('/bookings', { clientKey: key(), ...body });
    },
    onSuccess: () => {
      resetKey();
      refresh();
      setF(null);
      toast(t('Đã lưu'));
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  const checkIn = useMutation({
    mutationFn: (b: BookingDto) => api.post<SessionDto>(`/bookings/${b.id}/check-in`, { clientKey: newKey() }),
    onSuccess: (s) => nav(`/session/${s.sessionId}`),
    onError: (e) => toast(errMsg(e), 'error'),
  });

  const newForm = (): Form => {
    const start = Math.ceil(serverNow() / 1_800_000) * 1_800_000 + 1_800_000;
    return { id: null, tableId: tables.data?.find((x) => x.active)?.id ?? '', customerName: '', phone: '', guests: 4, start: toLocalInput(start), end: toLocalInput(start + 2 * 3_600_000), note: '' };
  };
  const room = (id: string) => tables.data?.find((x) => x.id === id);

  return (
    <div className="space-y-4">
      <PageHeader title={t('Đặt phòng')} actions={can('booking.manage') && <Button data-tour="bookings-new" onClick={() => setF(newForm())} disabled={!tables.data}><Plus size={16} /> {t('Đặt phòng mới')}</Button>} />
      <Card tour="bookings-list">
        <div className="mb-3 flex flex-wrap gap-2">
          <Input type="date" className="w-44" value={day} onChange={(e) => setDay(e.target.value)} />
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value as '' | BookingStatus)}>
            <option value="">{t('Mọi trạng thái')}</option>
            {(Object.keys(STATUS) as BookingStatus[]).map((k) => <option key={k} value={k}>{t(STATUS[k].label)}</option>)}
          </Select>
          <Input className="max-w-xs" placeholder={t('Tìm mã, tên khách, SĐT, phòng…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!list.data ? <Loading /> : list.data.length === 0 ? <Empty title={t('Không có lượt đặt')} /> : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr><th className="py-2">{t('Mã')}</th><th>{t('Giờ')}</th><th>{t('Phòng')}</th><th>{t('Khách')}</th><th>{t('Số khách')}</th><th>{t('Trạng thái')}</th><th /></tr>
            </thead>
            <tbody>
              {list.data.map((b) => (
                <tr key={b.id} className="border-t border-slate-100 align-top">
                  <td className="py-2 font-mono text-xs">{b.code}</td>
                  <td className="tabular-nums">{fmtTime(b.startAt)} – {fmtTime(b.endAt)}</td>
                  <td>{b.tableName}</td>
                  <td>
                    <div className="font-medium">{b.customerName}</div>
                    <div className="text-xs text-slate-500">{b.phone}{b.note && ` · ${b.note}`}</div>
                    {b.cancelReason && <div className="text-xs text-red-600">{b.cancelReason}</div>}
                  </td>
                  <td>{b.guests}{room(b.tableId)?.capacity ? ` / ${room(b.tableId)!.capacity}` : ''}</td>
                  <td><Badge color={STATUS[b.status].color}>{t(STATUS[b.status].label)}</Badge></td>
                  <td className="space-x-1 whitespace-nowrap text-right">
                    {b.status === 'booked' && can('booking.manage') && (
                      <>
                        <Button size="xs" onClick={() => checkIn.mutate(b)} loading={checkIn.isPending}><LogIn size={14} /> {t('Nhận khách')}</Button>
                        <Button size="xs" variant="outline" onClick={() => setF({ id: b.id, tableId: b.tableId, customerName: b.customerName, phone: b.phone, guests: b.guests, start: toLocalInput(b.startAt), end: toLocalInput(b.endAt), note: b.note })}>{t('Sửa')}</Button>
                        <Button size="xs" variant="ghost" onClick={() => setCancel({ b, noShow: false })}>{t('Hủy')}</Button>
                        {b.startAt < serverNow() && <Button size="xs" variant="ghost" onClick={() => setCancel({ b, noShow: true })}>{t('Không tới')}</Button>}
                      </>
                    )}
                    {b.status === 'checked_in' && b.sessionId && <Button size="xs" variant="outline" onClick={() => nav(`/session/${b.sessionId}`)}>{t('Xem phiên')}</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {f && (
        <Modal open onClose={() => setF(null)} title={f.id ? t('Sửa lượt đặt') : t('Đặt phòng mới')}
          footer={<><Button variant="ghost" onClick={() => setF(null)}>{t('Hủy')}</Button><Button onClick={() => save.mutate(f)} loading={save.isPending} disabled={!f.customerName.trim() || !f.tableId}>{t('Lưu')}</Button></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Phòng')} className="sm:col-span-2">
              <Select value={f.tableId} onChange={(e) => setF({ ...f, tableId: e.target.value })}>
                {(tables.data ?? []).filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}{x.capacity ? ` · ${t('{n} chỗ', { n: x.capacity })}` : ''}</option>)}
              </Select>
            </Field>
            <Field label={t('Tên khách')}><Input value={f.customerName} onChange={(e) => setF({ ...f, customerName: e.target.value })} autoFocus /></Field>
            <Field label={t('Điện thoại')}><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label={t('Từ')}><Input type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
            <Field label={t('Đến')}><Input type="datetime-local" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
            <Field label={t('Số khách')}><Input type="number" min={0} value={f.guests} onChange={(e) => setF({ ...f, guests: Math.max(0, Number(e.target.value)) })} /></Field>
            <Field label={t('Ghi chú')} className="sm:col-span-2"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
            <p className="text-xs text-slate-500 sm:col-span-2">{t('Máy chủ kiểm tra trùng lịch với các lượt đặt khác và phiên đang hát của phòng.')}</p>
          </div>
        </Modal>
      )}
      {cancel && <CancelModal b={cancel.b} noShow={cancel.noShow} onClose={() => setCancel(null)} onDone={() => { setCancel(null); refresh(); }} />}
    </div>
  );
}

function CancelModal({ b, noShow, onClose, onDone }: { b: BookingDto; noShow: boolean; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState(noShow ? t('Khách không tới') : '');
  const m = useMutation({
    mutationFn: () => api.post(`/bookings/${b.id}/cancel`, { reason, noShow }),
    onSuccess: () => { toast(t('Đã lưu')); onDone(); },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  return (
    <Modal open onClose={onClose} title={noShow ? t('Khách không tới {code}', { code: b.code }) : t('Hủy lượt đặt {code}', { code: b.code })}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Đóng')}</Button><Button variant="danger" onClick={() => m.mutate()} loading={m.isPending} disabled={reason.trim().length < 3}>{t('Xác nhận')}</Button></>}>
      <p className="mb-3 text-sm text-slate-600">{b.customerName} · {b.tableName} · {fmtDateTime(b.startAt)}</p>
      <Field label={t('Lý do (bắt buộc)')}><Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></Field>
    </Modal>
  );
}
