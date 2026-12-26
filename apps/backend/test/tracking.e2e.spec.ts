import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import { once } from 'node:events';
import { client, createTestApp, resetState } from './app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { FirebasePush } from '../src/requests/firebase-push.js';

describe('SCRUM-28 Socket.IO and push routing', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;
  let db: PrismaService;
  let url: string;
  const sockets: Socket[] = [];
  const device = { token: 'test-fcm-device-'.repeat(5) };
  const connect = (token: string) => {
    const socket = io(url, { auth: { token, roomNumber: '204' }, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    return socket;
  };
  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
    db = app.get(PrismaService);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });
  beforeEach(() => resetState(app));
  afterEach(() => { sockets.splice(0).forEach(s => s.disconnect()); vi.restoreAllMocks(); });
  afterAll(() => app.close());

  it('restricts staff queue subscriptions and signals new housekeeping requests', async () => {
    const subscribe = (token: string) => {
      const socket = io(url, { auth: { token, queue: 'HOUSEKEEPING' }, transports: ['websocket'], reconnection: false });
      sockets.push(socket);
      return socket;
    };
    await once(subscribe(await api.staffToken('KT-02')), 'connect_error');
    const socket = subscribe(await api.staffToken('HK-04'));
    await once(socket, 'connect');
    const signal = once(socket, 'queue.changed');
    await api.post('/me/requests', { type: 'HOUSEKEEPING', service: 'clean_now' }, await api.guestToken('K4R92B')).expect(201);
    expect(await signal).toEqual([]);
  });

  it('rejects bad or staff tokens', async () => {
    await once(connect('invalid'), 'connect_error');
    await once(connect(await api.staffToken()), 'connect_error');
    await api.post('/me/devices', device).expect(401);
  });

  it('only notifies the correct stay after one winning claim and refreshes on reconnect', async () => {
    const guest = await api.guestToken('X7M41Q');
    const other = await api.guestToken('K4R92B');
    const staff = await api.staffToken('KT-02');
    const push = vi.spyOn(app.get(FirebasePush), 'send').mockResolvedValue(true);
    await api.post('/me/devices', device, guest).expect(204);
    await api.post('/me/devices', { token: device.token + 'x' }, other).expect(204);
    const a = connect(guest);
    const b = connect(other);
    await Promise.all([once(a, 'connect'), once(b, 'connect')]);
    const events = vi.fn();
    const foreign = vi.fn();
    a.on('request.updated', events);
    b.on('request.updated', foreign);
    const claim = () => api.post('/requests/412/claim', {}, staff);
    const results = await Promise.all([claim(), claim()]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    await vi.waitFor(() => expect(events).toHaveBeenCalledTimes(1));
    expect(events).toHaveBeenCalledWith({ requestId: 412, status: 'IN_PROGRESS', eventId: expect.any(Number) });
    expect(push).toHaveBeenCalledWith(device.token, 'IN_PROGRESS');
    expect(push).toHaveBeenCalledTimes(1);
    a.disconnect();
    await api.patch('/requests/412/status', { status: 'COMPLETED' }, staff).expect(200);
    await once(a.connect(), 'connect');
    const rows = (await api.get('/me/requests', guest)).body;
    expect(rows.find((r: { id: number }) => r.id === 412).status).toBe('COMPLETED');
    expect(foreign).not.toHaveBeenCalled();
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('rebinds a token, removes it on logout and refuses a stale socket', async () => {
    const guest = await api.guestToken('X7M41Q');
    const other = await api.guestToken('K4R92B');
    await api.post('/me/devices', device, other).expect(204);
    await api.post('/me/devices', device, guest).expect(204);
    expect(await db.pushDevice.count()).toBe(1);
    const socket = connect(guest);
    await once(socket, 'connect');
    const events = vi.fn();
    socket.on('request.updated', events);
    await api.post('/auth/guest/logout', {}, guest).expect(204);
    expect(await db.pushDevice.count()).toBe(0);
    await api.post('/requests/412/claim', {}, await api.staffToken('KT-02')).expect(200);
    await vi.waitFor(() => expect(socket.connected).toBe(false));
    expect(events).not.toHaveBeenCalled();
  });

  it('unlinks devices on permission withdrawal, code rotation and checkout', async () => {
    const rc = await api.staffToken();
    let token = await api.guestToken('K4R92B');
    await api.post('/me/devices', device, token).expect(204);
    await api.delete('/me/devices', token).expect(204);
    expect(await db.pushDevice.count()).toBe(0);
    await api.post('/me/devices', device, token).expect(204);
    const code = (await api.post('/rooms/101/code', {}, rc)).body.accessCode;
    expect(await db.pushDevice.count()).toBe(0);
    token = await api.guestToken(code);
    await api.post('/me/devices', device, token).expect(204);
    await api.post('/rooms/101/checkout', {}, rc).expect(200);
    expect(await db.pushDevice.count()).toBe(0);
  });
});
