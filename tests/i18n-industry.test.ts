// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh không còn câu của khuôn khác (HOLO Salon: thợ, xoay tua, phiếu; HOLO Bida: bàn, cơ)
// và mỗi câu trong từ điển đều được dùng ở mã nguồn (câu thừa dễ mang chữ của ngành khác).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN } from '../packages/shared/src/i18n/en.ts';

const root = path.resolve(import.meta.dirname, '..');
const files: string[] = [];
const walk = (d: string) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name) && !p.endsWith(path.join('i18n', 'en.ts'))) files.push(p);
  }
};
for (const d of ['apps/web/src', 'apps/server/src', 'packages/shared/src']) walk(path.join(root, d));
const src = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n').replace(/\\'/g, "'");

describe('từ điển tiếng Anh', () => {
  it('không có chữ của ngành khác', () => {
    const bad = Object.entries(EN).filter(([k, v]) => /\bthợ\b|xoay tua|cắt tóc|quán tóc|bida|\bbàn\b|barber|salon|haircut|billiard|\bcue\b|\btables?\b/i.test(`${k} ${v}`));
    expect(bad).toEqual([]);
  });
  it('mọi câu đều được dùng trong mã nguồn', () => {
    expect(Object.keys(EN).filter((k) => !src.includes(k))).toEqual([]);
  });
});
