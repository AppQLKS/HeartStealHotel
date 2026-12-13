import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

describe('Staff accounts (RBAC: manager only)', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;

  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
  });
  beforeEach(() => resetState(app));
  afterAll(() => app.close());

  it('only managers can manage staff accounts; hashes never leave the server', async () => {
    for (const id of ['RC-01', 'KT-02', 'HK-04']) {
      const res = await api.get('/staff', await api.staffToken(id)).expect(403);
      expect(res.body.error).toBe('Your role cannot do this.');
    }
    await api.get('/staff').expect(401);

    const list = (await api.get('/staff', await api.staffToken('MG-01')).expect(200)).body;
    expect(list.map((s: { department: string }) => s.department)).toEqual(['RECEPTION', 'KITCHEN', 'HOUSEKEEPING', 'HOUSEKEEPING', 'MANAGER']);
    expect(list.find((s: { id: string }) => s.id === 'KT-02').activeTasks).toBe(2);
    expect(JSON.stringify(list)).not.toMatch(/scrypt|passwordHash/);
  });

  it('a manager adds a staff member who can then sign in', async () => {
    const manager = await api.staffToken('MG-01');
    const bad = [
      { name: '', email: 'a@b.vn', department: 'KITCHEN', password: 'longenough' },
      { name: 'An', email: 'not-an-email', department: 'KITCHEN', password: 'longenough' },
      { name: 'An', email: 'an@heartsteal.vn', department: 'SPA', password: 'longenough' },
      { name: 'An', email: 'an@heartsteal.vn', department: 'KITCHEN', password: 'short' },
    ];
    for (const body of bad) await api.post('/staff', body, manager).expect(400);
    await api.post('/staff', { name: 'X', email: 'MARCO@heartsteal.vn', department: 'KITCHEN', password: 'longenough' }, manager).expect(409);

    const hoa = (await api.post('/staff', { name: '  Lê   Hoa ', email: 'Hoa@HeartSteal.vn', department: 'HOUSEKEEPING', password: 'hoa-secret-1' }, manager).expect(201)).body;
    expect(hoa).toMatchObject({ id: 'HK-06', name: 'Lê Hoa', email: 'hoa@heartsteal.vn', active: true, activeTasks: 0 });

    const login = await api.post('/auth/staff', { login: 'hoa@heartsteal.vn', password: 'hoa-secret-1' }).expect(201);
    expect(login.body.staff.id).toBe('HK-06');
    const kt = (await api.post('/staff', { name: 'Bao', email: 'bao@heartsteal.vn', department: 'KITCHEN', password: 'bao-secret-1' }, manager).expect(201)).body;
    expect(kt.id).toBe('KT-03');
  });

  it('reset password signs the staff member out everywhere', async () => {
    const manager = await api.staffToken('MG-01');
    const soraia = await api.staffToken('HK-05');
    await api.post('/staff/HK-05/password', { password: 'short' }, manager).expect(400);
    await api.post('/staff/HK-05/password', { password: 'new-pass-2026' }, manager).expect(200);

    await api.get('/auth/staff/me', soraia).expect(401);
    await api.post('/auth/staff', { login: 'HK-05', password: 'shift2026' }).expect(401);
    await api.post('/auth/staff', { login: 'HK-05', password: 'new-pass-2026' }).expect(201);
  });

  it('locking an account signs it out and returns its tasks to the queue', async () => {
    const prisma = app.get(PrismaService);
    const manager = await api.staffToken('MG-01');
    const marco = await api.staffToken('KT-02');
    expect((await prisma.serviceRequest.findUniqueOrThrow({ where: { id: 410 } })).assignedToId).toBe('KT-02');

    const off = await api.post('/staff/KT-02/active', { active: false }, manager).expect(200);
    expect(off.body).toMatchObject({ active: false, activeTasks: 0 });
    await api.get('/auth/staff/me', marco).expect(401);
    await api.post('/auth/staff', { login: 'KT-02', password: 'shift2026' }).expect(401);

    const req410 = await prisma.serviceRequest.findUniqueOrThrow({ where: { id: 410 }, include: { history: { orderBy: { id: 'desc' }, take: 1 } } });
    expect(req410).toMatchObject({ status: 'PENDING', assignedToId: null });
    expect(req410.history[0]).toMatchObject({ status: 'PENDING', byId: 'MG-01', reason: 'Staff account deactivated' });

    await api.post('/staff/KT-02/active', { active: true }, manager).expect(200);
    await api.post('/auth/staff', { login: 'KT-02', password: 'shift2026' }).expect(201);
    await api.post('/staff/KT-02/active', { active: 'no' }, manager).expect(400);
  });

  it('keeps at least one active manager and nobody locks themselves out', async () => {
    const manager = await api.staffToken('MG-01');
    await api.post('/staff/MG-01/active', { active: false }, manager).expect(409);
    await api.patch('/staff/MG-01', { department: 'RECEPTION' }, manager).expect(409);
    await api.patch('/staff/ZZ-99', { name: 'X' }, manager).expect(404);

    const edited = (await api.patch('/staff/RC-01', { name: 'Maya Lin-Tran', department: 'MANAGER' }, manager).expect(200)).body;
    expect(edited).toMatchObject({ name: 'Maya Lin-Tran', department: 'MANAGER' });
    const maya = await api.staffToken('RC-01');
    await api.patch('/staff/RC-01', { department: 'RECEPTION' }, maya).expect(409); // tự đổi chính mình
    await api.patch('/staff/RC-01', { department: 'RECEPTION' }, manager).expect(200);
    // Đổi bộ phận -> token mang bộ phận cũ hết hiệu lực
    await api.get('/auth/staff/me', maya).expect(401);
    await api.patch('/staff/RC-01', { email: 'david@heartsteal.vn' }, manager).expect(409);
  });

  it('documents the auth and staff routes in Swagger with bearer schemes', async () => {
    const doc = (await api.get('/docs-json').expect(200)).body;
    expect(Object.keys(doc.components.securitySchemes)).toEqual(expect.arrayContaining(['staff', 'guest']));
    expect(doc.paths['/api/staff'].get.security).toEqual([{ staff: [] }]);
    expect(doc.paths['/api/me'].get.security).toEqual([{ guest: [] }]);
    expect(doc.paths['/api/auth/guest'].post).toBeDefined();
  });
});
