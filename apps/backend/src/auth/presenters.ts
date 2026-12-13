import type { Staff } from '../generated/prisma/client.js';
import type { GuestStay } from './auth.types.js';

/** Ngày (cột @db.Date) dạng YYYY-MM-DD. */
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Mã phòng hiển thị XXX-XXX. */
export const formatCode = (code: string) => (code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

/** Thông tin nhân viên trả cho client — không bao giờ kèm hash mật khẩu / tokenVersion. */
export function presentStaff(staff: Staff) {
  return { id: staff.id, name: staff.name, email: staff.email, department: staff.department, active: staff.active };
}

/** Thông tin phiên trả cho app khách — không bao giờ kèm mã phòng. */
export function presentSession(stay: GuestStay) {
  return {
    guest: { name: stay.guestName, guests: stay.guests },
    room: { number: stay.room.number, type: stay.room.type, floor: stay.room.floor },
    stay: { checkIn: isoDate(stay.checkIn), checkOut: isoDate(stay.checkOut), checkoutRequested: stay.checkoutRequested },
  };
}
