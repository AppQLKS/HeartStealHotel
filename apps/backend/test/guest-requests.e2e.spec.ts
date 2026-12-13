import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-CA');
};

describe('Guest housekeeping & amenity requests (SCRUM-25)', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
    prisma = app.get(PrismaService);
  });
  beforeEach(() => resetState(app));
  afterAll(() => app.close());

  it('cleans the room now and routes it to housekeeping', async () => {
    const guest = await api.guestToken('K4R92B');
    const res = (
      await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now', amenities: ['towels', 'towels'], note: '  Knock softly  ' }, guest).expect(201)
    ).body;
    expect(res).toMatchObject({
      type: 'HOUSEKEEPING',
      title: 'Clean Room Now',
      status: 'PENDING',
      note: 'Knock softly',
      scheduledFor: null,
      etaMinutes: 20,
      items: [
        { name: 'Full room tidying & bed making', qty: 1, amenity: null },
        { name: 'Fresh Bath Towels', qty: 2, amenity: 'towels' },
      ],
      history: [{ status: 'PENDING' }],
    });

    const saved = await prisma.serviceRequest.findUniqueOrThrow({ where: { id: res.id }, include: { stay: true } });
    expect(saved).toMatchObject({ roomNumber: '101', type: 'HOUSEKEEPING', status: 'PENDING' });
    expect(saved.stay?.accessCode).toBe('K4R92B');
  });

  it('books a cleaning slot at the next occurrence of that time', async () => {
    const guest = await api.guestToken('K4R92B');
    const res = (await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'scheduled', slot: '16:00' }, guest).expect(201)).body;
    expect(res).toMatchObject({ type: 'HOUSEKEEPING', title: 'Scheduled Cleaning · 16:00', etaMinutes: null });
    const at = new Date(res.scheduledFor);
    expect([at.getHours(), at.getMinutes()]).toEqual([16, 0]);
    expect(at.getTime()).toBeGreaterThan(Date.now());
    expect(at.getTime() - Date.now()).toBeLessThanOrEqual(24 * 3600_000);
  });

  it('amenities only become an AMENITY request for housekeeping', async () => {
    const guest = await api.guestToken('K4R92B');
    const res = (await api.post('/me/requests', { type: 'HOUSEKEEPING', service: null, amenities: ['water', 'toiletries'] }, guest).expect(201)).body;
    expect(res).toMatchObject({
      type: 'AMENITY',
      title: 'Amenity Request',
      etaMinutes: 10,
      items: [
        { name: 'Bottled Water', qty: 2, amenity: 'water' },
        { name: 'Toiletries Kit', qty: 1, amenity: 'toiletries' },
      ],
    });
  });

  it('does not book a second cleaning while one is still open', async () => {
    const guest = await api.guestToken('K4R92B');
    const first = (await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now' }, guest).expect(201)).body;
    const again = await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'scheduled', slot: '19:00' }, guest).expect(409);
    expect(again.body.error).toBe(`Cleaning is already on its way (#${first.id}).`);
    // Xin thêm vật dụng vẫn được
    await api.post('/me/requests', { type: 'HOUSEKEEPING', amenities: ['water'] }, guest).expect(201);

    // Phòng 305 đang được dọn (dữ liệu mẫu, IN_PROGRESS)
    const other = await api.guestToken('A8K92P');
    await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now' }, other).expect(409);
  });

  it('rejects invalid requests with 400', async () => {
    const guest = await api.guestToken('K4R92B');
    const bad = [
      {},
      { type: 'SPA' },
      { type: 'HOUSEKEEPING' },
      { type: 'HOUSEKEEPING', service: null, amenities: [] },
      { type: 'HOUSEKEEPING', service: 'deep_clean' },
      { type: 'HOUSEKEEPING', service: 'scheduled' },
      { type: 'HOUSEKEEPING', service: 'scheduled', slot: '11:00' },
      { type: 'HOUSEKEEPING', amenities: ['champagne'] },
      { type: 'HOUSEKEEPING', amenities: 'towels' },
      { type: 'HOUSEKEEPING', service: 'clean_now', note: 'x'.repeat(201) },
      { type: 'HOUSEKEEPING', service: 'clean_now', note: 42 },
    ];
    for (const body of bad) await api.post('/me/requests', body, guest).expect(400);
    expect((await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'scheduled', slot: '11:00' }, guest)).body.error).toBe(
      'Pick one of these times: 10:00, 13:00, 16:00, 19:00.',
    );
    expect(await prisma.serviceRequest.count({ where: { roomNumber: '101' } })).toBe(0);
  });

  it('requires a guest session', async () => {
    await api.get('/me/requests').expect(401);
    await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now' }).expect(401);
    await api.get('/me/requests', await api.staffToken('RC-01')).expect(401);
  });

  it('guests only see requests of their own stay', async () => {
    const mine = await api.guestToken('K4R92B');
    const theirs = await api.guestToken('A8K92P');
    const created = (await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now' }, mine).expect(201)).body;

    const myList = (await api.get('/me/requests', mine).expect(200)).body;
    expect(myList.map((r: { id: number }) => r.id)).toEqual([created.id]);

    const theirList = (await api.get('/me/requests', theirs).expect(200)).body;
    expect(theirList.length).toBeGreaterThan(0);
    expect(theirList.map((r: { id: number }) => r.id)).not.toContain(created.id);
    expect(JSON.stringify(theirList)).not.toMatch(/passwordHash|email|K4R92B|A8K92P/);
  });

  it('a new guest in the same room does not see the previous guest’s requests', async () => {
    const old = await api.guestToken('K4R92B');
    await api.post('/me/requests', { type: 'HOUSEKEEPING', amenities: ['water'] }, old).expect(201);

    // Trả phòng trực tiếp trong CSDL (API trả phòng ở SCRUM-48), dọn xong, nhận khách mới
    await prisma.stay.updateMany({ where: { roomNumber: '101', active: true }, data: { active: false, accessCode: null } });
    await prisma.room.update({ where: { number: '101' }, data: { status: 'VACANT' } });
    const rc = await api.staffToken('RC-01');
    const { stay } = (await api.post('/rooms/101/checkin', { guestName: 'New Guest', guests: 1, checkOut: tomorrow() }, rc).expect(201)).body;

    const fresh = await api.guestToken(stay.accessCode);
    expect((await api.get('/me/requests', fresh).expect(200)).body).toEqual([]);
  });
});
