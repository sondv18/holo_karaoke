// SPDX-License-Identifier: GPL-3.0-or-later
// Phần riêng karaoke qua API (docs/02-dac-ta.md): phụ thu khuya / lễ / quá người (BR-S), đặt phòng & trùng
// lịch & thêm giờ (BR-B), kiểm kê + hư hỏng (BR-P07/P08), yêu cầu duyệt (BR-A), chi phí & đối soát ca (BR-E).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { localDayStart, MINUTE, type ApprovalDto, type BillDto, type BookingDto, type InvoiceDto, type SessionDto, type ShiftDto, type TableMapDto } from '../packages/shared/src/index.ts';
import { Client, makeApp, setupOwner, TZ, type Clock } from './helpers.ts';

const D = '2026-12-16'; // thứ Tư
const at = (hhmm: string, day = D) => {
  const [h, m] = hhmm.split(':').map(Number);
  return localDayStart(day, TZ) + (h! * 60 + m!) * MINUTE;
};

let app: FastifyInstance;
let c: Client;
let clock: Clock;
let p1: string;
let p2: string;
let key = 0;
const k = () => `k${++key}`;

/** Phòng thường: 100k/giờ, làm tròn 1 phút, không tối thiểu, khuya 22:00–06:00 +20%, lễ +30%, quá người 10k/người/giờ, sức chứa 4. */
async function seed(cl: Client, holidays: string[] = []) {
  await cl.ok('PUT', '/shop', { name: 'Karaoke Test', timezone: TZ, requireShift: true, holidays, bookingHoldMinutes: 30, bookingGraceMinutes: 30 });
  const area = await cl.ok<{ id: string }>('POST', '/areas', { name: 'Tầng 1' });
  const plan = await cl.ok<{ id: string }>('POST', '/rate-plans', {
    name: 'Thường',
    basePricePerHour: 100_000,
    roundingMinutes: 1,
    amountRound: 1,
    latePercent: 20,
    lateStartMin: 22 * 60,
    lateEndMin: 6 * 60,
    holidayPercent: 30,
    extraGuestPerHour: 10_000,
  });
  const type = await cl.ok<{ id: string }>('POST', '/table-types', { name: 'Thường', ratePlanId: plan.id });
  const items = [
    { name: 'Micro', qty: 2 },
    { name: 'Điều khiển', qty: 1 },
  ];
  const a = await cl.ok<{ id: string }>('POST', '/tables', { areaId: area.id, typeId: type.id, name: 'P101', capacity: 4, items });
  const b = await cl.ok<{ id: string }>('POST', '/tables', { areaId: area.id, typeId: type.id, name: 'P102', capacity: 4, items });
  return { p1: a.id, p2: b.id };
}

beforeEach(async () => {
  clock = { now: at('19:00') };
  ({ app } = await makeApp({ clock }));
  c = await setupOwner(app);
  ({ p1, p2 } = await seed(c));
  await c.ok('POST', '/shifts', { openingCash: 500_000 });
});
afterEach(() => app.close());

const open = (tableId: string, extra: Record<string, unknown> = {}) => c.ok<SessionDto>('POST', '/sessions', { tableId, clientKey: k(), guests: 2, ...extra });
const bill = (sid: string) => c.ok<BillDto>('GET', `/sessions/${sid}/bill`);
const roomOf = (m: TableMapDto, id: string) => m.areas.flatMap((a) => a.tables).find((t) => t.id === id)!;

async function addUser(role: string, username: string): Promise<Client> {
  await c.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau-test-1' });
  const u = new Client(app);
  await u.login(username, 'matkhau-test-1');
  return u;
}

describe('phụ thu', () => {
  it('BR-S01 phụ thu giờ khuya: chỉ tính trên phần hát trong khung khuya (21:00–23:00 → 1 giờ khuya)', async () => {
    clock.now = at('21:00');
    const s = await open(p1);
    clock.now = at('23:00');
    const b = await bill(s.sessionId);
    expect(b.timeAmount).toBe(200_000);
    const late = b.surcharges.find((x) => x.kind === 'late')!;
    expect(late.base).toBe(100_000);
    expect(late.amount).toBe(20_000);
    expect(b.surchargeAmount).toBe(20_000);
    expect(b.subtotal).toBe(220_000);
  });

  it('BR-S01 khung khuya qua nửa đêm: 23:30 → 01:30 cả 2 giờ đều khuya', async () => {
    clock.now = at('23:30');
    const s = await open(p1);
    clock.now = at('01:30', '2026-12-17');
    const b = await bill(s.sessionId);
    expect(b.surcharges.find((x) => x.kind === 'late')!.amount).toBe(40_000);
  });

  it('BR-S02 phụ thu lễ: chỉ phần hát rơi vào ngày lễ (theo ngày địa phương)', async () => {
    await c.ok('PUT', '/shop', { name: 'Karaoke Test', timezone: TZ, requireShift: true, holidays: ['2026-12-17'] });
    clock.now = at('20:00');
    const s = await open(p1);
    clock.now = at('23:59');
    // đổi khung khuya ra khỏi phép thử: chỉ quan tâm khoản lễ
    let b = await bill(s.sessionId);
    expect(b.surcharges.find((x) => x.kind === 'holiday')).toBeUndefined();
    clock.now = at('01:00', '2026-12-17');
    b = await bill(s.sessionId);
    const hol = b.surcharges.find((x) => x.kind === 'holiday')!;
    expect(hol.base).toBe(100_000); // 00:00–01:00 ngày 17
    expect(hol.amount).toBe(30_000);
  });

  it('BR-S03 phụ thu quá số người: (khách − sức chứa) × đơn giá × giờ tính tiền; sửa số khách tính lại', async () => {
    clock.now = at('19:00');
    const s = await open(p1, { guests: 6 });
    clock.now = at('20:30');
    let b = await bill(s.sessionId);
    const g = b.surcharges.find((x) => x.kind === 'guests')!;
    expect(g.base).toBe(2);
    expect(g.amount).toBe(30_000); // 2 người × 10k × 1,5 giờ
    await c.ok('POST', `/sessions/${s.sessionId}/guests`, { guests: 4 });
    b = await bill(s.sessionId);
    expect(b.surcharges.find((x) => x.kind === 'guests')).toBeUndefined();
  });

  it('BR-S04 hóa đơn chốt phụ thu: tổng = giờ + phụ thu + đồ; ghi vào hóa đơn', async () => {
    clock.now = at('21:00');
    const s = await open(p1, { guests: 5 });
    clock.now = at('23:00');
    const b = await bill(s.sessionId);
    const inv = await c.ok<InvoiceDto>('POST', '/pay', { sessionId: s.sessionId, clientKey: k(), payments: [{ method: 'cash', amount: b.subtotal }] });
    expect(b.surchargeAmount).toBe(20_000 + 20_000);
    expect(inv.total).toBe(200_000 + 40_000);
    expect(inv.bill!.surchargeAmount).toBe(40_000);
  });
});

describe('đặt phòng', () => {
  const book = (tableId: string, from: string, to: string, extra: Record<string, unknown> = {}) =>
    c.req('POST', '/bookings', { clientKey: k(), tableId, customerName: 'Anh Tuấn', phone: '0911', guests: 4, startAt: at(from), endAt: at(to), ...extra });

  it('BR-B01 tạo lượt đặt có mã DP, gửi lại cùng clientKey không tạo trùng', async () => {
    const r1 = await c.ok<BookingDto>('POST', '/bookings', { clientKey: 'dp-1', tableId: p1, customerName: 'A', startAt: at('21:00'), endAt: at('23:00') });
    const r2 = await c.ok<BookingDto>('POST', '/bookings', { clientKey: 'dp-1', tableId: p1, customerName: 'A', startAt: at('21:00'), endAt: at('23:00') });
    expect(r1.code).toMatch(/^DP/);
    expect(r2.id).toBe(r1.id);
    expect((await c.ok<BookingDto[]>('GET', '/bookings')).length).toBe(1);
  });

  it('BR-B02 trùng lịch: hai lượt đặt chồng giờ cùng phòng bị từ chối; kề nhau hoặc khác phòng thì được', async () => {
    expect((await book(p1, '21:00', '23:00')).statusCode).toBe(200);
    const clash = await book(p1, '22:00', '23:30');
    expect(clash.statusCode).toBe(409);
    expect(clash.json().code).toBe('SCHEDULE_CONFLICT');
    expect((await book(p1, '23:00', '23:59')).statusCode).toBe(200);
    expect((await book(p2, '22:00', '23:30')).statusCode).toBe(200);
  });

  it('BR-B02 lượt đặt hủy không còn chiếm lịch; hủy bắt buộc lý do', async () => {
    const b = (await book(p1, '21:00', '23:00')).json() as BookingDto;
    expect((await c.req('POST', `/bookings/${b.id}/cancel`, { reason: '' })).statusCode).toBe(422);
    await c.ok('POST', `/bookings/${b.id}/cancel`, { reason: 'Khách báo hủy' });
    expect((await book(p1, '21:00', '23:00')).statusCode).toBe(200);
  });

  it('BR-B03 giữ phòng: trong 30 phút trước giờ đặt khách vãng lai không mở được phòng đó', async () => {
    await book(p1, '19:20', '21:00');
    const r = await c.req('POST', '/sessions', { tableId: p1, clientKey: k(), guests: 2 });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('ROOM_RESERVED');
    // phòng khác vẫn mở được; khách vãng lai định hát 3 giờ ở P102 không trùng gì
    expect((await open(p2, { plannedMinutes: 180 })).plannedEndAt).toBe(at('22:00'));
  });

  it('BR-B03 khách vãng lai khai số phút định hát trùng lượt đặt sau → từ chối', async () => {
    await book(p1, '21:00', '23:00');
    const r = await c.req('POST', '/sessions', { tableId: p1, clientKey: k(), guests: 2, plannedMinutes: 150 });
    expect(r.json().code).toBe('SCHEDULE_CONFLICT');
    expect((await open(p1, { plannedMinutes: 90 })).plannedEndAt).toBe(at('20:30'));
  });

  it('BR-B04 nhận khách đặt: mở phiên trên phòng đặt, giờ hẹn kết thúc = giờ kết thúc lượt đặt, lượt đặt chuyển đã nhận', async () => {
    const b = (await book(p1, '19:15', '21:15')).json() as BookingDto;
    const s = await c.ok<SessionDto>('POST', `/bookings/${b.id}/check-in`, { clientKey: 'ci-1' });
    expect(s.table.id).toBe(p1);
    expect(s.plannedEndAt).toBe(at('21:15'));
    expect(s.bookingCode).toBe(b.code);
    const again = await c.ok<SessionDto>('POST', `/bookings/${b.id}/check-in`, { clientKey: 'ci-2' });
    expect(again.sessionId).toBe(s.sessionId);
    const list = await c.ok<BookingDto[]>('GET', '/bookings');
    expect(list[0]!.status).toBe('checked_in');
  });

  it('BR-B04 quá hạn giữ phòng: khách đặt không tới sau 30 phút thì phòng nhả cho khách khác', async () => {
    await book(p1, '19:20', '21:00');
    clock.now = at('19:51');
    expect((await open(p1)).table.id).toBe(p1);
  });

  it('BR-B05 thêm giờ: dời giờ hẹn; trùng lượt đặt kế tiếp thì từ chối', async () => {
    const s = await open(p1, { plannedMinutes: 60 });
    await book(p1, '21:00', '22:00');
    const s2 = await c.ok<SessionDto>('POST', `/sessions/${s.sessionId}/extend`, { minutes: 60 });
    expect(s2.plannedEndAt).toBe(at('21:00'));
    const r = await c.req('POST', `/sessions/${s.sessionId}/extend`, { minutes: 30 });
    expect(r.json().code).toBe('SCHEDULE_CONFLICT');
  });

  it('BR-B05 sơ đồ phòng hiện giờ hẹn kết thúc và lượt đặt kế tiếp', async () => {
    await open(p1, { plannedMinutes: 60 });
    const b = (await book(p2, '22:00', '23:00')).json() as BookingDto;
    const m = await c.ok<TableMapDto>('GET', '/map');
    expect(roomOf(m, p1).plannedEndAt).toBe(at('20:00'));
    expect(roomOf(m, p2).nextBooking?.code).toBe(b.code);
    expect(roomOf(m, p1).capacity).toBe(4);
  });

  it('BR-B05 chuyển phòng vào phòng có lượt đặt trước giờ hẹn kết thúc thì từ chối', async () => {
    const s = await open(p1, { plannedMinutes: 120 });
    await book(p2, '20:00', '21:00');
    const r = await c.req('POST', `/sessions/${s.sessionId}/move`, { tableId: p2 });
    expect(r.json().code).toBe('SCHEDULE_CONFLICT');
  });
});

describe('kiểm kê, hư hỏng', () => {
  async function payOff(sid: string) {
    const b = await bill(sid);
    return c.ok<InvoiceDto>('POST', '/pay', { sessionId: sid, clientKey: k(), payments: [{ method: 'cash', amount: Math.max(0, b.subtotal - b.depositTotal) }] });
  }

  it('BR-P07 dọn phòng phải kiểm kê đủ đồ dùng; thiếu / hỏng ghi biên bản và hư hỏng; phòng chưa dọn không mở được', async () => {
    const s = await open(p1);
    clock.now = at('20:00');
    await payOff(s.sessionId);
    const blocked = await c.req('POST', '/sessions', { tableId: p1, clientKey: k(), guests: 2 });
    expect(blocked.json().code).toBe('TABLE_DIRTY');
    const missing = await c.req('POST', `/tables/${p1}/clean`, { checks: [{ name: 'Micro', expected: 2, actual: 2 }] });
    expect(missing.statusCode).toBe(422);
    await c.ok('POST', `/tables/${p1}/clean`, {
      checks: [
        { name: 'Micro', expected: 2, actual: 2, damaged: 1 },
        { name: 'Điều khiển', expected: 1, actual: 0 },
      ],
      note: 'Micro rè',
    });
    const checks = await c.ok<{ problems: number }[]>('GET', '/room-checks');
    expect(checks[0]!.problems).toBe(2);
    const dmg = await c.ok<{ itemName: string; source: string; charge: number }[]>('GET', `/damages?from=${D}&to=${D}`);
    expect(dmg.map((d) => d.itemName).sort()).toEqual(['Micro', 'Điều khiển']);
    expect(dmg.every((d) => d.source === 'check' && d.charge === 0)).toBe(true);
    expect((await open(p1)).table.id).toBe(p1);
  });

  it('BR-P08 hư hỏng trong phiên có bồi thường cộng vào hóa đơn; ghi nhầm xóa được khi chưa thanh toán', async () => {
    const s = await open(p1);
    clock.now = at('20:00');
    const s1 = await c.ok<SessionDto>('POST', `/sessions/${s.sessionId}/damages`, { clientKey: 'dm-1', itemName: 'Micro', qty: 1, charge: 500_000, note: 'Rơi vỡ' });
    await c.ok('POST', `/sessions/${s.sessionId}/damages`, { clientKey: 'dm-1', itemName: 'Micro', qty: 1, charge: 500_000 });
    expect(s1.damageTotal).toBe(500_000);
    const s2 = await c.ok<SessionDto>('POST', `/sessions/${s.sessionId}/damages`, { clientKey: 'dm-2', itemName: 'Ly', qty: 2, charge: 40_000 });
    expect(s2.damages.length).toBe(2);
    await c.ok('POST', `/damages/${s2.damages[1]!.id}/remove`, { reason: 'Ghi nhầm' });
    const b = await bill(s.sessionId);
    expect(b.damageAmount).toBe(500_000);
    expect(b.subtotal).toBe(100_000 + 500_000);
    const inv = await payOff(s.sessionId);
    expect(inv.total).toBe(600_000);
  });

  it('BR-P08 phục vụ ghi hư hỏng không kèm tiền được; kèm tiền bồi thường cần quyền thu ngân', async () => {
    const s = await open(p1);
    const w = await addUser('waiter', 'phucvu');
    expect((await w.req('POST', `/sessions/${s.sessionId}/damages`, { clientKey: k(), itemName: 'Ly', charge: 0 })).statusCode).toBe(200);
    expect((await w.req('POST', `/sessions/${s.sessionId}/damages`, { clientKey: k(), itemName: 'Ly', charge: 20_000 })).statusCode).toBe(403);
  });
});

describe('yêu cầu duyệt', () => {
  it('BR-A01 nhân viên không có quyền chỉnh giờ: gửi yêu cầu; gọi trực tiếp bị từ chối', async () => {
    const s = await open(p1);
    clock.now = at('20:00');
    const w = await addUser('waiter', 'phucvu');
    const seg = s.segments[0]!.id;
    expect((await w.req('POST', `/sessions/${s.sessionId}/adjust-time`, { segmentId: seg, field: 'start', at: at('19:15'), reason: 'Khách vào trễ' })).statusCode).toBe(403);
    const a = await w.ok<ApprovalDto>('POST', '/approvals', { kind: 'time.adjust', clientKey: 'ap-1', sessionId: s.sessionId, segmentId: seg, field: 'start', at: at('19:15'), reason: 'Khách vào trễ' });
    const again = await w.ok<ApprovalDto>('POST', '/approvals', { kind: 'time.adjust', clientKey: 'ap-1', sessionId: s.sessionId, segmentId: seg, field: 'start', at: at('19:15'), reason: 'Khách vào trễ' });
    expect(again.id).toBe(a.id);
    expect(a.status).toBe('pending');
    expect(a.summary.oldValue).toBe(at('19:00'));
    // phục vụ không duyệt được
    expect((await w.req('POST', `/approvals/${a.id}/decide`, { approve: true })).statusCode).toBe(403);
  });

  it('BR-A02 duyệt chỉnh giờ thì thực hiện, lưu chỉnh giờ kèm người yêu cầu; từ chối cần lý do', async () => {
    const s = await open(p1);
    clock.now = at('20:00');
    const w = await addUser('waiter', 'phucvu');
    const seg = s.segments[0]!.id;
    const a = await w.ok<ApprovalDto>('POST', '/approvals', { kind: 'time.adjust', clientKey: k(), sessionId: s.sessionId, segmentId: seg, field: 'start', at: at('19:30'), reason: 'Khách vào trễ' });
    const ok = await c.ok<ApprovalDto>('POST', `/approvals/${a.id}/decide`, { approve: true });
    expect(ok.status).toBe('approved');
    const s2 = await c.ok<SessionDto>('GET', `/sessions/${s.sessionId}`);
    expect(s2.segments[0]!.startedAt).toBe(at('19:30'));
    expect(s2.adjustments[0]!.reason).toContain('phucvu');
    expect((await c.req('POST', `/approvals/${a.id}/decide`, { approve: true })).json().code).toBe('APPROVAL_DONE');

    const b = await w.ok<ApprovalDto>('POST', '/approvals', { kind: 'time.adjust', clientKey: k(), sessionId: s.sessionId, segmentId: seg, field: 'start', at: at('19:50'), reason: 'Thêm lần nữa' });
    expect((await c.req('POST', `/approvals/${b.id}/decide`, { approve: false })).statusCode).toBe(422);
    const rej = await c.ok<ApprovalDto>('POST', `/approvals/${b.id}/decide`, { approve: false, note: 'Không đúng' });
    expect(rej.status).toBe('rejected');
    expect((await c.ok<SessionDto>('GET', `/sessions/${s.sessionId}`)).segments[0]!.startedAt).toBe(at('19:30'));
  });

  it('BR-A03 hủy món đã làm qua duyệt; phiên còn yêu cầu chờ duyệt thì chưa thanh toán được', async () => {
    const menuCat = await c.ok<{ id: string }>('POST', '/menu/categories', { name: 'Trái cây' });
    const fruit = await c.ok<{ id: string }>('POST', '/menu/items', { categoryId: menuCat.id, name: 'Đĩa trái cây', kind: 'fruit', price: 150_000, station: 'bep' });
    const s = await open(p1);
    const s1 = await c.ok<SessionDto>('POST', '/orders/items', { sessionId: s.sessionId, clientKey: k(), items: [{ itemId: fruit.id, qty: 2 }] });
    const line = s1.items[0]!;
    await c.ok('POST', '/kitchen/done', { orderItemId: line.id, qty: 2 });
    const w = await addUser('waiter', 'phucvu');
    expect((await w.req('POST', `/orders/items/${line.id}/void`, { qty: 1, reason: 'Khách đổi ý' })).statusCode).toBe(403);
    const a = await w.ok<ApprovalDto>('POST', '/approvals', { kind: 'order.void', clientKey: k(), orderItemId: line.id, qty: 1, reason: 'Khách đổi ý' });
    clock.now = at('20:00');
    const pay = await c.req('POST', '/pay', { sessionId: s.sessionId, clientKey: k(), payments: [{ method: 'cash', amount: 1_000_000 }] });
    expect(pay.json().code).toBe('PENDING_APPROVAL');
    await c.ok('POST', `/approvals/${a.id}/decide`, { approve: true, note: 'Đồng ý' });
    const b = await bill(s.sessionId);
    expect(b.itemsAmount).toBe(150_000);
  });
});

describe('chi phí, đối soát ca', () => {
  it('BR-E01 ghi chi phí có clientKey; hủy bắt buộc lý do, không xóa; báo cáo trừ chi phí', async () => {
    const e = await c.ok<{ id: string }>('POST', '/expenses', { clientKey: 'cp-1', day: D, category: 'Nhập hàng', amount: 300_000, method: 'cash', note: 'Bia' });
    await c.ok('POST', '/expenses', { clientKey: 'cp-1', day: D, category: 'Nhập hàng', amount: 300_000, method: 'cash' });
    await c.ok('POST', '/expenses', { clientKey: 'cp-2', day: D, category: 'Điện nước', amount: 1_000_000, method: 'transfer' });
    const v = await c.ok<{ id: string }>('POST', '/expenses', { clientKey: 'cp-3', day: D, category: 'Khác', amount: 50_000, method: 'transfer' });
    expect((await c.req('POST', `/expenses/${v.id}/void`, { reason: '' })).statusCode).toBe(422);
    await c.ok('POST', `/expenses/${v.id}/void`, { reason: 'Ghi nhầm' });
    const list = await c.ok<{ id: string; voided: boolean }[]>('GET', `/expenses?from=${D}&to=${D}`);
    expect(list.length).toBe(3);
    expect(list.find((x) => x.id === v.id)!.voided).toBe(true);
    const r = await c.ok<{ expenses: { total: number; byCategory: unknown[] } }>('GET', `/reports?from=${D}&to=${D}`);
    expect(r.expenses.total).toBe(1_300_000);
    expect(e.id).toBeTruthy();
  });

  it('BR-E02 chi tiền mặt trừ vào tiền mặt phải có của ca; thu ngân chưa mở ca không chi tiền mặt được', async () => {
    const s = await open(p1);
    clock.now = at('20:00');
    await c.ok('POST', '/pay', { sessionId: s.sessionId, clientKey: k(), payments: [{ method: 'cash', amount: 100_000 }] });
    await c.ok('POST', '/expenses', { clientKey: k(), day: D, category: 'Nhập hàng', amount: 80_000, method: 'cash' });
    const sh = (await c.ok<{ shift: ShiftDto }>('GET', '/shifts/current')).shift;
    expect(sh.expenses).toBe(80_000);
    expect(sh.expectedCash).toBe(500_000 + 100_000 - 80_000);
    const cashier = await addUser('cashier', 'thungan');
    const r = await cashier.req('POST', '/expenses', { clientKey: k(), day: D, category: 'Khác', amount: 10_000, method: 'cash' });
    expect(r.json().code).toBe('NO_SHIFT');
    const waiter = await addUser('waiter', 'phucvu');
    expect((await waiter.req('POST', '/expenses', { clientKey: k(), day: D, category: 'Khác', amount: 10_000, method: 'transfer' })).statusCode).toBe(403);
  });
});
