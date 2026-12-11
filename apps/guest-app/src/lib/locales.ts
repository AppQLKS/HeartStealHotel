// Từ điển EN / VI cho app khách. Thêm màn hình: thêm key vào CẢ HAI từ điển rồi dùng t('key').

export const en = {
  'language.label': 'Language',
  'common.loading': 'Loading…',
  'common.room': 'Room {n}',
  'common.signOut': 'Sign out of this device',

  'login.eyebrow': 'HeartSteal Hotel • Boutique Stay',
  'login.title': 'Welcome to Your Stay',
  'login.subtitle': 'Enter the 6-character code from your suite keycard to unlock in-room dining, housekeeping, and concierge.',
  'login.codeLabel': 'Dynamic Room Code',
  'login.example': 'Example: A8K-92P',
  'login.codeAria': '6-character room access code',
  'login.submit': 'Access Room Services',
  'login.checking': 'Checking code…',
  'login.qrHint': 'Scan the QR code on your keycard sleeve with your phone camera to open the app and sign in automatically.',
  'login.help': 'Need assistance? Dial 0 from your suite phone.',
  'login.expired': 'Your session ended (the room code was changed or you checked out). Please enter the new code.',
  'login.error.invalid': 'That code is not valid. Check your keycard or dial 0 for reception.',
  'login.error.locked': 'Too many attempts. Please wait a few minutes or dial 0 for reception.',
  'login.error.format': 'Room code must be 6 characters.',
  'login.error.network': 'Cannot reach the hotel server. Please try again.',

  'home.greeting': 'Good to see you, {name}',
  'home.stay': '{checkIn} – {checkOut} · {guests}',
  'home.guest': '{n} guest',
  'home.guests': '{n} guests',
  'home.comingSoon': 'Dining, housekeeping, the AI concierge and express check-out are being moved to this app.',
};

export type MessageKey = keyof typeof en;

export const vi: Record<MessageKey, string> = {
  'language.label': 'Ngôn ngữ',
  'common.loading': 'Đang tải…',
  'common.room': 'Phòng {n}',
  'common.signOut': 'Đăng xuất khỏi thiết bị này',

  'login.eyebrow': 'HeartSteal Hotel • Boutique Stay',
  'login.title': 'Chào mừng quý khách',
  'login.subtitle': 'Nhập mã 6 ký tự trên thẻ phòng để sử dụng dịch vụ ăn uống tại phòng, dọn phòng và trợ lý ảo.',
  'login.codeLabel': 'Mã phòng',
  'login.example': 'Ví dụ: A8K-92P',
  'login.codeAria': 'Mã phòng gồm 6 ký tự',
  'login.submit': 'Vào dịch vụ phòng',
  'login.checking': 'Đang kiểm tra mã…',
  'login.qrHint': 'Quét mã QR trên bìa thẻ phòng bằng camera điện thoại để mở app và đăng nhập tự động.',
  'login.help': 'Cần hỗ trợ? Bấm số 0 trên điện thoại trong phòng.',
  'login.expired': 'Phiên đã kết thúc (mã phòng đã đổi hoặc quý khách đã trả phòng). Vui lòng nhập mã mới.',
  'login.error.invalid': 'Mã không đúng. Vui lòng kiểm tra thẻ phòng hoặc bấm số 0 gọi lễ tân.',
  'login.error.locked': 'Nhập sai quá nhiều lần. Vui lòng đợi vài phút hoặc bấm số 0 gọi lễ tân.',
  'login.error.format': 'Mã phòng gồm 6 ký tự.',
  'login.error.network': 'Không kết nối được máy chủ khách sạn. Vui lòng thử lại.',

  'home.greeting': 'Rất vui được gặp, {name}',
  'home.stay': '{checkIn} – {checkOut} · {guests}',
  'home.guest': '{n} khách',
  'home.guests': '{n} khách',
  'home.comingSoon': 'Đặt món, dọn phòng, trợ lý AI và trả phòng nhanh đang được chuyển sang app này.',
};
