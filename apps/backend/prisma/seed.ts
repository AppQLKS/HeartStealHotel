// Dữ liệu mẫu (khớp với AppQLKS): 24 phòng, khách đang ở, thực đơn, nhân viên demo, hàng đợi yêu cầu.
// Chạy: npm run db:seed -w apps/backend  (xoá dữ liệu cũ rồi nạp lại)
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Department, RequestStatus, RequestType, RoomStatus } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/common/passwords.js';

const DEMO_STAFF_PASSWORD = process.env.DEMO_STAFF_PASSWORD || 'shift2026';

const day = (offset: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

// [số phòng, loại phòng, trạng thái, khách, nhận phòng (ngày so với hôm nay), trả phòng, số khách, mã phòng]
type RoomRow = [string, string, RoomStatus, string?, number?, number?, number?, string?];
const { OCCUPIED: O, VACANT: V, CLEANING: C } = RoomStatus;
const ROOMS: RoomRow[] = [
  ['101', 'Garden Studio', O, 'Arthur Pendelton', -1, 1, 1, 'K4R92B'],
  ['102', 'Garden Studio', O, 'Claire Dubois', -2, 1, 2, 'P9T31W'],
  ['103', 'Garden Studio', V],
  ['104', 'Courtyard Queen', O, "Liam O'Connor", 0, 3, 2, 'M2V84N'],
  ['105', 'Courtyard Queen', C],
  ['106', 'Courtyard Queen', O, 'Nadia Al-Mansoor', -1, 2, 1, 'J6L15H'],
  ['107', 'Deluxe King', O, 'Kenji Takahashi', -3, 1, 2, 'Q8C50Z'],
  ['108', 'Deluxe King', V],
  ['201', 'Terrace Queen', O, 'Sofia Lindqvist', -1, 4, 1, 'B3F77D'],
  ['202', 'Terrace Queen', C],
  ['203', 'Terrace Queen', O, 'Marcus Vance', 0, 2, 2, 'W5Y28K'],
  ['204', 'Deluxe King Suite', O, 'Elena Vance', -2, 2, 2, 'X7M41Q'],
  ['205', 'Deluxe King', O, 'Hannah Abbott', -1, 1, 1, 'R1N63P'],
  ['206', 'Deluxe King', O, 'Mateo Morales', -2, 1, 2, 'T4G90J'],
  ['207', 'Corner Loft', V],
  ['208', 'Corner Loft', O, 'Priya Nair', -1, 3, 2, 'Z9A12E'],
  ['301', 'Skyline Loft', O, 'Julian Mercer', -2, 2, 1, 'C2H48X'],
  ['302', 'Skyline Loft', O, 'Amara Okafor', 0, 4, 2, 'D7K39S'],
  ['303', 'Penthouse Studio', O, 'Lucas Weber', -1, 2, 2, 'F5M81L'],
  ['304', 'Penthouse Studio', C],
  ['305', 'Deluxe King', O, 'Elena Rostova', -2, 2, 2, 'A8K92P'],
  ['306', 'Penthouse Suite', O, 'Omar Farooq', -1, 3, 1, 'H3Q67U'],
  ['307', 'Terrace Suite', O, 'Grace Kim', 0, 2, 2, 'N6W14Y'],
  ['308', 'Terrace Suite', O, 'Daniel Brooks', -2, 1, 1, 'V9S55T'],
];

const IMG = 'https://lh3.googleusercontent.com/aida/';
const MENU = [
  { id: 'm1', name: 'Tenderloin Beef Pho', description: '12-hour star anise broth, rice noodles, fresh herbs', price: 18, prepMinutes: 18, category: 'local', image: `${IMG}ALJJyrARChHchC1XD8VjsTcgicK4vPwAS5rqiDMDsWmJvJG8iqGDhGE8XTO8dr2Fcvuhm8p20n8hG2S3C8up6L8xQCHXs5O4N9tOH0gqL1RDHblD-awGIhOUE-Izb-C2xBp04u-r2DO6GSSAgrB1MhAnvb0bnFZ_f_NC10vMpOo1lzgmTaO10jkjpHW0KmsmO8sxXWHoyUghurDt_li5ir7_sn1zTfXRrmSDX7lmy60k13Uf9Z8bL69Ahw` },
  { id: 'm2', name: 'Artisan Iced Coffee', description: 'Single-origin espresso over cold milk & ice', price: 6.5, prepMinutes: 5, category: 'drinks', image: `${IMG}ALJJyrCMYIItfEv5XovK45h0F12AtlwyNZuRGL-ifkV9shfTW4dulHgtYPWtiM4MwiyqtZ_Vzob1IhyLSlu45np4Ca9L3sMzJbk4Ej6hbFV_eydci5PaU0-r8yohFIbEgtV2C-ivlz6QDJ8ce5WcaRo0ilvRnkdu8h4iAfW9D1VThVoM-ijFTJtXAPtdN2VH_uIRZZaSe_18KRdUyGaK74nX2WGCflikyv2bJtybkeMh0zfyd945Ld_0zrF22V8` },
  { id: 'm3', name: 'Sourdough Avocado Toast', description: 'Poached farm egg, toasted sesame, microgreens', price: 15, prepMinutes: 12, category: 'breakfast', image: `${IMG}ALJJyrBBmhrffFToFdgT98DsBWaCy4B1PkDKo75LX2Eeuxw0PVAFiyAC33hbJPCQdsQgcLfnipszAenjejv7fKJ2CRNI9Dub1Nf44YLT8s87HGYVqbHZjcFyllrvOjkKPBJYnRTOtSbCXKuR67alRn6y0DA36JTmDJfHa_zxYr3bON83UT13TEdMAIRNL-prLZr5N9kX_DA4nHvX5v58Av-MGoBAdc0ENQ-cVH1fnC7KsgPaFabbkLqecQ2lmo6ADQ` },
  { id: 'm4', name: 'Warm Butter Croissants', description: 'Two French pastries, wildflower honeycomb, figs', price: 11, prepMinutes: 8, category: 'breakfast', image: `${IMG}ALJJyrAaldzKcLsXyQhT-jGJOuaSmIY0JZFwXnsGlhUQcsK8UqdThpMuo7j1qZcMRwuBUwXWZUCknUKl-dOebpnQymAOIan8U2T5H_DrqqhMq7lu57SIjl-VrlO6bV8PeYx0qdrJsEbYTLZPBgm9afYBMovgtPqa3x5UFjJA834FqROj6DbBlRxgO8kdMHsn3n2IFrvOruiVUCZalsv7PMmBmYnPKbkwE4CYZa1TXiB-J5W4iyKoAZXoeHxy4m0_G-o29E2elA` },
  { id: 'm5', name: 'Truffle Wagyu Burger', description: 'Wagyu patty, truffle aioli, brioche', price: 28, prepMinutes: 20, category: 'local', image: null },
  { id: 'm6', name: 'Sparkling Mineral Water', description: '750ml bottle', price: 7, prepMinutes: 2, category: 'drinks', image: null },
];

const STAFF = [
  { id: 'RC-01', name: 'Maya Lin', department: Department.RECEPTION, email: 'maya@heartsteal.vn' },
  { id: 'KT-02', name: 'Marco Rossi', department: Department.KITCHEN, email: 'marco@heartsteal.vn' },
  { id: 'HK-04', name: 'Minh Anh', department: Department.HOUSEKEEPING, email: 'minhanh@heartsteal.vn' },
  { id: 'HK-05', name: 'Soraia Silva', department: Department.HOUSEKEEPING, email: 'soraia@heartsteal.vn' },
  { id: 'MG-01', name: 'David Park', department: Department.MANAGER, email: 'david@heartsteal.vn' },
];

type Item = { name: string; qty: number; price?: number; menuItemId?: string };
type ReqRow = {
  id: number; room: string; type: RequestType; kind?: string; title: string; items: Item[]; note?: string;
  status: RequestStatus; assignedTo?: string; ago: number;
};
const { FOOD, HOUSEKEEPING, AMENITY } = RequestType;
const { PENDING, IN_PROGRESS, COMPLETED } = RequestStatus;
const REQUESTS: ReqRow[] = [
  { id: 412, room: '204', type: FOOD, title: 'Room Service', items: [{ name: 'Truffle Wagyu Burger', qty: 1, price: 28, menuItemId: 'm5' }, { name: 'Sparkling Mineral Water', qty: 1, price: 7, menuItemId: 'm6' }], note: 'Medium-rare, no caramelized onions', status: PENDING, ago: 4 },
  { id: 411, room: '105', type: HOUSEKEEPING, kind: 'turnover', title: 'Turnover Cleaning', items: [{ name: 'Full Linen & Bath Reset', qty: 1 }], note: 'Next check-in scheduled at 21:00', status: PENDING, ago: 7 },
  { id: 410, room: '302', type: FOOD, title: 'F&B Order', items: [{ name: 'Grilled Salmon Bowl', qty: 1, price: 27 }, { name: 'Herbal Tea', qty: 1, price: 5 }], note: 'Dressing on the side, allergy: sesame', status: IN_PROGRESS, assignedTo: 'KT-02', ago: 11 },
  { id: 409, room: '202', type: AMENITY, title: 'Amenity Request', items: [{ name: 'Hypoallergenic Pillows', qty: 2 }, { name: 'Towels', qty: 2 }], note: 'Deliver quietly, baby sleeping', status: PENDING, ago: 14 },
  { id: 408, room: '107', type: FOOD, title: 'Beverage Bar', items: [{ name: 'Sparkling Sake Carafe', qty: 1, price: 32 }, { name: 'Edamame', qty: 1, price: 6 }], note: 'Include 2 chilled glasses', status: IN_PROGRESS, assignedTo: 'KT-02', ago: 19 },
  { id: 407, room: '304', type: HOUSEKEEPING, title: 'Deep Sanitization', items: [{ name: 'Post-Checkout Refresh', qty: 1 }], note: 'Minibar restock verified', status: COMPLETED, assignedTo: 'HK-05', ago: 28 },
  { id: 405, room: '204', type: FOOD, title: 'Bar Order', items: [{ name: 'Espresso Martini', qty: 1, price: 18 }], status: COMPLETED, assignedTo: 'KT-02', ago: 180 },
  { id: 302, room: '305', type: FOOD, title: 'Room Service', items: [{ name: 'Tenderloin Beef Pho', qty: 1, price: 18, menuItemId: 'm1' }, { name: 'Artisan Iced Coffee', qty: 1, price: 6.5, menuItemId: 'm2' }], status: COMPLETED, assignedTo: 'KT-02', ago: 95 },
  { id: 305, room: '305', type: HOUSEKEEPING, title: 'Clean Room Now', items: [{ name: 'Full room tidying & bed making', qty: 1 }, { name: 'Mineral Water bottles', qty: 2 }, { name: 'Fresh Bath Towels', qty: 2 }], note: 'Please knock softly, baby sleeping.', status: IN_PROGRESS, assignedTo: 'HK-04', ago: 6 },
];

/** Xoá dữ liệu cũ rồi nạp dữ liệu mẫu. Test e2e gọi hàm này trước mỗi file test. */
export async function seedDatabase(prisma: PrismaClient, { quiet = false } = {}) {
  // Xoá theo thứ tự phụ thuộc
  await prisma.requestHistory.deleteMany();
  await prisma.requestItem.deleteMany();
  await prisma.serviceRequest.deleteMany();
  await prisma.stay.deleteMany();
  await prisma.room.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.staff.deleteMany();
  await prisma.revokedToken.deleteMany();

  const passwordHash = hashPassword(DEMO_STAFF_PASSWORD);
  await prisma.staff.createMany({ data: STAFF.map((s) => ({ ...s, passwordHash })) });
  await prisma.menuItem.createMany({ data: MENU });
  await prisma.room.createMany({
    data: ROOMS.map(([number, type, status]) => ({ number, type, status, floor: Number(number[0]) })),
  });

  const stayByRoom = new Map<string, string>();
  for (const [roomNumber, , status, guestName, inDays, outDays, guests, accessCode] of ROOMS) {
    if (status !== O) continue;
    const startedAt = day(inDays!);
    startedAt.setUTCHours(7); // 14:00 giờ Hà Nội
    const stay = await prisma.stay.create({
      data: { roomNumber, guestName: guestName!, guests: guests!, checkIn: day(inDays!), checkOut: day(outDays!), accessCode, startedAt },
    });
    stayByRoom.set(roomNumber, stay.id);
  }

  for (const r of REQUESTS) {
    const createdAt = minutesAgo(r.ago);
    const at = (min: number) => new Date(createdAt.getTime() + min * 60_000);
    const claimedAt = r.assignedTo ? at(2) : null;
    const completedAt = r.status === COMPLETED ? at(15) : null;
    await prisma.serviceRequest.create({
      data: {
        id: r.id,
        roomNumber: r.room,
        stayId: stayByRoom.get(r.room) ?? null,
        type: r.type,
        kind: r.kind,
        title: r.title,
        note: r.note,
        status: r.status,
        assignedToId: r.assignedTo,
        createdAt,
        claimedAt,
        completedAt,
        items: { create: r.items },
        history: {
          create: [
            { status: PENDING, at: createdAt },
            ...(claimedAt ? [{ status: IN_PROGRESS, at: claimedAt, byId: r.assignedTo }] : []),
            ...(completedAt ? [{ status: COMPLETED, at: completedAt, byId: r.assignedTo }] : []),
          ],
        },
      },
    });
  }
  // Đặt lại sequence vì đã chèn id thủ công -> yêu cầu mới bắt đầu từ REQ-413
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('service_requests', 'id'), (SELECT MAX(id) FROM service_requests))`,
  );

  if (!quiet) console.log(`Seeded ${ROOMS.length} rooms, ${stayByRoom.size} stays, ${MENU.length} dishes, ${STAFF.length} staff, ${REQUESTS.length} requests.`);
}

// Chạy trực tiếp: npm run db:seed
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  seedDatabase(prisma)
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
