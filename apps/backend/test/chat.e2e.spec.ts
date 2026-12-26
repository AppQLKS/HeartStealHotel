import type { INestApplication } from '@nestjs/common';
import { client, createTestApp, resetState } from './app.js';
import { KnowledgeService } from '../src/knowledge/knowledge.service.js';
import { ChatService } from '../src/chat/chat.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('SCRUM-53 guest chat (simulated Gemini)', () => {
  let app: INestApplication;
  let api: ReturnType<typeof client>;
  let db: PrismaService;
  let token: string;
  let chat: ChatService;
  const ask = { message: 'Ăn sáng lúc nào?' };
  const answer = 'Ăn sáng từ 6 giờ.\nNhà hàng tại tầng một.';
  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
    chat = app.get(ChatService);
    db = app.get(PrismaService);
    await app.listen(0, '127.0.0.1');
  });
  beforeEach(async () => {
    await resetState(app);
    token = await api.guestToken('K4R92B');
    await db.knowledgeSource.deleteMany();
    const kb = app.get(KnowledgeService);
    vi.spyOn(kb, 'embed').mockResolvedValue([1, ...Array(767).fill(0)]);
    await kb.ingest({ id: 'demo', version: 1, public: true, deleted: false, text: answer, updatedAt: '2026-12-26T01:00:00Z' });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  afterAll(async () => { await db.knowledgeSource.deleteMany(); await app.close(); });

  it('enforces guest JWT and validates the question', async () => {
    await api.get('/me/chat', 'bad').expect(401);
    await api.post('/me/chat', ask, await api.staffToken()).expect(401);
    for (const message of ['   ', 123, 'a'.repeat(2001)]) await api.post('/me/chat', { message }, token).expect(400);
  });

  it('streams verified Vietnamese lines, stores once, and scopes ratings and history to the stay', async () => {
    vi.spyOn(chat, 'generate').mockImplementation(async function* () {
      yield 'Ăn sá'; yield 'ng từ 6 giờ.\n'; yield 'Nhà hàng tại tầng một.';
    });
    const res = await api.post('/me/chat', ask, token).expect(200).expect('Content-Type', /text\/plain.*utf-8/i);
    expect(res.text).toBe(answer);
    const messages = (await api.get('/me/chat', token)).body;
    expect(messages).toMatchObject([{ role: 'user', content: ask.message }, { role: 'assistant', content: answer }]);
    const other = await api.guestToken('X7M41Q');
    await api.get('/me/chat', other).expect(200, []);
    const path = '/me/chat/' + messages[1].id + '/rating';
    await api.patch(path, { helpful: true }, other).expect(404);
    await api.patch(path, { helpful: 'false' }, token).expect(400);
    await api.patch(path, { helpful: false }, token).expect(200, { helpful: false });
    expect(await db.chatLogs.count()).toBe(1);
    const rc = await api.staffToken();
    await api.post('/rooms/101/checkout', {}, rc).expect(200);
    await api.get('/me/chat', token).expect(401);
    const old = await db.stay.findFirstOrThrow({ where: { roomNumber: '101' } });
    await db.stay.create({ data: { roomNumber: '101', guestName: 'New', guests: 1, accessCode: 'ABC123',
      checkIn: old.checkIn, checkOut: old.checkOut } });
    await api.get('/me/chat', await api.guestToken('ABC123')).expect(200, []);
  });

  it('refuses off-topic questions and unsupported output', async () => {
    const generation = vi.spyOn(chat, 'generate').mockImplementation(async function* () { yield 'Giá 500 USD.'; });
    expect((await api.post('/me/chat', { message: 'Đầu tư chứng khoán?' }, token)).text).toContain('Xin lỗi');
    expect(generation).not.toHaveBeenCalled();
    expect((await api.post('/me/chat', ask, token)).text).toContain('Xin lỗi');
  });

  it('returns a friendly 429 before streaming and never logs a partial answer', async () => {
    const failure = Object.assign(new Error('private provider error'), { statusCode: 429 });
    vi.spyOn(chat, 'generate').mockImplementation(async function* () { yield ''; throw failure; });
    const res = await api.post('/me/chat', ask, token).expect(429);
    expect(res.text).toContain('thử lại');
    expect(res.text).not.toContain('private');
    expect(await db.chatLogs.count()).toBe(0);
  });

  it('handles the real SDK stream protocol with a fake Google HTTP endpoint', async () => {
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-only');
    const data = JSON.stringify({ candidates: [{ index: 0, content: { role: 'model',
      parts: [{ text: answer }] }, finishReason: 'STOP' }] });
    const http = vi.fn().mockResolvedValueOnce(new Response('data: ' + data + '\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    })).mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 429, message: 'busy', status: 'RESOURCE_EXHAUSTED' } }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', http);
    expect((await api.post('/me/chat', ask, token).expect(200)).text).toBe(answer);
    await api.post('/me/chat', ask, token).expect(429);
    expect(http).toHaveBeenCalledTimes(2);
    expect(await db.chatLogs.count()).toBe(1);
  });

  it('aborts a dropped HTTP stream without saving a partial turn', async () => {
    const cancelled = Promise.withResolvers<void>();
    vi.spyOn(chat, 'generate').mockImplementation(async function* (_, __, signal) {
      yield 'Ăn sáng từ 6 giờ.\n';
      await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
      cancelled.resolve();
    });
    const ctrl = new AbortController();
    const res = await fetch(await app.getUrl() + '/api/me/chat', { method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(ask) });
    expect((await res.body!.getReader().read()).done).toBe(false);
    ctrl.abort();
    await cancelled.promise;
    expect(await db.chatLogs.count()).toBe(0);
  });
});
