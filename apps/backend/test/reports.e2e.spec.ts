import { client, createTestApp, resetState } from './app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
describe('SCRUM-31 service reports', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>, api: ReturnType<typeof client>, manager: string;
  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
    await resetState(app);
    manager = await api.staffToken('MG-01');
  });
  afterAll(() => app.close());
  const url = '/reports/services?date=2032-12-21&days=';
  it('rejects reception and invalid ranges', async () => {
    await api.get(url + '1', await api.staffToken('RC-01')).expect(403);
    await api.get(url + '2', manager).expect(400);
    await api.get('/reports/services?date=2032-02-31&days=7', manager).expect(400);
  });
  it('groups by local day, period and department, excluding cancelled revenue', async () => {
    const db = app.get(PrismaService);
    const now = new Date('2032-12-20T17:00:00Z');
    const base = { createdAt: now, roomNumber: '101', title: 'Test' };
    await db.serviceRequest.create({
      data: {
        ...base,
        type: 'FOOD',
        status: 'COMPLETED',
        claimedAt: new Date(+now + 60000),
        completedAt: new Date(+now + 180000),
        items: { create: [{ name: 'A', price: 3.15, qty: 2 }] },
      },
    });
    await db.serviceRequest.create({
      data: { ...base, type: 'FOOD', status: 'CANCELLED', items: { create: [{ name: 'B', price: 10, qty: 1 }] } },
    });
    await db.serviceRequest.create({ data: { ...base, type: 'HOUSEKEEPING', createdAt: new Date(+now + 86400000) } });
    const day = (await api.get(url + '1', manager).expect(200)).body;
    expect(day[0]).toMatchObject({ count: 2, revenue: 6.3, responseMinutes: 1, completionMinutes: 3 });
    expect(day[1]).toMatchObject({ count: 0, responseMinutes: null });
    expect((await api.get(url + '7', manager).expect(200)).body[1].cleaning).toBe(1);
  });
});
