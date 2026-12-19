// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Điền thông tin quán': 'Fill in venue details',
  'Khai báo phòng và bảng giá giờ': 'Set up rooms and hourly rates',
  'Thêm đồ uống, dịch vụ': 'Add drinks and services',
  'Nhận lượt đặt phòng đầu tiên': 'Take your first booking',
  'Mở phòng và thanh toán lượt hát đầu tiên': 'Open a room and check out the first session',
  'Xem báo cáo doanh thu': 'View the revenue report',
  // Tour: Chào mừng
  'Chào mừng đến HOLO Karaoke': 'Welcome to HOLO Karaoke',
  'Làm quen menu, ngôn ngữ và danh sách việc cần làm.': 'Get to know the menu, languages and the to-do list.',
  'Hướng dẫn sẽ đi lần lượt qua các màn chính của quán, theo đúng thứ tự làm việc: cài đặt, phòng và giá giờ, đồ uống, mở phòng, thanh toán, báo cáo. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'This guide walks through the main screens of your venue in working order: settings, rooms and hourly rates, drinks, opening a room, checkout, reports. Click "Next" to continue, "Skip" to stop; reopen and continue anytime from Guide.',
  'Menu chính': 'Main menu',
  'Sơ đồ phòng, đặt phòng, quầy bar, ca thu ngân, báo cáo... Mỗi nhân viên chỉ thấy các màn mà vai trò của mình được dùng.':
    'Room map, bookings, bar, cashier shifts, reports... Each staff member only sees the screens their role may use.',
  'Tiếng Việt / English': 'Vietnamese / English',
  'Đổi ngôn ngữ giao diện ngay tại đây. Lưu riêng trên từng máy.': 'Switch the interface language here. Saved separately on each device.',
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của quán). Bấm một việc để được hướng dẫn từng bước.':
    'Six tasks that tick themselves off when done (based on your venue data). Click a task for a step-by-step walkthrough.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just this screen. The Guide page in the menu replays everything or continues where you left off.',
  // Tour: Bắt đầu (nhân viên)
  'Bắt đầu làm việc': 'Getting to work',
  'Bắt đầu': 'Start',
  'Làm quen menu và nút trợ giúp.': 'Get to know the menu and the help button.',
  'Hướng dẫn ngắn đi qua các màn bạn dùng hằng ngày. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại bất cứ lúc nào ở mục Hướng dẫn.':
    'A short guide through the screens you use every day. Click "Next" to continue, "Skip" to stop; reopen it anytime from Guide.',
  'Menu của bạn': 'Your menu',
  'Chỉ có các màn vai trò của bạn được dùng. Quản lý duyệt các thao tác như hủy món đã làm, chỉnh giờ.':
    'Only the screens your role may use are shown. A manager approves actions such as voiding a prepared item or adjusting time.',
  'Nút ❓ ở góc màn hình mở hướng dẫn của màn đang xem.': 'The ❓ button in the corner opens the guide for the current screen.',
  // Tour: Cài đặt quán
  'Thông tin quán': 'Venue details',
  'Cài đặt quán': 'Venue settings',
  'Tên, địa chỉ, số điện thoại, giờ mở cửa, ngày lễ, tài khoản nhận chuyển khoản.':
    'Name, address, phone, opening hours, holidays, bank account for transfers.',
  'Điền tên, địa chỉ, số điện thoại. Các thông tin này hiện trên giao diện và in trên hóa đơn.':
    'Enter the name, address and phone number. They appear in the app and on printed invoices.',
  'Vận hành': 'Operations',
  'Giờ mở cửa, giờ đóng cửa, thời gian giữ phòng cho khách đặt trước và các ngày lễ (để tính phụ thu ngày lễ).':
    'Opening and closing time, how long rooms are held for bookings, and public holidays (for the holiday surcharge).',
  'Tài khoản nhận chuyển khoản': 'Bank account for transfers',
  'Điền ngân hàng và số tài khoản để hóa đơn hiện mã VietQR: khách quét là chuyển đúng số tiền.':
    'Enter your bank and account number so invoices show a VietQR code: guests scan it to transfer the exact amount.',
  'Lưu thay đổi': 'Save changes',
  'Bấm "Lưu thay đổi" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.':
    'Click "Save changes" after editing. This task ticks itself off once a phone number or address is saved.',
  // Tour: Phòng & bảng giá
  'Phòng và bảng giá giờ': 'Rooms and hourly rates',
  'Phòng & bảng giá': 'Rooms & rates',
  'Khai báo khu vực, loại phòng, phòng hát và bảng giá giờ (giờ vàng, khuya, phụ thu).':
    'Set up areas, room types, rooms and hourly rates (peak hours, late night, surcharges).',
  'Phòng, loại phòng, bảng giá, khu vực': 'Rooms, room types, rates, areas',
  'Làm theo thứ tự: khu vực (Tầng 1, Tầng 2...), bảng giá giờ (giá thường, khung giờ vàng, làm tròn, tối thiểu, phụ thu khuya / lễ / quá người), loại phòng (Thường, VIP, Party) rồi tới phòng.':
    'Work in this order: areas (Floor 1, Floor 2...), hourly rates (base price, peak bands, rounding, minimum, late-night / holiday / extra-guest surcharges), room types (Standard, VIP, Party), then rooms.',
  'Danh sách phòng': 'Room list',
  'Bấm "+ Thêm phòng": chọn khu vực, loại phòng, sức chứa và đồ dùng trong phòng (micro, điều khiển...) để kiểm kê khi dọn.':
    'Click "+ Add room": choose the area, room type, capacity and in-room equipment (microphones, remote...) to check when cleaning.',
  // Tour: Thực đơn
  'Đồ uống và dịch vụ': 'Drinks and services',
  'Thực đơn': 'Menu',
  'Nhóm món, đồ uống, trái cây, đồ ăn vặt, đồ cho thuê thêm.': 'Categories, drinks, fruit, snacks, extra rentals.',
  'Món và nhóm món': 'Items and categories',
  'Tạo nhóm trước (Đồ uống, Trái cây, Đồ ăn vặt, Thuê thêm), rồi thêm món vào từng nhóm.':
    'Create categories first (Drinks, Fruit, Snacks, Rentals), then add items to each.',
  'Danh sách món': 'Item list',
  'Bấm "+ Thêm món": tên, đơn vị (lon, thùng, đĩa, lượt), giá và quầy làm món. Món tạm hết thì tắt, không cần xóa.':
    'Click "+ Add item": name, unit (can, crate, plate, use), price and the station that prepares it. Switch an item off when it runs out instead of deleting it.',
  // Tour: Sơ đồ phòng
  'Sơ đồ phòng và mở phòng': 'Room map and opening a room',
  'Sơ đồ phòng': 'Room map',
  'Trạng thái từng phòng, mở phòng tính giờ, gọi đồ, dọn phòng.': 'Room status, opening a timed session, ordering, cleaning.',
  'Trạng thái phòng': 'Room status',
  'Màu ô phòng: trống, đang hát, tạm dừng, chờ thanh toán, chờ dọn. Mọi máy thấy cùng một đồng hồ theo giờ máy chủ, mất mạng vẫn không mất giờ.':
    'Room colours: free, in use, paused, awaiting payment, needs cleaning. Every device shows the same clock from the server, and no time is lost if the network drops.',
  'Mở phòng tính giờ': 'Open a room and start the clock',
  'Bấm vào phòng trống, nhập số khách, chọn định hát (tự do hoặc số giờ) và hội viên nếu có, rồi "Mở phòng & bắt đầu tính giờ". Phòng có khách đặt trước, máy nhắc giờ khách tới.':
    'Click a free room, enter the number of guests, choose open-ended or a set number of hours and a member if any, then "Open room & start the clock". If the room is booked later, you are reminded of the booking time.',
  'Phòng đang hát': 'Room in use',
  'Bấm vào phòng đang hát để gọi đồ, thêm giờ, chuyển phòng, ghi hư hỏng, thu cọc và thanh toán. Còn ít phút hoặc quá giờ hẹn thì ô phòng đổi màu chữ.':
    'Click a room in use to order, add time, move room, record damage, take a deposit and check out. The text changes colour when time is nearly up or overdue.',
  'Dọn phòng sau khi khách về': 'Cleaning after guests leave',
  'Thanh toán xong, phòng chuyển sang chờ dọn. Bấm "Kiểm kê & dọn" để đếm micro, điều khiển; thiếu hoặc hỏng thì tự ghi biên bản hư hỏng.':
    'After checkout the room needs cleaning. Click "Check & clean" to count microphones and remotes; missing or broken items are recorded as damage automatically.',
  // Tour: Đặt phòng
  'Đặt phòng trước': 'Advance bookings',
  'Đặt phòng': 'Bookings',
  'Nhận đặt phòng qua điện thoại, chặn trùng lịch, nhận khách khi tới.': 'Take phone bookings, block double bookings, check guests in on arrival.',
  'Đặt phòng mới': 'New booking',
  'Chọn phòng, tên khách, số điện thoại, giờ đến và giờ về. Máy chặn nếu trùng giờ với lượt đặt hoặc khách đang hát.':
    'Choose the room, guest name, phone, arrival and leaving time. Overlaps with other bookings or guests in the room are blocked.',
  'Danh sách đặt phòng': 'Booking list',
  'Xem theo ngày, lọc theo trạng thái. Khách tới bấm "Nhận khách" là mở phòng và bắt đầu tính giờ; khách không tới thì bấm "Không tới".':
    'View by day and filter by status. When guests arrive click "Check in" to open the room and start the clock; click "No-show" if they do not come.',
  // Tour: Quầy bar / Ra đồ
  'Quầy bar / bếp': 'Bar / kitchen',
  'Quầy bar': 'Bar',
  'Nhận món phòng gọi, làm xong báo ra đồ.': 'Receive room orders and mark them ready.',
  'Món chờ làm': 'Items to prepare',
  'Xem theo món (gom cùng món của nhiều phòng) hoặc theo phòng. Bấm "Xong" khi làm xong, hoặc "Ra 1" nếu ra từng phần.':
    'View by item (grouping the same item across rooms) or by room. Click "Done" when ready, or "Serve 1" to send one at a time.',
  'Ra đồ': 'Serving',
  'Mang đồ quầy đã làm xong vào đúng phòng.': 'Take finished items to the right room.',
  'Món sẵn sàng mang ra': 'Items ready to serve',
  'Quầy làm xong món nào, món đó hiện ở đây kèm tên phòng. Mang vào phòng rồi bấm "Đã mang ra".':
    'Items the bar has finished appear here with the room name. Take them in, then click "Served".',
  'Danh sách theo phòng': 'List by room',
  'Mỗi thẻ là một món của một phòng, có số lượng sẵn sàng.': 'Each card is one item for one room, with the quantity ready.',
  // Tour: Ca thu ngân, Thanh toán
  'Ca thu ngân': 'Cashier shifts',
  'Mở ca với tiền đầu ca, đóng ca và đối soát tiền mặt.': 'Open a shift with opening cash, close it and reconcile cash.',
  'Ca của tôi': 'My shift',
  'Đầu ca nhập tiền mặt trong két rồi bấm "Mở ca". Cuối ca bấm "Đóng ca & đối soát", đếm tiền mặt: máy so với số phải có và ghi chênh lệch.':
    'At the start enter the cash in the drawer and click "Open shift". At the end click "Close & reconcile" and count the cash: it is compared with the expected amount and any difference is recorded.',
  'Lịch sử ca': 'Shift history',
  'Xem các ca đã đóng: tiền mặt, chuyển khoản, thẻ, chênh lệch. Quản lý đóng hộ được ca của thu ngân khác.':
    'See closed shifts: cash, transfer, card, difference. Managers can close other cashiers\' shifts.',
  'Thanh toán và hóa đơn': 'Checkout and invoices',
  'Thanh toán': 'Checkout',
  'Thanh toán từ phiên hát, xem lại và điều chỉnh hóa đơn.': 'Check out from a session, review and adjust invoices.',
  'Thanh toán một phòng': 'Checking out a room',
  'Ở Sơ đồ phòng, bấm vào phòng đang hát rồi "Thanh toán": máy tính tiền giờ theo bảng giá, phụ thu, tiền đồ, trừ cọc. Thu tiền mặt, chuyển khoản (mã VietQR) hoặc thẻ, chia tiền cho nhóm, in hóa đơn.':
    'On the room map, click a room in use, then "Payment": room time is priced from the rate plan, plus surcharges and items, minus the deposit. Take cash, transfer (VietQR) or card, split the bill for a group, print the invoice.',
  'Tìm hóa đơn': 'Find invoices',
  'Tìm theo mã, phòng, hội viên hoặc khoảng ngày.': 'Search by number, room, member or date range.',
  'Danh sách hóa đơn': 'Invoice list',
  'Hóa đơn đã chốt không sửa. Cần sửa thì lập chứng từ điều chỉnh có lý do, ghi vào nhật ký.':
    'Finalised invoices cannot be edited. To correct one, create an adjustment with a reason; it is recorded in the audit log.',
  // Tour: Báo cáo
  'Báo cáo': 'Reports',
  'Doanh thu, tiền phòng, dịch vụ, phụ thu, chi phí, công suất phòng; xuất Excel.':
    'Revenue, room charges, services, surcharges, expenses, room utilisation; Excel export.',
  'Chọn khoảng ngày': 'Choose a date range',
  'Chọn từ ngày, đến ngày để xem báo cáo.': 'Pick the start and end dates for the report.',
  'Số liệu chính': 'Key figures',
  'Tổng thu, tiền phòng (giờ + phụ thu), dịch vụ, giảm giá, chi phí, thu trừ chi.':
    'Total revenue, room charges (time + surcharges), services, discounts, expenses, net.',
  'Công suất phòng': 'Room utilisation',
  'Phòng nào hát nhiều, khung giờ nào đông, món bán chạy, hư hỏng và các ca thu ngân.':
    'Which rooms are used most, busy hours, best-selling items, damage and cashier shifts.',
  'Xuất Excel': 'Export to Excel',
  'Tải báo cáo về máy để lưu trữ hoặc gửi kế toán.': 'Download the report to keep or send to your accountant.',
  'Có gì mới': "What's new",
  // Hành trình
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Đi lần lượt qua các màn chính, từ cài đặt quán, phòng và giá giờ, đồ uống tới mở phòng, thanh toán và xem báo cáo.':
    'Goes through the main screens in order: venue settings, rooms and hourly rates, drinks, then opening rooms, checkout and reports.',
  'Tổng quan': 'Overview',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;
