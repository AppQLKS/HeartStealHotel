import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

describe('Check-out (SCRUM-48)', () => {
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

  it('reception checks room 101 out: the guest token and the old room code stop working', async () => {
    const guest = await api.guestToken('K4R92B');
    await api.get('/me', guest).expect(200);

    const rc = await api.staffToken('RC-01');
    const res = (await api.post('/rooms/101/checkout', {}, rc).expect(200)).body;
    expect(res).toMatchObject({ number: '101', status: 'CLEANING', guestName: 'Arthur Pendelton' });

    await api.get('/me', guest).expect(401);
    await api.post('/auth/guest', { code: 'K4R92B' }).expect(401);

    const room = (await api.get('/rooms/101', rc).expect(200)).body;
    expect(room).toMatchObject({ status: 'CLEANING', stay: null });

    const stay = await prisma.stay.findFirstOrThrow({ where: { roomNumber: '101' }, orderBy: { startedAt: 'desc' } });
    expect(stay).toMatchObject({ active: false, accessCode: null, checkedOutById: 'RC-01' });
    expect(stay.checkedOutAt).toBeInstanceOf(Date);
  });

  it('creates one turnover cleaning request for housekeeping', async () => {
    const res = (await api.post('/rooms/101/checkout', {}, await api.staffToken('MG-01')).expect(200)).body;
    const turnovers = await prisma.serviceRequest.findMany({ where: { roomNumber: '101', kind: 'turnover' }, include: { history: true } });
    expect(turnovers).toHaveLength(1);
    expect(turnovers[0]).toMatchObject({ id: res.turnoverRequestId, type: 'HOUSEKEEPING', status: 'PENDING', title: 'Turnover clean' });
    expect(turnovers[0].history.map((h) => h.status)).toEqual(['PENDING']);
  });

  it('cancels requests the guest still had open', async () => {
    const open = await prisma.serviceRequest.findMany({ where: { roomNumber: '204', status: { in: ['PENDING', 'IN_PROGRESS'] } } });
    expect(open.length).toBeGreaterThan(0);
    const res = (await api.post('/rooms/204/checkout', {}, await api.staffToken('RC-01')).expect(200)).body;
    expect(res.cancelledRequests).toBe(open.length);
    for (const r of open) {
      const after = await prisma.serviceRequest.findUniqueOrThrow({ where: { id: r.id }, include: { history: { orderBy: { id: 'desc' }, take: 1 } } });
      expect(after.status).toBe('CANCELLED');
      expect(after.history[0]).toMatchObject({ status: 'CANCELLED', byId: 'RC-01', reason: 'Guest checked out' });
    }
  });

  it('kitchen and housekeeping cannot check guests out', async () => {
    for (const id of ['KT-02', 'HK-04']) {
      await api.post('/rooms/101/checkout', {}, await api.staffToken(id)).expect(403);
    }
    await api.post('/rooms/101/checkout').expect(401);
    await api.get('/me', await api.guestToken('K4R92B')).expect(200);
  });

  it('returns 404 for a room without a guest or an unknown room', async () => {
    const rc = await api.staffToken('RC-01');
    const empty = await api.post('/rooms/103/checkout', {}, rc).expect(404);
    expect(empty.body.error).toBe('No active stay in this room.');
    await api.post('/rooms/999/checkout', {}, rc).expect(404);

    // Trả phòng hai lần: lần sau không còn khách
    await api.post('/rooms/101/checkout', {}, rc).expect(200);
    await api.post('/rooms/101/checkout', {}, rc).expect(404);
  });
});
