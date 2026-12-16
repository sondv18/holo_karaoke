// SPDX-License-Identifier: GPL-3.0-or-later
// Migration chỉ THÊM MỚI, không sửa migration đã phát hành. Thời gian lưu mili-giây UTC.
// Mô hình (giữ tên bảng của khuôn HOLO Bida: dining_tables = PHÒNG, table_types = loại phòng):
// phòng (areas, table_types, rate_plans, dining_tables) — PHIÊN TÍNH GIỜ (dining_sessions,
// play_segments, play_pauses, time_adjustments) — gọi đồ (order_rounds, order_items, kitchen_item_events)
// — tiền (payments, invoices, shifts) — hội viên (members). Xem docs/02-dac-ta.md.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: `
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','cashier','waiter','bar')),
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  meta_json TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_log(created_at);
`,
  },
  {
    // Khu vực, bảng giá giờ, loại bàn, bàn. Trạng thái bàn suy ra từ phiên; locked / needs_cleaning lưu trên bàn.
    name: '0002_venue',
    sql: `
CREATE TABLE areas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Bảng giá: giá thường + các khung giờ (bands_json) + làm tròn, tối thiểu, chính sách tạm dừng.
CREATE TABLE rate_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  base_price_per_hour INTEGER NOT NULL DEFAULT 0,
  bands_json TEXT NOT NULL DEFAULT '[]',
  rounding_minutes INTEGER NOT NULL DEFAULT 1,
  rounding_mode TEXT NOT NULL DEFAULT 'up' CHECK (rounding_mode IN ('up','nearest','down')),
  min_minutes INTEGER NOT NULL DEFAULT 0,
  grace_minutes INTEGER NOT NULL DEFAULT 0,
  pause_policy TEXT NOT NULL DEFAULT 'none' CHECK (pause_policy IN ('none','free','limited')),
  max_pause_minutes INTEGER NOT NULL DEFAULT 0,
  amount_round INTEGER NOT NULL DEFAULT 1000,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE table_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rate_plan_id TEXT NOT NULL REFERENCES rate_plans(id),
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE dining_tables (
  id TEXT PRIMARY KEY,
  area_id TEXT NOT NULL REFERENCES areas(id),
  type_id TEXT NOT NULL REFERENCES table_types(id),
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  locked INTEGER NOT NULL DEFAULT 0,
  needs_cleaning INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_tables_area ON dining_tables(area_id, sort);
`,
  },
  {
    // Thực đơn: đồ uống, đồ ăn, trái cây, thuê thêm (micro, loa…). Giá là số nguyên đồng.
    name: '0003_menu',
    sql: `
CREATE TABLE menu_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES menu_categories(id),
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'drink' CHECK (kind IN ('drink','food','fruit','rental','other')),
  unit TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  station TEXT NOT NULL DEFAULT 'quay',
  no_cook INTEGER NOT NULL DEFAULT 0,
  available INTEGER NOT NULL DEFAULT 1,
  prep_minutes INTEGER NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_menu_items_cat ON menu_items(category_id, sort);

CREATE TABLE menu_item_options (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_menu_opts_item ON menu_item_options(item_id, sort);

CREATE TABLE members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  time_discount_pct INTEGER NOT NULL DEFAULT 0,
  item_discount_pct INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_members_phone ON members(phone);
`,
  },
  {
    // PHIÊN TÍNH GIỜ: phiên chơi (dining_sessions) gồm các ĐOẠN (play_segments) — mỗi đoạn là thời gian
    // chơi liên tục trên MỘT bàn với bảng giá đã CHỐT lúc bắt đầu đoạn (plan_json). Đổi bàn / tạm dừng
    // kết thúc đoạn hiện tại; chơi tiếp mở đoạn mới. Đồng hồ = các mốc đã lưu, không đếm trong bộ nhớ,
    // nên máy chủ khởi động lại hay mất mạng vẫn khôi phục đúng (BR-T08/BR-T09).
    name: '0004_sessions',
    sql: `
CREATE TABLE dining_sessions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  client_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paying','closed')),
  timer_state TEXT NOT NULL DEFAULT 'running' CHECK (timer_state IN ('running','paused','stopped')),
  guests INTEGER NOT NULL DEFAULT 0,
  member_id TEXT REFERENCES members(id),
  note TEXT NOT NULL DEFAULT '',
  opened_by TEXT,
  opened_at INTEGER NOT NULL,
  closed_by TEXT,
  closed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_status ON dining_sessions(status, opened_at);

-- Bàn hiện tại của phiên (đúng một dòng khi phiên mở).
CREATE TABLE session_tables (
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  PRIMARY KEY (session_id, table_id)
);
CREATE INDEX idx_session_tables_table ON session_tables(table_id);

CREATE TABLE play_segments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  table_name TEXT NOT NULL,
  type_name TEXT NOT NULL DEFAULT '',
  plan_json TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  end_reason TEXT NOT NULL DEFAULT '' CHECK (end_reason IN ('','pause','move','stop')),
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_segments_session ON play_segments(session_id, started_at);
-- Chống mở trùng ở tầng dữ liệu: mỗi bàn tối đa MỘT đoạn đang chạy (BR-T01).
CREATE UNIQUE INDEX uq_segments_running_table ON play_segments(table_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX uq_segments_running_session ON play_segments(session_id) WHERE ended_at IS NULL;

CREATE TABLE play_pauses (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_pauses_session ON play_pauses(session_id, started_at);

-- Chỉnh giờ: giữ giá trị cũ, mới, lý do, người, lúc (BR-T10).
CREATE TABLE time_adjustments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  segment_id TEXT NOT NULL REFERENCES play_segments(id) ON DELETE CASCADE,
  field TEXT NOT NULL CHECK (field IN ('start','end')),
  old_value INTEGER,
  new_value INTEGER NOT NULL,
  reason TEXT NOT NULL,
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_time_adj_session ON time_adjustments(session_id);

CREATE TABLE order_rounds (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  round_no INTEGER NOT NULL,
  client_key TEXT NOT NULL UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_rounds_session ON order_rounds(session_id, round_no);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES order_rounds(id),
  item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'drink',
  unit_price INTEGER NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  options_price INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  station TEXT NOT NULL DEFAULT 'quay',
  no_cook INTEGER NOT NULL DEFAULT 0,
  done_qty INTEGER NOT NULL DEFAULT 0,
  served_qty INTEGER NOT NULL DEFAULT 0,
  void_qty INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_order_items_session ON order_items(session_id);
CREATE INDEX idx_order_items_round ON order_items(round_id);

CREATE TABLE kitchen_item_events (
  id TEXT PRIMARY KEY,
  order_item_id TEXT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('done','serve','void','undo_done')),
  qty INTEGER NOT NULL,
  station TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_kitchen_events_item ON kitchen_item_events(order_item_id, created_at);
`,
  },
  {
    // Tiền: ca thu ngân, hóa đơn (bán + chứng từ điều chỉnh liên kết), các khoản thu/chi (cọc, thanh toán,
    // tiền thối/hoàn cọc, điều chỉnh) — mọi khoản gắn ca để đối soát cuối ca (BR-C..).
    name: '0005_money',
    sql: `
CREATE TABLE shifts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opening_cash INTEGER NOT NULL DEFAULT 0,
  counted_cash INTEGER,
  expected_cash INTEGER,
  note TEXT NOT NULL DEFAULT '',
  opened_at INTEGER NOT NULL,
  closed_at INTEGER,
  closed_by TEXT
);
CREATE UNIQUE INDEX uq_shift_open_user ON shifts(user_id) WHERE status = 'open';

CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale','adjust')),
  ref_invoice_id TEXT REFERENCES invoices(id),
  session_id TEXT REFERENCES dining_sessions(id),
  client_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','void')),
  bill_json TEXT,
  table_name TEXT NOT NULL DEFAULT '',
  member_name TEXT NOT NULL DEFAULT '',
  play_ms INTEGER NOT NULL DEFAULT 0,
  time_amount INTEGER NOT NULL DEFAULT 0,
  items_amount INTEGER NOT NULL DEFAULT 0,
  rental_amount INTEGER NOT NULL DEFAULT 0,
  member_discount INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT NOT NULL DEFAULT '',
  deposit_applied INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  shift_id TEXT REFERENCES shifts(id),
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_invoices_time ON invoices(created_at);
CREATE INDEX idx_invoices_session ON invoices(session_id);
CREATE INDEX idx_invoices_ref ON invoices(ref_invoice_id);

-- amount có dấu: thu vào dương, chi ra (thối tiền, hoàn cọc, điều chỉnh giảm) âm.
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('deposit','payment','refund','adjust')),
  session_id TEXT REFERENCES dining_sessions(id),
  invoice_id TEXT REFERENCES invoices(id),
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card')),
  amount INTEGER NOT NULL,
  payer TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  client_key TEXT UNIQUE,
  shift_id TEXT REFERENCES shifts(id),
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_payments_session ON payments(session_id);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);
CREATE INDEX idx_payments_shift ON payments(shift_id);
`,
  },
  {
    // KARAOKE: sức chứa + đồ dùng phòng, phụ thu (khuya / lễ / quá người) trên bảng giá, giờ hẹn kết thúc
    // của phiên, đặt phòng trước, kiểm kê khi dọn, hư hỏng, yêu cầu duyệt (chỉnh giờ / hủy món), chi phí.
    name: '0006_karaoke',
    sql: `
ALTER TABLE dining_tables ADD COLUMN capacity INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dining_tables ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]';

ALTER TABLE rate_plans ADD COLUMN late_percent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rate_plans ADD COLUMN late_start_min INTEGER NOT NULL DEFAULT 1320;
ALTER TABLE rate_plans ADD COLUMN late_end_min INTEGER NOT NULL DEFAULT 360;
ALTER TABLE rate_plans ADD COLUMN holiday_percent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rate_plans ADD COLUMN extra_guest_per_hour INTEGER NOT NULL DEFAULT 0;

ALTER TABLE dining_sessions ADD COLUMN planned_end_at INTEGER;
ALTER TABLE dining_sessions ADD COLUMN booking_id TEXT;

ALTER TABLE invoices ADD COLUMN surcharge_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN damage_amount INTEGER NOT NULL DEFAULT 0;

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  client_key TEXT UNIQUE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  guests INTEGER NOT NULL DEFAULT 0,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','checked_in','cancelled','no_show')),
  note TEXT NOT NULL DEFAULT '',
  cancel_reason TEXT NOT NULL DEFAULT '',
  session_id TEXT REFERENCES dining_sessions(id),
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_bookings_table ON bookings(table_id, start_at);
CREATE INDEX idx_bookings_time ON bookings(start_at);

-- Kiểm kê đồ dùng khi dọn phòng (trước khi mở lại).
CREATE TABLE room_checks (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  session_id TEXT REFERENCES dining_sessions(id),
  checks_json TEXT NOT NULL DEFAULT '[]',
  problems INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_room_checks_table ON room_checks(table_id, created_at);

-- Hư hỏng / mất đồ: ghi trong phiên (charge > 0 cộng vào hóa đơn) hoặc lúc kiểm kê (chỉ ghi nhận).
CREATE TABLE damages (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  table_name TEXT NOT NULL DEFAULT '',
  session_id TEXT REFERENCES dining_sessions(id),
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  charge INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'session' CHECK (source IN ('session','check')),
  client_key TEXT UNIQUE,
  user_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_damages_session ON damages(session_id);
CREATE INDEX idx_damages_time ON damages(created_at);

-- Yêu cầu duyệt: người không đủ quyền gửi yêu cầu chỉnh giờ / hủy món; người có quyền duyệt mới thực hiện.
CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('time.adjust','order.void')),
  session_id TEXT NOT NULL REFERENCES dining_sessions(id),
  payload_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  client_key TEXT UNIQUE,
  requested_by TEXT,
  requested_at INTEGER NOT NULL,
  decided_by TEXT,
  decided_at INTEGER,
  decide_note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_approvals_status ON approvals(status, requested_at);
CREATE INDEX idx_approvals_session ON approvals(session_id);

-- Chi phí: chi tiền mặt trong ca được trừ khi đối soát cuối ca. Không xóa, hủy có lý do.
CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  category TEXT NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card')),
  note TEXT NOT NULL DEFAULT '',
  shift_id TEXT REFERENCES shifts(id),
  client_key TEXT UNIQUE,
  user_id TEXT,
  voided_at INTEGER,
  voided_by TEXT,
  void_reason TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_expenses_day ON expenses(day);
CREATE INDEX idx_expenses_shift ON expenses(shift_id);
`,
  },
];
