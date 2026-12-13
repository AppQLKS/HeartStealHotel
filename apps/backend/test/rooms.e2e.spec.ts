import { INestApplication } from '@nestjs/common';
import { client, createTestApp, resetState } from './app.js';

const localDate = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('en-CA');
};

describe('Rooms & check-in (SCRUM-21, SCRUM-52)', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;

  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
  });
  beforeEach(() => resetState(app));
  afterAll(() => app.close());

  it('every department sees the room map, but room codes never appear in the list', async () => {
    await api.get('/rooms').expect(401);
    for (const id of ['RC-01', 'KT-02', 'HK-04', 'MG-01']) {
      const rooms = (await api.get('/rooms', await api.staffToken(id)).expect(200)).body;
      expect(rooms).toHaveLength(24);
      expect(rooms[0]).toMatchObject({ number: '101', floor: 1, status: 'OCCUPIED', stay: { guestName: 'Arthur Pendelton' } });
      expect(rooms.find((r: { number: string }) => r.number === '103').stay).toBeNull();
      expect(JSON.stringify(rooms)).not.toMatch(/accessCode|K4R/);
    }
  });

  it('only reception and managers see the code in room detail', async () => {
    const detail = (await api.get('/rooms/101', await api.staffToken('RC-01')).expect(200)).body;
    expect(detail.stay.accessCode).toBe('K4R-92B');
    const kitchen = (await api.get('/rooms/101', await api.staffToken('KT-02')).expect(200)).body;
    expect(kitchen.stay.accessCode).toBeUndefined();
    await api.get('/rooms/999', await api.staffToken('RC-01')).expect(404);
  });

  it('reception checks a guest in; the new code logs the guest into the app', async () => {
    const rc = await api.staffToken('RC-01');
    const res = (await api.post('/rooms/103/checkin', { guestName: '  Nguyễn   Văn An ', guests: 2, checkOut: localDate(3) }, rc).expect(201)).body;
    expect(res).toMatchObject({ number: '103', status: 'OCCUPIED', stay: { guestName: 'Nguyễn Văn An', guests: 2, checkIn: localDate(0), checkOut: localDate(3) } });
    expect(res.stay.accessCode).toMatch(/^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$/);

    const guest = await api.guestToken(res.stay.accessCode.toLowerCase());
    const me = (await api.get('/me', guest).expect(200)).body;
    expect(me).toMatchObject({ guest: { name: 'Nguyễn Văn An', guests: 2 }, room: { number: '103' } });
    expect(JSON.stringify(me)).not.toContain(res.stay.accessCode.replace('-', ''));

    // Phòng đã có khách không check-in lại được
    const again = await api.post('/rooms/103/checkin', { guestName: 'B', guests: 1, checkOut: localDate(1) }, rc).expect(409);
    expect(again.body.error).toBe('Room 103 is already occupied.');
  });

  it('rejects rooms that are not vacant and invalid input', async () => {
    const mg = await api.staffToken('MG-01');
    expect((await api.post('/rooms/105/checkin', { guestName: 'A', guests: 1, checkOut: localDate(1) }, mg).expect(409)).body.error).toBe(
      'Room 105 still needs cleaning.',
    );
    await api.post('/rooms/999/checkin', { guestName: 'A', guests: 1, checkOut: localDate(1) }, mg).expect(404);
    const bad = [
      { guestName: '   ', guests: 1, checkOut: localDate(1) },
      { guestName: 'x'.repeat(81), guests: 1, checkOut: localDate(1) },
      { guestName: 'A', guests: 0, checkOut: localDate(1) },
      { guestName: 'A', guests: 7, checkOut: localDate(1) },
      { guestName: 'A', guests: 1.5, checkOut: localDate(1) },
      { guestName: 'A', guests: 1, checkOut: localDate(0) },
      { guestName: 'A', guests: 1, checkOut: localDate(61) },
      { guestName: 'A', guests: 1, checkOut: '2026-02-30' },
      { guestName: 'A', guests: 1, checkOut: 'tomorrow' },
    ];
    for (const body of bad) await api.post('/rooms/108/checkin', body, mg).expect(400);
    const room = (await api.get('/rooms/108', mg).expect(200)).body;
    expect(room).toMatchObject({ status: 'VACANT', stay: null });
  });

  it('kitchen and housekeeping cannot check in or change codes', async () => {
    for (const id of ['KT-02', 'HK-04']) {
      const token = await api.staffToken(id);
      await api.post('/rooms/103/checkin', { guestName: 'A', guests: 1, checkOut: localDate(1) }, token).expect(403);
      await api.post('/rooms/101/code', {}, token).expect(403);
    }
  });

  it('rotating the code logs out devices that used the old one', async () => {
    const rc = await api.staffToken('RC-01');
    const oldGuest = await api.guestToken('K4R92B');
    const { accessCode } = (await api.post('/rooms/101/code', {}, rc).expect(200)).body;
    expect(accessCode).not.toBe('K4R-92B');
    await api.get('/me', oldGuest).expect(401);
    await api.post('/auth/guest', { code: 'K4R92B' }).expect(401);
    await api.get('/me', await api.guestToken(accessCode)).expect(200);
    await api.post('/rooms/103/code', {}, rc).expect(404);
  });
});
