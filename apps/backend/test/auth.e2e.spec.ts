import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

describe('Auth (JWT)', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;

  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
  });
  beforeEach(() => resetState(app));
  afterAll(() => app.close());

  describe('guest room code', () => {
    it('logs in with a valid code (dash, lowercase) without leaking the code', async () => {
      const res = await api.post('/auth/guest', { code: 'a8k-92p' }).expect(201);
      expect(res.body.token.split('.')).toHaveLength(3); // JWT
      expect(res.body.room.number).toBe('305');
      expect(res.body.guest.name).toBe('Elena Rostova');
      expect(JSON.stringify(res.body)).not.toContain('A8K92P');
    });

    it('rejects a wrong code (401) and a malformed code (400)', async () => {
      await api.post('/auth/guest', { code: 'ZZZ999' }).expect(401);
      await api.post('/auth/guest', { code: 'AB' }).expect(400);
      await api.post('/auth/guest', {}).expect(400);
    });

    it('/me needs a guest token and returns only its own stay', async () => {
      await api.get('/me').expect(401);
      const token = await api.guestToken('X7M41Q');
      const me = await api.get('/me', token).expect(200);
      expect(me.body.room.number).toBe('204');
      expect(me.body.stay.checkIn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Token nhân viên không dùng được cho route của khách
      await api.get('/me', await api.staffToken()).expect(401);
    });

    it('invalidates the token when the room code changes or the guest checks out', async () => {
      const prisma = app.get(PrismaService);
      const token = await api.guestToken('K4R92B');
      await api.get('/me', token).expect(200);
      // Lễ tân đổi mã (codeVersion tăng) -> token cũ hết hiệu lực
      await prisma.stay.updateMany({ where: { roomNumber: '101', active: true }, data: { codeVersion: { increment: 1 }, accessCode: 'NEW234' } });
      await api.get('/me', token).expect(401);
      await api.post('/auth/guest', { code: 'K4R92B' }).expect(401);

      const fresh = await api.guestToken('NEW234');
      await prisma.stay.updateMany({ where: { roomNumber: '101', active: true }, data: { active: false, accessCode: null } });
      await api.get('/me', fresh).expect(401);
    });

    it('logout invalidates only that token', async () => {
      const a = await api.guestToken('P9T31W');
      const b = await api.guestToken('P9T31W');
      await api.post('/auth/guest/logout', {}, a).expect(204);
      await api.get('/me', a).expect(401);
      await api.get('/me', b).expect(200);
      await api.post('/auth/guest/logout', {}, 'garbage').expect(204);
    });

    it('locks out after 5 wrong attempts, even for a correct code', async () => {
      for (let i = 0; i < 5; i++) await api.post('/auth/guest', { code: 'WRONG1' }).expect(401);
      const res = await api.post('/auth/guest', { code: 'M2V84N' }).expect(429);
      expect(res.body.error).toMatch(/Too many attempts/);
    });
  });

  describe('staff login', () => {
    it('signs in by staff ID or email (any case) and hides the password hash', async () => {
      const byId = await api.post('/auth/staff', { login: 'hk-04', password: 'shift2026' }).expect(201);
      expect(byId.body.staff).toEqual({ id: 'HK-04', name: 'Minh Anh', email: 'minhanh@heartsteal.vn', department: 'HOUSEKEEPING', active: true });
      const byEmail = await api.post('/auth/staff', { login: 'MAYA@heartsteal.vn', password: 'shift2026' }).expect(201);
      expect(byEmail.body.staff.id).toBe('RC-01');

      const me = await api.get('/auth/staff/me', byId.body.token).expect(200);
      expect(me.body.staff.id).toBe('HK-04');
      expect(JSON.stringify(me.body)).not.toMatch(/scrypt|passwordHash|tokenVersion/);
    });

    it('rejects wrong credentials with one message and missing fields with 400', async () => {
      const wrong = await api.post('/auth/staff', { login: 'RC-01', password: 'nope' }).expect(401);
      const nobody = await api.post('/auth/staff', { login: 'XX-99', password: 'shift2026' }).expect(401);
      expect(wrong.body.error).toBe('Staff ID or password is incorrect.');
      expect(nobody.body.error).toBe(wrong.body.error);
      const missing = await api.post('/auth/staff', { login: 'RC-01' }).expect(400);
      expect(missing.body.error).toBe('Enter your staff ID and password.');
    });

    it('checks the department picked at sign-in; managers may enter any department', async () => {
      await api.post('/auth/staff', { login: 'KT-02', password: 'shift2026', department: 'HOUSEKEEPING' }).expect(403);
      await api.post('/auth/staff', { login: 'KT-02', password: 'shift2026', department: 'KITCHEN' }).expect(201);
      await api.post('/auth/staff', { login: 'MG-01', password: 'shift2026', department: 'KITCHEN' }).expect(201);
    });

    it('logout revokes the token; guest tokens are refused on staff routes', async () => {
      const token = await api.staffToken('RC-01');
      await api.post('/auth/staff/logout', {}, token).expect(204);
      await api.get('/auth/staff/me', token).expect(401);
      await api.get('/auth/staff/me', await api.guestToken('A8K92P')).expect(401);
    });

    it('locks out after 5 wrong passwords', async () => {
      for (let i = 0; i < 5; i++) await api.post('/auth/staff', { login: 'RC-01', password: 'bad' }).expect(401);
      await api.post('/auth/staff', { login: 'RC-01', password: 'shift2026' }).expect(429);
    });
  });
});
