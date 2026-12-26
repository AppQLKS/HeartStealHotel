import { client, createTestApp, resetState } from './app.js';

describe('SCRUM-24 dining', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>, api: ReturnType<typeof client>, token: string;
  beforeAll(async () => {
    app = await createTestApp();
    api = client(app);
  });
  beforeEach(async () => {
    await resetState(app);
    token = await api.guestToken('K4R92B');
  });
  afterAll(() => app.close());
  it('validates menu prices, quantities, saves history and isolates stays', async () => {
    const [m] = (await api.get('/menu?available=true', token).expect(200)).body;
    const item = { id: m.id, price: m.price, qty: 2 };
    const send = (i: typeof item) => api.post('/me/food', { items: [i], note: 'ít cay' }, token);
    await send({ ...item, qty: -1 }).expect(400);
    await send({ ...item, price: 0 }).expect(409);
    const { id } = (await send(item).expect(201)).body;

    const history = (await api.get('/me/requests', token).expect(200)).body;
    expect(history[0]).toMatchObject({
      id,
      type: 'FOOD',
      note: 'ít cay',
      items: [{ name: m.name, qty: 2, price: m.price }],
    });
    const other = await api.guestToken('P9T31W');
    expect((await api.get('/me/requests', other)).body.some((x: { id: number }) => x.id === id)).toBe(false);
    await api.post('/me/food', { items: [item, item], note: '' }, token).expect(409);
    await api.post('/me/food', { items: [], note: '' }, token).expect(400);
  });
});
