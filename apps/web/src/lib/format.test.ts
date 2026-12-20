// SPDX-License-Identifier: GPL-3.0-or-later
// Định dạng tiền / số: không hiện "-0 ₫" khi số bằng 0 mang dấu âm (vd. chênh lệch ca, giảm giá trừ về 0).
import { describe, expect, it } from 'vitest';
import { fmtNum, fmtVnd } from './format.ts';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('fmtVnd / fmtNum', () => {
  it('-0 và số âm nhỏ hơn nửa đồng hiện là 0', () => {
    expect(plain(fmtVnd(-0))).toBe('0 ₫');
    expect(plain(fmtVnd(-0.4))).toBe('0 ₫');
    expect(fmtNum(-0)).toBe('0');
    expect(fmtNum(-0.0001)).toBe('0');
    expect(fmtNum(0.5)).toBe('0,5');
  });
  it('số âm thật vẫn giữ dấu', () => {
    expect(plain(fmtVnd(-10_000))).toBe('-10.000 ₫');
    expect(plain(fmtVnd(70_000))).toBe('70.000 ₫');
    expect(fmtNum(-3)).toBe('-3');
  });
});
