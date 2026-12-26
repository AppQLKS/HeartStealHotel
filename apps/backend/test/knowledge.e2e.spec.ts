import { KnowledgeService } from '../src/knowledge/knowledge.service.js';
import { client, createTestApp, resetState } from './app.js';
import request from 'supertest';
describe('SCRUM-29 knowledge', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>, api: ReturnType<typeof client>, token: string;
  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
    await resetState(app);
    token = await api.staffToken('MG-01');
  });
  afterAll(() => app.close());
  const data = { title: 'Breakfast', category: 'breakfast', content: '06:00', published: false };
  it('protects both drafts and writes', async () => {
    await api.get('/knowledge').expect(401);
    await api.get('/knowledge', await api.guestToken('K4R92B')).expect(401);
    await api.post('/knowledge', data, await api.staffToken('RC-01')).expect(403);
    await api.post('/knowledge', { ...data, title: ' ' }, token).expect(400);
    await api.post('/knowledge', { ...data, category: 'private' }, token).expect(400);
  });
  it('creates, publishes and removes a knowledge entry', async () => {
    const { body } = await api.post('/knowledge', data, token).expect(201);
    const path = '/knowledge/' + body.id;
    expect((await api.get('/knowledge', token)).body).toContainEqual(body);
    const sync = vi.spyOn(app.get(KnowledgeService), 'syncHotel').mockResolvedValue(undefined);
    await request(app.getHttpServer())
      .put('/api' + path)
      .set('Authorization', 'Bearer ' + token)
      .send({ ...data, published: true, content: '07:00' })
      .expect(200);
    expect((await api.get(path, token)).body).toMatchObject({ published: true, content: '07:00' });
    await api.delete(path, token).expect(204);
    await api.get(path, token).expect(404);
    expect(sync).toHaveBeenCalledTimes(2);
    sync.mockRestore();
  });
  it('exposes Swagger documentation', async () => {
    const { body } = await api.get('/docs-json').expect(200);
    expect(body.paths['/api/knowledge/{id}'].put.responses['200']).toBeDefined();
    expect(body.components.schemas.Entry.properties.category.enum).toContain('nearby');
  });
});
