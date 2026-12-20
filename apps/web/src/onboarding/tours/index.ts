// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Karaoke. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
// Quyền (perms) lấy theo menu ở components/Layout.tsx và ROLE_PERMISSIONS ở packages/shared/src/roles.ts.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

/** Chào mừng cho chủ quán / quản lý: mở ở Tổng quan (có checklist). */
const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Karaoke',
  screen: 'Tổng quan',
  summary: 'Làm quen menu, ngôn ngữ và danh sách việc cần làm.',
  routes: ['/dashboard'],
  perms: ['report.view'],
  steps: [
    {
      // Chỉ vào tiêu đề Tổng quan (không dùng hộp giữa màn hình): bộ chạy chờ màn Tổng quan vẽ xong rồi mới đếm bước,
      // bấm ❓ ngay lúc màn đang tải thì danh sách việc cần làm vẫn được tính, tổng "Bước x/y" không đổi.
      target: 'dash-header',
      route: '/dashboard',
      side: 'bottom',
      title: 'Chào mừng đến HOLO Karaoke',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính của quán, theo đúng thứ tự làm việc: cài đặt, phòng và giá giờ, đồ uống, mở phòng, thanh toán, báo cáo. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Sơ đồ phòng, đặt phòng, quầy bar, ca thu ngân, báo cáo... Mỗi nhân viên chỉ thấy các màn mà vai trò của mình được dùng.',
      side: 'right',
    },
    {
      target: 'lang-switch',
      optional: true,
      title: 'Tiếng Việt / English',
      body: 'Đổi ngôn ngữ giao diện ngay tại đây. Lưu riêng trên từng máy.',
      side: 'top',
    },
    {
      target: 'onb-checklist',
      route: '/dashboard',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của quán). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

/**
 * Chào mừng cho nhân viên (không có Tổng quan). Mở ở trang Hướng dẫn, không gắn màn làm việc: nếu gắn /map hay /kitchen
 * thì nút ❓ "Từ màn này đến hết" ở các màn đó sẽ bắt đầu từ màn chào thay vì từ màn đang xem.
 */
function staffWelcome(id: string, roles: string[]): TourDef {
  return {
    id,
    title: 'Bắt đầu làm việc',
    screen: 'Bắt đầu',
    summary: 'Làm quen menu và nút trợ giúp.',
    roles,
    routes: ['/guide'],
    steps: [
      {
        title: 'Chào mừng đến HOLO Karaoke',
        body: 'Hướng dẫn ngắn đi qua các màn bạn dùng hằng ngày. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại bất cứ lúc nào ở mục Hướng dẫn.',
      },
      {
        target: ['nav-main', 'nav-mobile-menu'],
        title: 'Menu của bạn',
        body: 'Chỉ có các màn vai trò của bạn được dùng. Quản lý duyệt các thao tác như hủy món đã làm, chỉnh giờ.',
        side: 'right',
      },
      {
        target: 'onb-help',
        title: 'Cần trợ giúp?',
        body: 'Nút ❓ ở góc màn hình mở hướng dẫn của màn đang xem.',
        side: 'left',
      },
    ],
  };
}
/** Thu ngân, phục vụ. */
const welcomeFloor = staffWelcome('welcome-floor', ['cashier', 'waiter']);
/** Quầy bar / bếp. */
const welcomeBar = staffWelcome('welcome-bar', ['bar']);

const shopInfo: TourDef = {
  id: 'shop-info',
  title: 'Thông tin quán',
  screen: 'Cài đặt quán',
  summary: 'Tên, địa chỉ, số điện thoại, giờ mở cửa, ngày lễ, tài khoản nhận chuyển khoản.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-shop',
      route: '/settings',
      title: 'Thông tin quán',
      body: 'Điền tên, địa chỉ, số điện thoại. Các thông tin này hiện trên giao diện và in trên hóa đơn.',
      side: 'bottom',
    },
    {
      target: 'settings-ops',
      optional: true,
      title: 'Vận hành',
      body: 'Giờ mở cửa, giờ đóng cửa, thời gian giữ phòng cho khách đặt trước và các ngày lễ (để tính phụ thu ngày lễ).',
      side: 'top',
    },
    {
      target: 'settings-bank',
      optional: true,
      title: 'Tài khoản nhận chuyển khoản',
      body: 'Điền ngân hàng và số tài khoản để hóa đơn hiện mã VietQR: khách quét là chuyển đúng số tiền.',
      side: 'top',
    },
    {
      target: 'settings-save',
      title: 'Lưu thay đổi',
      body: 'Bấm "Lưu thay đổi" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.',
      side: 'bottom',
    },
  ],
};

const venue: TourDef = {
  id: 'venue',
  title: 'Phòng và bảng giá giờ',
  screen: 'Phòng & bảng giá',
  summary: 'Khai báo khu vực, loại phòng, phòng hát và bảng giá giờ (giờ vàng, khuya, phụ thu).',
  routes: ['/venue'],
  perms: ['venue.manage'],
  steps: [
    {
      target: 'venue-tabs',
      route: '/venue',
      title: 'Phòng, loại phòng, bảng giá, khu vực',
      body: 'Làm theo thứ tự: khu vực (Tầng 1, Tầng 2...), bảng giá giờ (giá thường, khung giờ vàng, làm tròn, tối thiểu, phụ thu khuya / lễ / quá người), loại phòng (Thường, VIP, Party) rồi tới phòng.',
      side: 'bottom',
    },
    {
      target: 'venue-rooms',
      optional: true,
      title: 'Danh sách phòng',
      body: 'Bấm "+ Thêm phòng": chọn khu vực, loại phòng, sức chứa và đồ dùng trong phòng (micro, điều khiển...) để kiểm kê khi dọn.',
      side: 'top',
    },
  ],
};

const menu: TourDef = {
  id: 'menu',
  title: 'Đồ uống và dịch vụ',
  screen: 'Thực đơn',
  summary: 'Nhóm món, đồ uống, trái cây, đồ ăn vặt, đồ cho thuê thêm.',
  routes: ['/menu'],
  perms: ['menu.manage'],
  steps: [
    {
      target: 'menu-tabs',
      route: '/menu',
      title: 'Món và nhóm món',
      body: 'Tạo nhóm trước (Đồ uống, Trái cây, Đồ ăn vặt, Thuê thêm), rồi thêm món vào từng nhóm.',
      side: 'bottom',
    },
    {
      target: 'menu-items',
      optional: true,
      title: 'Danh sách món',
      body: 'Bấm "+ Thêm món": tên, đơn vị (lon, thùng, đĩa, lượt), giá và quầy làm món. Món tạm hết thì tắt, không cần xóa.',
      side: 'top',
    },
  ],
};

const map: TourDef = {
  id: 'map',
  title: 'Sơ đồ phòng và mở phòng',
  screen: 'Sơ đồ phòng',
  summary: 'Trạng thái từng phòng, mở phòng tính giờ, gọi đồ, dọn phòng.',
  routes: ['/map'],
  perms: ['table.view'],
  steps: [
    {
      target: 'map-header',
      route: '/map',
      title: 'Trạng thái phòng',
      body: 'Màu ô phòng: trống, đang hát, tạm dừng, chờ thanh toán, chờ dọn. Mọi máy thấy cùng một đồng hồ theo giờ máy chủ, mất mạng vẫn không mất giờ.',
      side: 'bottom',
    },
    {
      // Ô phòng chỉ có sau khi sơ đồ tải xong; khung map-rooms có ngay từ lúc vào màn (bấm ❓ lúc đang tải không mất bước)
      target: ['map-room-free', 'map-rooms'],
      optional: true,
      title: 'Mở phòng tính giờ',
      body: 'Bấm vào phòng trống, nhập số khách, chọn định hát (tự do hoặc số giờ) và hội viên nếu có, rồi "Mở phòng & bắt đầu tính giờ". Phòng có khách đặt trước, máy nhắc giờ khách tới.',
      side: 'bottom',
    },
    {
      target: ['map-room-busy', 'map-rooms'],
      optional: true,
      title: 'Phòng đang hát',
      body: 'Bấm vào phòng đang hát để gọi đồ, thêm giờ, chuyển phòng, ghi hư hỏng, thu cọc và thanh toán. Còn ít phút hoặc quá giờ hẹn thì ô phòng đổi màu chữ.',
      side: 'bottom',
    },
    {
      target: 'map-rooms',
      optional: true,
      title: 'Dọn phòng sau khi khách về',
      body: 'Thanh toán xong, phòng chuyển sang chờ dọn. Bấm "Kiểm kê & dọn" để đếm micro, điều khiển; thiếu hoặc hỏng thì tự ghi biên bản hư hỏng.',
      side: 'top',
    },
  ],
};

const bookings: TourDef = {
  id: 'bookings',
  title: 'Đặt phòng trước',
  screen: 'Đặt phòng',
  summary: 'Nhận đặt phòng qua điện thoại, chặn trùng lịch, nhận khách khi tới.',
  routes: ['/bookings'],
  perms: ['booking.manage'],
  steps: [
    {
      target: 'bookings-new',
      route: '/bookings',
      title: 'Đặt phòng mới',
      body: 'Chọn phòng, tên khách, số điện thoại, giờ đến và giờ về. Máy chặn nếu trùng giờ với lượt đặt hoặc khách đang hát.',
      side: 'bottom',
    },
    {
      target: 'bookings-list',
      title: 'Danh sách đặt phòng',
      body: 'Xem theo ngày, lọc theo trạng thái. Khách tới bấm "Nhận khách" là mở phòng và bắt đầu tính giờ; khách không tới thì bấm "Không tới".',
      side: 'top',
    },
  ],
};

const kitchen: TourDef = {
  id: 'kitchen',
  title: 'Quầy bar / bếp',
  screen: 'Quầy bar',
  summary: 'Nhận món phòng gọi, làm xong báo ra đồ.',
  routes: ['/kitchen'],
  perms: ['bar.view'],
  steps: [
    {
      target: 'kitchen-view',
      route: '/kitchen',
      title: 'Món chờ làm',
      body: 'Xem theo món (gom cùng món của nhiều phòng) hoặc theo phòng. Bấm "Xong" khi làm xong, hoặc "Ra 1" nếu ra từng phần.',
      side: 'bottom',
    },
  ],
};

const serving: TourDef = {
  id: 'serving',
  title: 'Ra đồ',
  screen: 'Ra đồ',
  summary: 'Mang đồ quầy đã làm xong vào đúng phòng.',
  routes: ['/serving'],
  perms: ['serve.confirm'],
  steps: [
    {
      target: 'serving-header',
      route: '/serving',
      title: 'Món sẵn sàng mang ra',
      body: 'Quầy làm xong món nào, món đó hiện ở đây kèm tên phòng. Mang vào phòng rồi bấm "Đã mang ra".',
      side: 'bottom',
    },
    {
      target: 'serving-list',
      optional: true,
      title: 'Danh sách theo phòng',
      body: 'Mỗi thẻ là một món của một phòng, có số lượng sẵn sàng.',
      side: 'top',
    },
  ],
};

const shifts: TourDef = {
  id: 'shifts',
  title: 'Ca thu ngân',
  screen: 'Ca thu ngân',
  summary: 'Mở ca với tiền đầu ca, đóng ca và đối soát tiền mặt.',
  routes: ['/shifts'],
  perms: ['shift.own'],
  steps: [
    {
      target: 'shifts-mine',
      route: '/shifts',
      title: 'Ca của tôi',
      body: 'Đầu ca nhập tiền mặt trong két rồi bấm "Mở ca". Cuối ca bấm "Đóng ca & đối soát", đếm tiền mặt: máy so với số phải có và ghi chênh lệch.',
      side: 'bottom',
    },
    {
      target: 'shifts-history',
      optional: true,
      title: 'Lịch sử ca',
      body: 'Xem các ca đã đóng: tiền mặt, chuyển khoản, thẻ, chênh lệch. Quản lý đóng hộ được ca của thu ngân khác.',
      side: 'top',
    },
  ],
};

const invoices: TourDef = {
  id: 'invoices',
  title: 'Thanh toán và hóa đơn',
  screen: 'Thanh toán',
  summary: 'Thanh toán từ phiên hát, xem lại và điều chỉnh hóa đơn.',
  routes: ['/invoices'],
  perms: ['payment.process'],
  steps: [
    {
      route: '/invoices',
      title: 'Thanh toán một phòng',
      body: 'Ở Sơ đồ phòng, bấm vào phòng đang hát rồi "Thanh toán": máy tính tiền giờ theo bảng giá, phụ thu, tiền đồ, trừ cọc. Thu tiền mặt, chuyển khoản (mã VietQR) hoặc thẻ, chia tiền cho nhóm, in hóa đơn.',
    },
    {
      target: 'invoices-filter',
      title: 'Tìm hóa đơn',
      body: 'Tìm theo mã, phòng, hội viên hoặc khoảng ngày.',
      side: 'bottom',
    },
    {
      target: 'invoices-list',
      title: 'Danh sách hóa đơn',
      body: 'Hóa đơn đã chốt không sửa. Cần sửa thì lập chứng từ điều chỉnh có lý do, ghi vào nhật ký.',
      side: 'top',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo',
  screen: 'Báo cáo',
  summary: 'Doanh thu, tiền phòng, dịch vụ, phụ thu, chi phí, công suất phòng; xuất Excel.',
  routes: ['/reports'],
  perms: ['report.view'],
  steps: [
    {
      target: 'reports-filter',
      route: '/reports',
      title: 'Chọn khoảng ngày',
      body: 'Chọn từ ngày, đến ngày để xem báo cáo.',
      side: 'bottom',
    },
    {
      target: ['reports-stats', 'reports-body'],
      optional: true,
      title: 'Số liệu chính',
      body: 'Tổng thu, tiền phòng (giờ + phụ thu), dịch vụ, giảm giá, chi phí, thu trừ chi.',
      side: 'bottom',
    },
    {
      target: ['reports-rooms', 'reports-body'],
      optional: true,
      title: 'Công suất phòng',
      body: 'Phòng nào hát nhiều, khung giờ nào đông, món bán chạy, hư hỏng và các ca thu ngân.',
      side: 'top',
    },
    {
      target: 'reports-export',
      title: 'Xuất Excel',
      body: 'Tải báo cáo về máy để lưu trữ hoặc gửi kế toán.',
      side: 'left',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, welcomeFloor, welcomeBar, shopInfo, venue, menu, map, bookings, kitchen, serving, shifts, invoices, reports];

/**
 * Hành trình đầy đủ theo thứ tự nghiệp vụ quán karaoke: chuẩn bị (thông tin quán, phòng & giá giờ, đồ uống) → mở phòng
 * tính giờ → đặt phòng trước → quầy bar, ra đồ → ca thu ngân, thanh toán → báo cáo. Màn không có quyền thì tự bỏ qua
 * (thu ngân: Bắt đầu → Sơ đồ phòng → Đặt phòng → Ra đồ → Ca thu ngân → Thanh toán; phục vụ: Bắt đầu → Sơ đồ phòng →
 * Đặt phòng → Ra đồ; quầy bar: Bắt đầu → Quầy bar → Ra đồ).
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ cài đặt quán, phòng và giá giờ, đồ uống tới mở phòng, thanh toán và xem báo cáo.',
  tourIds: ['welcome', 'welcome-floor', 'welcome-bar', 'shop-info', 'venue', 'menu', 'map', 'bookings', 'kitchen', 'serving', 'shifts', 'invoices', 'reports'],
  autoStartRoles: ['owner'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ quán, xem CHECKLIST_PERM). Năm việc tính từ dữ liệu thật (facts.ts). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'shop-info', title: 'Điền thông tin quán', tourId: 'shop-info', fact: 'shopInfo' },
  { id: 'first-room', title: 'Khai báo phòng và bảng giá giờ', tourId: 'venue', fact: 'hasRoom' },
  { id: 'first-item', title: 'Thêm đồ uống, dịch vụ', tourId: 'menu', fact: 'hasMenuItem' },
  { id: 'first-booking', title: 'Nhận lượt đặt phòng đầu tiên', tourId: 'bookings', fact: 'hasBooking' },
  { id: 'first-invoice', title: 'Mở phòng và thanh toán lượt hát đầu tiên', tourId: 'map', fact: 'hasInvoice' },
  { id: 'reports', title: 'Xem báo cáo doanh thu', tourId: 'reports', events: ['visit:/reports'] },
];

/** Quyền cần có để thấy checklist người mới (chủ quán). */
export const CHECKLIST_PERM = 'settings.manage';
