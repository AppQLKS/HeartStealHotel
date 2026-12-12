import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

describe('Request queue & claim lock (SCRUM-26)', () => {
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

  it('scopes the queue by department: kitchen only sees FOOD, housekeeping sees HOUSEKEEPING/AMENITY, reception & manager see all', async () => {
    await api.get('/requests').expect(401);
    await api.get('/requests', await api.guestToken('K4R92B')).expect(401);

    const kt = await api.staffToken('KT-02');
    const hk = await api.staffToken('HK-04');
    const rc = await api.staffToken('RC-01');
    const mg = await api.staffToken('MG-01');

    // Bếp chỉ thấy đơn FOOD, không thấy yêu cầu dọn phòng / vật dụng
    const kitchenList = (await api.get('/requests', kt).expect(200)).body;
    expect(kitchenList.length).toBe(5);
    expect(kitchenList.every((r: { type: string }) => r.type === 'FOOD')).toBe(true);
    expect(kitchenList.find((r: { id: number }) => r.id === 412)).toMatchObject({
      roomNumber: '204',
      department: 'KITCHEN',
      status: 'PENDING',
      assignedTo: null,
      items: [
        { name: 'Truffle Wagyu Burger', qty: 1, price: 28, menuItemId: 'm5' },
        { name: 'Sparkling Mineral Water', qty: 1, price: 7, menuItemId: 'm6' },
      ],
    });
    expect(JSON.stringify(kitchenList)).not.toMatch(/passwordHash|email/);

    // Bếp cố truyền ?department=HOUSEKEEPING vẫn không thấy gì
    expect((await api.get('/requests?department=HOUSEKEEPING', kt).expect(200)).body).toEqual([]);
    await api.get('/requests/411', kt).expect(403);

    // Buồng phòng chỉ thấy HOUSEKEEPING & AMENITY
    const hkList = (await api.get('/requests', hk).expect(200)).body;
    expect(hkList.length).toBe(4);
    expect(hkList.every((r: { type: string }) => r.type === 'HOUSEKEEPING' || r.type === 'AMENITY')).toBe(true);
    expect((await api.get('/requests?department=KITCHEN', hk).expect(200)).body).toEqual([]);
    await api.get('/requests/412', hk).expect(403);

    // Lễ tân và Quản lý thấy tất cả, có thể lọc theo bộ phận / trạng thái / phòng
    const allRc = (await api.get('/requests', rc).expect(200)).body;
    const allMg = (await api.get('/requests', mg).expect(200)).body;
    expect(allRc).toHaveLength(9);
    expect(allMg).toHaveLength(9);

    const pendingHk = (await api.get('/requests?department=HOUSEKEEPING&status=PENDING', rc).expect(200)).body;
    expect(pendingHk.map((r: { id: number }) => r.id)).toEqual([411, 409]);

    const room204 = (await api.get('/requests?room=204', mg).expect(200)).body;
    expect(room204.every((r: { roomNumber: string }) => r.roomNumber === '204')).toBe(true);

    await api.get('/requests?status=INVALID', rc).expect(400);
    await api.get('/requests?department=SPA', rc).expect(400);
    await api.get('/requests/99999', rc).expect(404);
    await api.get('/requests/not-a-number', rc).expect(404);
  });

  it('prevents double-claiming: two staff claiming concurrently results in one 200 and one 409', async () => {
    const kt = await api.staffToken('KT-02');
    const hk4 = await api.staffToken('HK-04');
    const hk5 = await api.staffToken('HK-05');

    // Sai bộ phận -> 403
    expect((await api.post('/requests/409/claim', {}, kt).expect(403)).body.error).toBe('This is a housekeeping task.');
    expect((await api.post('/requests/412/claim', {}, hk4).expect(403)).body.error).toBe('This is a kitchen task.');

    // Hai nhân viên buồng phòng bấm Nhận việc cùng lúc trên #409
    const [r1, r2] = await Promise.all([api.post('/requests/409/claim', {}, hk4), api.post('/requests/409/claim', {}, hk5)]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winner = r1.status === 200 ? r1 : r2;
    const loser = r1.status === 409 ? r1 : r2;
    expect(winner.body).toMatchObject({ id: 409, status: 'IN_PROGRESS' });
    expect(winner.body.assignedTo).not.toBeNull();
    expect(winner.body.claimedAt).toBeTruthy();
    expect(winner.body.history.at(-1)).toMatchObject({ status: 'IN_PROGRESS', by: { id: winner.body.assignedTo.id } });
    expect(loser.body.error).toContain('Already claimed by');

    // Việc đang làm hoặc đã xong không nhận lại được
    await api.post('/requests/305/claim', {}, hk5).expect(409);
    await api.post('/requests/407/claim', {}, hk5).expect(409);
    await api.post('/requests/99999/claim', {}, hk4).expect(404);
  });

  it('matches staff deactivation: tasks returned to the queue can be claimed again', async () => {
    const mg = await api.staffToken('MG-01');
    const rc = await api.staffToken('RC-01');

    // Khoá KT-02 -> #410 (đang IN_PROGRESS) tự trả về PENDING
    await api.post('/staff/KT-02/active', { active: false }, mg).expect(200);

    const reclaimed = (await api.post('/requests/410/claim', {}, rc).expect(200)).body;
    expect(reclaimed).toMatchObject({
      id: 410,
      status: 'IN_PROGRESS',
      assignedTo: { id: 'RC-01', name: 'Maya Lin' },
    });
  });

  it('only the assigned staff member or a manager can complete a task', async () => {
    const kt = await api.staffToken('KT-02');
    const hk4 = await api.staffToken('HK-04');
    const hk5 = await api.staffToken('HK-05');
    const rc = await api.staffToken('RC-01');
    const mg = await api.staffToken('MG-01');

    // Chưa nhận việc (PENDING) -> không hoàn tất được (409)
    await api.patch('/requests/412/status', { status: 'COMPLETED' }, kt).expect(409);

    // #305 do HK-04 nhận: HK-05, RC-01, KT-02 đều bị 403
    expect((await api.patch('/requests/305/status', { status: 'COMPLETED' }, hk5).expect(403)).body.error).toBe(
      'Only the assigned staff member can complete this task.',
    );
    await api.patch('/requests/305/status', { status: 'COMPLETED' }, rc).expect(403);
    await api.patch('/requests/305/status', { status: 'COMPLETED' }, kt).expect(403);

    // Người đã nhận (HK-04) hoàn tất thành công
    const doneByOwner = (await api.patch('/requests/305/status', { status: 'COMPLETED' }, hk4).expect(200)).body;
    expect(doneByOwner).toMatchObject({ id: 305, status: 'COMPLETED' });
    expect(doneByOwner.completedAt).toBeTruthy();
    expect(doneByOwner.history.at(-1)).toMatchObject({ status: 'COMPLETED', by: { id: 'HK-04' } });

    // Quản lý (MG-01) có thể hoàn tất việc của nhân viên khác (#410 do KT-02 nhận)
    const doneByManager = (await api.patch('/requests/410/status', { status: 'COMPLETED' }, mg).expect(200)).body;
    expect(doneByManager).toMatchObject({ id: 410, status: 'COMPLETED' });
    expect(doneByManager.history.at(-1)).toMatchObject({ status: 'COMPLETED', by: { id: 'MG-01' } });
  });

  it('completing a turnover cleaning request resets the room from CLEANING to VACANT', async () => {
    const hk4 = await api.staffToken('HK-04');
    const rc = await api.staffToken('RC-01');

    // Phòng 105 đang CLEANING với yêu cầu #411 (kind='turnover')
    expect((await prisma.room.findUniqueOrThrow({ where: { number: '105' } })).status).toBe('CLEANING');

    await api.post('/requests/411/claim', {}, hk4).expect(200);
    expect((await prisma.room.findUniqueOrThrow({ where: { number: '105' } })).status).toBe('CLEANING');

    const completed = (await api.patch('/requests/411/status', { status: 'COMPLETED' }, hk4).expect(200)).body;
    expect(completed).toMatchObject({ id: 411, kind: 'turnover', status: 'COMPLETED' });
    expect((await prisma.room.findUniqueOrThrow({ where: { number: '105' } })).status).toBe('VACANT');

    // Luồng đầy đủ: lễ tân check-out phòng 101 -> tạo turnover -> buồng phòng dọn xong -> phòng 101 về VACANT
    const { turnoverRequestId } = (await api.post('/rooms/101/checkout', {}, rc).expect(200)).body;
    expect((await prisma.room.findUniqueOrThrow({ where: { number: '101' } })).status).toBe('CLEANING');

    await api.post(`/requests/${turnoverRequestId}/claim`, {}, hk4).expect(200);
    await api.patch(`/requests/${turnoverRequestId}/status`, { status: 'COMPLETED' }, hk4).expect(200);
    expect((await prisma.room.findUniqueOrThrow({ where: { number: '101' } })).status).toBe('VACANT');
  });

  it('supports releasing a claimed task, cancelling by supervisors, and rejects invalid payloads', async () => {
    const kt = await api.staffToken('KT-02');
    const hk4 = await api.staffToken('HK-04');
    const hk5 = await api.staffToken('HK-05');
    const rc = await api.staffToken('RC-01');

    // Người không nhận không thể trả việc
    await api.patch('/requests/305/status', { status: 'PENDING' }, hk5).expect(403);

    // Người đã nhận trả việc về hàng chờ -> đồng nghiệp nhận lại được
    const released = (await api.patch('/requests/305/status', { status: 'PENDING', reason: 'Shift handover' }, hk4).expect(200)).body;
    expect(released).toMatchObject({ id: 305, status: 'PENDING', assignedTo: null, claimedAt: null });
    expect(released.history.at(-1)).toMatchObject({ status: 'PENDING', by: { id: 'HK-04' }, reason: 'Shift handover' });
    await api.post('/requests/305/claim', {}, hk5).expect(200);

    // Chỉ Lễ tân / Quản lý được huỷ
    await api.patch('/requests/412/status', { status: 'CANCELLED', reason: 'Out of stock' }, kt).expect(403);
    const cancelled = (await api.patch('/requests/412/status', { status: 'CANCELLED', reason: '  Guest cancelled  ' }, rc).expect(200)).body;
    expect(cancelled).toMatchObject({ id: 412, status: 'CANCELLED' });
    expect(cancelled.history.at(-1)).toMatchObject({ status: 'CANCELLED', by: { id: 'RC-01' }, reason: 'Guest cancelled' });

    // Không thể huỷ đơn đã hoàn tất
    await api.patch('/requests/407/status', { status: 'CANCELLED' }, rc).expect(409);

    // Dữ liệu sai -> 400
    await api.patch('/requests/411/status', {}, rc).expect(400);
    await api.patch('/requests/411/status', { status: 'IN_PROGRESS' }, rc).expect(400);
    await api.patch('/requests/411/status', { status: 'CANCELLED', reason: 'x'.repeat(201) }, rc).expect(400);
    await api.patch('/requests/99999/status', { status: 'CANCELLED' }, rc).expect(404);
  });

  it('documents request queue routes in Swagger', async () => {
    const doc = (await api.get('/docs-json').expect(200)).body;
    expect(doc.paths['/api/requests'].get.security).toEqual([{ staff: [] }]);
    expect(doc.paths['/api/requests/{id}/claim'].post.security).toEqual([{ staff: [] }]);
    expect(doc.paths['/api/requests/{id}/status'].patch.security).toEqual([{ staff: [] }]);
  });
});
