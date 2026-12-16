// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để dùng thử: khu vực, bảng giá phòng thường / VIP / party (giờ vàng, giờ khuya, cuối tuần,
// phụ thu lễ và quá người), loại phòng, phòng (sức chứa, đồ dùng), thực đơn đồ uống / trái cây, hội viên.
// Chỉ chủ quán tạo được và chỉ khi quán CHƯA có phòng nào (không ghi đè dữ liệu thật).
import type { Actor, AppContext } from '../core/context.ts';
import { conflict } from '../core/errors.ts';
import { requirePerm } from './perm.ts';
import { saveArea, savePlan, saveTable, saveType } from './venue.ts';
import { saveCategory, saveItem } from './menu.ts';
import { saveMember } from './members.ts';

const H = (h: number) => h * 60;

export function seedDemo(ctx: AppContext, actor: Actor): { tables: number } {
  requirePerm(actor, 'settings.manage');
  if (ctx.db.get('SELECT 1 FROM dining_tables LIMIT 1')) throw conflict('HAS_DATA', 'Quán đã có phòng, không tạo dữ liệu mẫu');
  return ctx.db.tx(() => {
    const t1 = saveArea(ctx, actor, null, { name: 'Tầng 1', sort: 1, active: true });
    const t2 = saveArea(ctx, actor, null, { name: 'Tầng 2 · VIP', sort: 2, active: true });
    const common = {
      roundingMinutes: 15,
      roundingMode: 'up' as const,
      minMinutes: 60,
      graceMinutes: 5,
      amountRound: 1000,
      pausePolicy: 'none' as const,
      maxPauseMinutes: 0,
      latePercent: 20,
      lateStartMin: H(23),
      lateEndMin: H(6),
      holidayPercent: 30,
      active: true,
    };
    const weekend = 1 | 64; // CN + T7
    const std = savePlan(ctx, actor, null, {
      ...common,
      name: 'Phòng thường',
      basePricePerHour: 120_000,
      extraGuestPerHour: 15_000,
      bands: [
        { label: 'Giờ vàng', days: 62, startMin: H(9), endMin: H(17), pricePerHour: 90_000, peak: false },
        { label: 'Cuối tuần', days: weekend, startMin: H(17), endMin: H(24), pricePerHour: 150_000, peak: true },
      ],
    });
    const vipPlan = savePlan(ctx, actor, null, {
      ...common,
      name: 'Phòng VIP',
      basePricePerHour: 220_000,
      extraGuestPerHour: 25_000,
      bands: [
        { label: 'Giờ vàng', days: 62, startMin: H(9), endMin: H(17), pricePerHour: 170_000, peak: false },
        { label: 'Cuối tuần', days: weekend, startMin: H(17), endMin: H(24), pricePerHour: 280_000, peak: true },
      ],
    });
    const party = savePlan(ctx, actor, null, {
      ...common,
      name: 'Phòng party',
      basePricePerHour: 400_000,
      extraGuestPerHour: 30_000,
      minMinutes: 120,
      bands: [{ label: 'Cuối tuần', days: weekend, startMin: H(17), endMin: H(24), pricePerHour: 500_000, peak: true }],
    });
    const tStd = saveType(ctx, actor, null, { name: 'Thường', ratePlanId: std.id, sort: 1, active: true });
    const tVip = saveType(ctx, actor, null, { name: 'VIP', ratePlanId: vipPlan.id, sort: 2, active: true });
    const tParty = saveType(ctx, actor, null, { name: 'Party', ratePlanId: party.id, sort: 3, active: true });
    const kit = (mics: number) => [
      { name: 'Micro không dây', qty: mics },
      { name: 'Điều khiển', qty: 1 },
      { name: 'Máy tính bảng chọn bài', qty: 1 },
    ];
    const rooms: [string, string, string, number, number][] = [];
    for (let i = 1; i <= 6; i++) rooms.push([t1.id, tStd.id, `P${100 + i}`, 8, i]);
    for (let i = 1; i <= 3; i++) rooms.push([t2.id, tVip.id, `VIP ${i}`, 12, 10 + i]);
    rooms.push([t2.id, tParty.id, 'Party 1', 25, 20]);
    for (const [areaId, typeId, name, capacity, sort] of rooms)
      saveTable(ctx, actor, null, { areaId, typeId, name, capacity, items: kit(capacity >= 20 ? 4 : 2), sort, active: true });
    const n = rooms.length;

    const drink = saveCategory(ctx, actor, null, { name: 'Đồ uống', sort: 1, active: true });
    const fruit = saveCategory(ctx, actor, null, { name: 'Trái cây', sort: 2, active: true });
    const snack = saveCategory(ctx, actor, null, { name: 'Đồ ăn vặt', sort: 3, active: true });
    const extra = saveCategory(ctx, actor, null, { name: 'Thuê thêm', sort: 4, active: true });
    const item = (categoryId: string, name: string, kind: 'drink' | 'food' | 'fruit' | 'rental', price: number, noCook: boolean, station = 'quay', unit = '') =>
      saveItem(ctx, actor, null, { categoryId, name, kind, unit, price, station, noCook, available: true, prepMinutes: 0, imageUrl: '', note: '', sort: 0, active: true, options: [] });
    item(drink.id, 'Nước suối', 'drink', 15_000, true, 'quay', 'chai');
    item(drink.id, 'Coca-Cola', 'drink', 20_000, true, 'quay', 'lon');
    item(drink.id, 'Bia Tiger', 'drink', 30_000, true, 'quay', 'lon');
    item(drink.id, 'Bia Heineken (thùng 24)', 'drink', 620_000, true, 'quay', 'thùng');
    item(drink.id, 'Trà đào', 'drink', 35_000, false);
    item(fruit.id, 'Đĩa trái cây nhỏ', 'fruit', 120_000, false, 'bep', 'đĩa');
    item(fruit.id, 'Đĩa trái cây lớn', 'fruit', 200_000, false, 'bep', 'đĩa');
    item(snack.id, 'Khô bò', 'food', 80_000, true, 'quay', 'đĩa');
    item(snack.id, 'Hạt dưa', 'food', 25_000, true, 'quay', 'đĩa');
    item(snack.id, 'Mì xào bò', 'food', 60_000, false, 'bep');
    item(extra.id, 'Thuê thêm micro', 'rental', 30_000, true, 'quay', 'cái');
    saveMember(ctx, actor, null, { name: 'Anh Minh (thẻ vàng)', phone: '0900000001', code: 'HV001', timeDiscountPct: 10, itemDiscountPct: 5, note: '', active: true });
    saveMember(ctx, actor, null, { name: 'Chị Lan', phone: '0900000002', code: 'HV002', timeDiscountPct: 5, itemDiscountPct: 0, note: '', active: true });
    ctx.audit(actor, 'demo.seed', null, null, { tables: n });
    return { tables: n };
  });
}
