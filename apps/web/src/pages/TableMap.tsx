// SPDX-License-Identifier: GPL-3.0-or-later
// Sơ đồ phòng: trạng thái từng phòng, đồng hồ chạy theo giờ máy chủ, tiền phòng (giờ + phụ thu) + đồ tạm
// tính, giờ hẹn kết thúc (quá giờ báo đỏ), lượt đặt kế tiếp, sức chứa; mở phòng, vào phiên hát, kiểm kê đồ
// dùng + xác nhận dọn phòng (BR-P06, BR-P07).
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Flame, Pause, Sparkles, Users } from 'lucide-react';
import { fmtDuration, type MapTableDto, type MemberDto, type SessionDto, type TableDto, type TableMapDto, type TableStatus } from '@karaoke/shared';
import { api, errMsg } from '../lib/api.ts';
import { useStableKey } from '../lib/live.ts';
import { t } from '../lib/i18n.ts';
import { fmtTime, fmtVnd } from '../lib/format.ts';
import { useTick } from '../lib/clock.ts';
import { toast, useApp } from '../lib/store.ts';
import { Button, Empty, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea } from '../components/ui.tsx';

const STATUS: Record<TableStatus, { label: string; box: string; dot: string }> = {
  free: { label: 'Trống', box: 'border-emerald-300 bg-emerald-50 hover:border-emerald-400', dot: 'bg-emerald-500' },
  playing: { label: 'Đang hát', box: 'border-brand-400 bg-brand-50 hover:border-brand-500', dot: 'bg-brand-500' },
  paused: { label: 'Tạm dừng', box: 'border-amber-400 bg-amber-50 hover:border-amber-500', dot: 'bg-amber-500' },
  stopped: { label: 'Chờ thanh toán', box: 'border-violet-400 bg-violet-50 hover:border-violet-500', dot: 'bg-violet-500' },
  cleaning: { label: 'Chờ dọn', box: 'border-slate-300 bg-slate-100', dot: 'bg-slate-400' },
  locked: { label: 'Tạm khóa', box: 'border-slate-200 bg-slate-50 opacity-70', dot: 'bg-slate-300' },
};

export default function TableMap() {
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const q = useQuery({ queryKey: ['map'], queryFn: () => api.get<TableMapDto>('/map'), refetchInterval: 20_000 });
  const [opening, setOpening] = useState<MapTableDto | null>(null);
  const [cleaning, setCleaning] = useState<MapTableDto | null>(null);
  const [area, setArea] = useState('all');
  const now = useTick();

  const click = (tb: MapTableDto) => {
    if (tb.sessionId) return nav(`/session/${tb.sessionId}`);
    if (tb.status === 'free' && can('table.manage')) setOpening(tb);
  };

  const all = q.data?.areas.flatMap((a) => a.tables) ?? [];
  const count = (st: TableStatus) => all.filter((x) => x.status === st).length;

  return (
    <div className="space-y-5">
      <div data-tour="map-header">
        <PageHeader
          title={t('Sơ đồ phòng')}
          subtitle={<Legend />}
          actions={q.data && <span className="text-sm text-slate-600">{t('{a} đang hát · {b} trống', { a: count('playing') + count('paused'), b: count('free') })}</span>}
        />
      </div>
      {/* Khung data-tour có ngay từ lúc vào màn: bấm ❓ khi sơ đồ đang tải không bị bỏ các bước chỉ vào phòng */}
      <div data-tour="map-rooms" className="space-y-5">
      {!q.data ? (
        <Loading />
      ) : q.data.areas.length === 0 ? (
        <Empty title={t('Chưa có khu vực/phòng')}>{t('Vào Phòng & bảng giá để khai báo, hoặc tạo dữ liệu mẫu ở Cài đặt.')}</Empty>
      ) : (
        <>
          {q.data.areas.length > 1 && (
            <Tabs
              value={q.data.areas.some((a) => a.id === area) ? area : 'all'}
              onChange={setArea}
              items={[{ id: 'all', label: t('Tất cả') }, ...q.data.areas.map((a) => ({ id: a.id, label: a.name }))]}
            />
          )}
          {q.data.areas
            .filter((a) => area === 'all' || a.id === area)
            .map((a) => (
              <div key={a.id}>
                <h3 className="mb-2 font-semibold text-slate-700">{a.name}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                  {a.tables.map((tb) => {
                    const s = STATUS[tb.status];
                    const playMs = tb.playMs + (tb.runningSince != null ? Math.max(0, now - q.data.serverNow) : 0);
                    const left = tb.plannedEndAt != null ? tb.plannedEndAt - now : null;
                    const over = tb.guests > tb.capacity && tb.capacity > 0;
                    // Hướng dẫn: ô phòng trống mang data-tour="map-room-free", ô có khách mang data-tour="map-room-busy"
                    return (
                      <button key={tb.id} data-tour={tb.status === 'free' ? 'map-room-free' : tb.sessionId ? 'map-room-busy' : undefined} onClick={() => click(tb)} className={`flex min-h-36 flex-col rounded-xl border-2 p-3 text-left transition-colors ${s.box}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-800">{tb.name}</span>
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.dot}`} />
                        </div>
                        <span className="text-xs text-slate-500">
                          {tb.typeName}
                          {tb.capacity > 0 && ` · ${t('{n} chỗ', { n: tb.capacity })}`} · {t(s.label)}
                        </span>
                        {tb.sessionId ? (
                          <div className="mt-auto pt-2">
                            <div className="flex items-center gap-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                              {tb.status === 'paused' && <Pause size={14} className="text-amber-600" />}
                              {fmtDuration(playMs)}
                            </div>
                            {left != null && (
                              <div className={`text-xs font-semibold ${left < 0 ? 'text-red-600' : left < 10 * 60_000 ? 'text-amber-700' : 'text-slate-600'}`}>
                                {left < 0 ? t('Quá giờ hẹn {d}', { d: fmtDuration(-left, false) }) : t('Còn {d} (hẹn {h})', { d: fmtDuration(left, false), h: fmtTime(tb.plannedEndAt) })}
                              </div>
                            )}
                            <div className="text-sm font-semibold tabular-nums">{fmtVnd(tb.timeAmount + tb.itemsTotal)}</div>
                            <div className="truncate text-xs text-slate-500">
                              <span className={over ? 'font-semibold text-red-600' : ''}>
                                <Users size={11} className="inline" /> {tb.guests}
                              </span>
                              {tb.memberName && ` · ${tb.memberName}`}
                              {tb.pending > 0 && ` · ${t('{n} món chờ', { n: tb.pending })}`}
                              {tb.deposit > 0 && ` · ${t('cọc')} ${fmtVnd(tb.deposit)}`}
                            </div>
                          </div>
                        ) : tb.status === 'cleaning' && can('clean.confirm') ? (
                          <Button
                            className="mt-auto"
                            size="xs"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCleaning(tb);
                            }}
                          >
                            <Sparkles size={14} /> {t('Kiểm kê & dọn')}
                          </Button>
                        ) : (
                          <span className="mt-auto flex items-center gap-1 pt-2 text-xs text-slate-500">
                            {tb.peakNow && <Flame size={12} className="text-red-500" />}
                            {fmtVnd(tb.priceNow)}/{t('giờ')} · {t(tb.bandNow)}
                          </span>
                        )}
                        {tb.nextBooking && (
                          <div className="mt-1 flex items-center gap-1 truncate rounded bg-sky-100 px-1.5 py-0.5 text-[11px] text-sky-800">
                            <CalendarClock size={11} /> {fmtTime(tb.nextBooking.startAt)} · {tb.nextBooking.customerName}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
        </>
      )}
      </div>
      {opening && <OpenModal table={opening} onClose={() => setOpening(null)} onOpened={(id) => nav(`/session/${id}`)} />}
      {cleaning && <CleanModal table={cleaning} onClose={() => setCleaning(null)} />}
    </div>
  );
}

function OpenModal({ table, onClose, onOpened }: { table: MapTableDto; onClose: () => void; onOpened: (sessionId: string) => void }) {
  const [guests, setGuests] = useState(2);
  const [memberId, setMemberId] = useState('');
  const [planned, setPlanned] = useState(0);
  const [key, resetKey] = useStableKey();
  const members = useQuery({ queryKey: ['members', ''], queryFn: () => api.get<MemberDto[]>('/members') });
  const open = useMutation({
    mutationFn: () => api.post<SessionDto>('/sessions', { tableId: table.id, clientKey: key(), guests, plannedMinutes: planned, memberId: memberId || undefined }),
    onSuccess: (s) => {
      resetKey();
      onOpened(s.sessionId);
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Mở phòng {name}', { name: table.name })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={() => open.mutate()} loading={open.isPending}>
            {t('Mở phòng & bắt đầu tính giờ')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          {table.typeName} · {fmtVnd(table.priceNow)}/{t('giờ')} ({t(table.bandNow)}){table.capacity > 0 && ` · ${t('sức chứa {n} người', { n: table.capacity })}`}
        </p>
        {table.nextBooking && (
          <p className="rounded bg-sky-50 p-2 text-sm text-sky-800">
            {t('Phòng có khách đặt lúc {h} ({name}). Khách vãng lai cần hát xong trước giờ đó.', { h: fmtTime(table.nextBooking.startAt), name: table.nextBooking.customerName })}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Số khách')} hint={table.capacity > 0 && guests > table.capacity ? t('Vượt sức chứa: có phụ thu quá người') : undefined}>
            <Input type="number" min={0} value={guests} onChange={(e) => setGuests(Number(e.target.value))} autoFocus />
          </Field>
          <Field label={t('Định hát')}>
            <Select value={planned} onChange={(e) => setPlanned(Number(e.target.value))}>
              <option value={0}>{t('Tự do')}</option>
              {[60, 90, 120, 180, 240].map((m) => (
                <option key={m} value={m}>
                  {t('{n} phút', { n: m })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('Hội viên')}>
          <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">{t('— Khách lẻ —')}</option>
            {(members.data ?? [])
              .filter((m) => m.active)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.phone && `· ${m.phone}`}
                </option>
              ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

/** Kiểm kê đồ dùng trong phòng trước khi xác nhận dọn xong (BR-P07). */
function CleanModal({ table, onClose }: { table: MapTableDto; onClose: () => void }) {
  const qc = useQueryClient();
  const tables = useQuery({ queryKey: ['tables'], queryFn: () => api.get<TableDto[]>('/tables') });
  const items = tables.data?.find((x) => x.id === table.id)?.items ?? [];
  const [counts, setCounts] = useState<Record<string, { actual: number; damaged: number }>>({});
  const [note, setNote] = useState('');
  const get = (name: string, qty: number) => counts[name] ?? { actual: qty, damaged: 0 };
  const save = useMutation({
    mutationFn: () => api.post(`/tables/${table.id}/clean`, { checks: items.map((i) => ({ name: i.name, expected: i.qty, ...get(i.name, i.qty) })), note }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['map'] });
      toast(t('Đã dọn phòng'));
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  const set = (name: string, qty: number, k: 'actual' | 'damaged', v: number) => setCounts({ ...counts, [name]: { ...get(name, qty), [k]: Math.max(0, v) } });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Kiểm kê & dọn phòng {name}', { name: table.name })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!tables.data}>
            <Sparkles size={14} /> {t('Đã dọn xong')}
          </Button>
        </>
      }
    >
      {!tables.data ? (
        <Loading />
      ) : (
        <div className="space-y-3">
          {items.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Phòng chưa khai báo đồ dùng để kiểm kê.')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1">{t('Đồ dùng')}</th>
                  <th>{t('Phải có')}</th>
                  <th>{t('Đếm được')}</th>
                  <th>{t('Hỏng')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const v = get(i.name, i.qty);
                  const bad = v.actual < i.qty || v.damaged > 0;
                  return (
                    <tr key={i.name} className={bad ? 'text-red-700' : ''}>
                      <td className="py-1">{i.name}</td>
                      <td>{i.qty}</td>
                      <td>
                        <Input className="w-20" type="number" min={0} value={v.actual} onChange={(e) => set(i.name, i.qty, 'actual', Number(e.target.value))} />
                      </td>
                      <td>
                        <Input className="w-20" type="number" min={0} value={v.damaged} onChange={(e) => set(i.name, i.qty, 'damaged', Number(e.target.value))} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <Field label={t('Ghi chú')} hint={t('Thiếu / hỏng được ghi vào biên bản hư hỏng. Muốn thu khách thì lập chứng từ điều chỉnh hóa đơn.')}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

function Legend() {
  return (
    <span className="flex flex-wrap gap-3 text-xs">
      {(Object.keys(STATUS) as TableStatus[]).map((k) => (
        <span key={k} className="flex items-center gap-1">
          <span className={`h-2.5 w-2.5 rounded-full ${STATUS[k].dot}`} /> {t(STATUS[k].label)}
        </span>
      ))}
    </span>
  );
}
