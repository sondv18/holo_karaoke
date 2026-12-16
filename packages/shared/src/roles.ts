// SPDX-License-Identifier: GPL-3.0-or-later
// Vai trò và quyền trong quán karaoke (docs/02-dac-ta.md mục 9 Phân quyền).

export type SystemRole = 'owner' | 'manager' | 'cashier' | 'waiter' | 'bar';
export const SYSTEM_ROLES: SystemRole[] = ['owner', 'manager', 'cashier', 'waiter', 'bar'];

export const ROLE_LABELS: Record<SystemRole, string> = {
  owner: 'Chủ quán',
  manager: 'Quản lý',
  cashier: 'Thu ngân',
  waiter: 'Phục vụ',
  bar: 'Quầy bar / bếp',
};

/** Quyền trong quán karaoke. Giao diện ẩn/hiện theo quyền; máy chủ luôn kiểm lại. */
export type Permission =
  | 'table.view' // xem sơ đồ phòng, đồng hồ
  | 'table.manage' // mở phòng, dừng giờ, hát tiếp, chuyển phòng, thêm giờ, ghi hư hỏng
  | 'booking.manage' // đặt phòng trước, nhận khách đặt, hủy đặt
  | 'time.pause' // tạm dừng / tiếp tục đồng hồ (theo chính sách bảng giá)
  | 'time.adjust' // chỉnh giờ bắt đầu / kết thúc (bắt buộc lý do)
  | 'order.create' // gọi đồ uống, trái cây, thuê thêm
  | 'order.edit' // sửa số lượng, hủy món chưa làm
  | 'order.void' // hủy món đã làm
  | 'order.price' // giảm giá trên hóa đơn
  | 'bar.view' // màn quầy
  | 'bar.update' // đánh dấu làm xong
  | 'serve.confirm' // xác nhận mang vào phòng
  | 'payment.process' // thu cọc, thanh toán, in hóa đơn
  | 'invoice.adjust' // chứng từ điều chỉnh cho hóa đơn đã chốt
  | 'shift.own' // mở / đóng ca của mình
  | 'shift.all' // xem / đóng ca mọi thu ngân
  | 'clean.confirm' // kiểm kê đồ dùng + xác nhận dọn phòng
  | 'expense.manage' // ghi chi phí
  | 'expense.void' // hủy phiếu chi (bắt buộc lý do)
  | 'member.manage' // hội viên
  | 'report.view' // báo cáo, xuất Excel
  | 'audit.view' // nhật ký thao tác
  | 'menu.manage' // thực đơn, đồ thuê thêm
  | 'venue.manage' // khu vực, loại phòng, phòng, bảng giá, phụ thu
  | 'backup.manage' // sao lưu
  | 'settings.manage' // cài đặt quán
  | 'users.manage'; // tài khoản đăng nhập

const ALL: Permission[] = [
  'table.view',
  'table.manage',
  'booking.manage',
  'time.pause',
  'time.adjust',
  'order.create',
  'order.edit',
  'order.void',
  'order.price',
  'bar.view',
  'bar.update',
  'serve.confirm',
  'payment.process',
  'invoice.adjust',
  'shift.own',
  'shift.all',
  'clean.confirm',
  'expense.manage',
  'expense.void',
  'member.manage',
  'report.view',
  'audit.view',
  'menu.manage',
  'venue.manage',
  'backup.manage',
  'settings.manage',
  'users.manage',
];

const MATRIX: Record<SystemRole, Permission[]> = {
  owner: ALL,
  manager: ALL.filter((p) => p !== 'settings.manage' && p !== 'users.manage' && p !== 'backup.manage'),
  cashier: ['table.view', 'table.manage', 'booking.manage', 'time.pause', 'order.create', 'order.edit', 'order.price', 'serve.confirm', 'payment.process', 'shift.own', 'clean.confirm', 'expense.manage', 'member.manage'],
  waiter: ['table.view', 'table.manage', 'booking.manage', 'time.pause', 'order.create', 'order.edit', 'serve.confirm', 'clean.confirm'],
  bar: ['bar.view', 'bar.update', 'serve.confirm'],
};

export function roleCan(role: SystemRole, p: Permission): boolean {
  return MATRIX[role]?.includes(p) ?? false;
}

export function permissionsOf(role: SystemRole): Permission[] {
  return [...(MATRIX[role] ?? [])];
}

export const isOwner = (r: SystemRole) => r === 'owner';
