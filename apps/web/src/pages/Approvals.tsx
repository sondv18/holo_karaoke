// SPDX-License-Identifier: GPL-3.0-or-later
// Yêu cầu duyệt (BR-A01..A03): chỉnh giờ / hủy món đã làm do nhân viên không đủ quyền gửi lên. Người có quyền
// duyệt thì thao tác được thực hiện ngay; từ chối phải ghi lý do. Nhân viên chỉ xem yêu cầu của mình.
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import type { ApprovalDto } from '@karaoke/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Loading, PageHeader, Tabs } from '../components/ui.tsx';

const STATUS = { pending: { label: 'Chờ duyệt', color: 'amber' }, approved: { label: 'Đã duyệt', color: 'emerald' }, rejected: { label: 'Từ chối', color: 'red' } } as const;

export default function Approvals() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const [tab, setTab] = useState<'pending' | ''>('pending');
  const list = useQuery({ queryKey: ['approvals', tab], queryFn: () => api.get<ApprovalDto[]>(`/approvals?status=${tab}`), refetchInterval: 30_000 });
  const decide = useMutation({
    mutationFn: ({ id, approve, note }: { id: string; approve: boolean; note: string }) => api.post(`/approvals/${id}/decide`, { approve, note }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      toast(t('Đã xử lý yêu cầu'));
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  const canDecide = (a: ApprovalDto) => can(a.kind === 'time.adjust' ? 'time.adjust' : 'order.void');
  return (
    <div className="space-y-4">
      <PageHeader title={t('Yêu cầu duyệt')} subtitle={t('Chỉnh giờ và hủy món đã làm cần người có quyền duyệt.')} />
      <div data-tour="approvals-tabs">
        <Tabs value={tab} onChange={setTab} items={[{ id: 'pending', label: t('Chờ duyệt') }, { id: '', label: t('Tất cả') }]} />
      </div>
      <Card>
        <div data-tour="approvals-list">
          {!list.data ? <Loading /> : list.data.length === 0 ? <Empty title={t('Không có yêu cầu')} /> : (
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th className="py-2">{t('Lúc')}</th><th>{t('Phòng / phiên')}</th><th>{t('Yêu cầu')}</th><th>{t('Lý do')}</th><th>{t('Người gửi')}</th><th>{t('Trạng thái')}</th><th /></tr>
              </thead>
              <tbody>
                {list.data.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100 align-top">
                    <td className="py-2 text-xs">{fmtDateTime(a.requestedAt)}</td>
                    <td><Link className="text-brand-700 hover:underline" to={`/session/${a.sessionId}`}>{a.tableName} · {a.sessionCode}</Link></td>
                    <td>
                      {a.kind === 'time.adjust'
                        ? `${t('Chỉnh')} ${a.summary.field === 'start' ? t('giờ bắt đầu') : t('giờ kết thúc')}: ${fmtDateTime(a.summary.oldValue)} → ${fmtDateTime(a.summary.newValue)}`
                        : `${t('Hủy món')}: ${a.summary.itemName} × ${a.summary.qty}`}
                    </td>
                    <td>{a.reason}</td>
                    <td>{a.requestedBy}</td>
                    <td>
                      <Badge color={STATUS[a.status].color}>{t(STATUS[a.status].label)}</Badge>
                      {a.decidedBy && <div className="text-xs text-slate-500">{a.decidedBy}{a.decideNote && ` · ${a.decideNote}`}</div>}
                    </td>
                    <td className="space-x-1 whitespace-nowrap text-right">
                      {a.status === 'pending' && canDecide(a) && (
                        <>
                          <Button size="xs" onClick={() => decide.mutate({ id: a.id, approve: true, note: '' })} loading={decide.isPending}><Check size={14} /> {t('Duyệt')}</Button>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              const note = prompt(t('Lý do từ chối?'));
                              if (note !== null) decide.mutate({ id: a.id, approve: false, note });
                            }}
                          >
                            <X size={14} /> {t('Từ chối')}
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
