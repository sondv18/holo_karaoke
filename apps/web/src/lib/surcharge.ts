// SPDX-License-Identifier: GPL-3.0-or-later
import { fmtDuration, type SurchargeLine } from '@karaoke/shared';
import { t } from './i18n.ts';
import { fmtVnd } from './format.ts';

/** Mô tả một khoản phụ thu (BR-S01..S03). */
export function surchargeText(x: SurchargeLine): string {
  if (x.kind === 'late') return t('Phụ thu giờ khuya {p}% × {v}', { p: x.rate, v: fmtVnd(x.base) });
  if (x.kind === 'holiday') return t('Phụ thu lễ {p}% × {v}', { p: x.rate, v: fmtVnd(x.base) });
  return t('Phụ thu quá {n} người × {v}/giờ × {h}', { n: x.base, v: fmtVnd(x.rate), h: fmtDuration(x.billedMs, false) });
}
