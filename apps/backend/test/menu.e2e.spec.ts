import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { client, createTestApp, resetState } from './app.js';

describe('Menu management (SCRUM-23)', () => {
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

  it('both guests and all staff departments can read the menu sorted by category', async () => {
    await api.get('/menu').expect(401);

    const guest = await api.guestToken('K4R92B');
    const guestMenu = (await api.get('/menu', guest).expect(200)).body;
    expect(guestMenu).toHaveLength(6);
    expect(guestMenu.map((m: { category: string }) => m.category)).toEqual([
      'breakfast',
      'breakfast',
      'local',
      'local',
      'drinks',
      'drinks',
    ]);
    expect(guestMenu[0]).toMatchObject({
      id: 'm3',
      name: 'Sourdough Avocado Toast',
      price: 15,
      prepMinutes: 12,
      category: 'breakfast',
      available: true,
    });

    for (const id of ['RC-01', 'KT-02', 'HK-04', 'MG-01']) {
      const staffMenu = (await api.get('/menu', await api.staffToken(id)).expect(200)).body;
      expect(staffMenu).toEqual(guestMenu);
    }

    // Lọc theo danh mục và chi tiết từng món
    const drinks = (await api.get('/menu?category=drinks', guest).expect(200)).body;
    expect(drinks.map((m: { id: string }) => m.id)).toEqual(['m2', 'm6']);
    await api.get('/menu?category=spa', guest).expect(400);
    await api.get('/menu?available=maybe', guest).expect(400);

    const detail = (await api.get('/menu/m1', guest).expect(200)).body;
    expect(detail).toMatchObject({ id: 'm1', name: 'Tenderloin Beef Pho', price: 18, available: true });
    await api.get('/menu/m999', guest).expect(404);

    // Token khách đã đăng xuất không đọc được thực đơn nữa
    await api.post('/auth/guest/logout', {}, guest).expect(204);
    await api.get('/menu', guest).expect(401);
  });

  it('kitchen and housekeeping get 403 when modifying the menu; guests get 401', async () => {
    const sample = { name: 'Iced Matcha', price: 8, prepMinutes: 5, category: 'drinks' };

    for (const id of ['KT-02', 'HK-04']) {
      const token = await api.staffToken(id);
      expect((await api.post('/menu', sample, token).expect(403)).body.error).toBe('Your role cannot do this.');
      expect((await api.patch('/menu/m1', { price: 20 }, token).expect(403)).body.error).toBe('Your role cannot do this.');
      expect((await api.patch('/menu/m1/available', { available: false }, token).expect(403)).body.error).toBe('Your role cannot do this.');
      expect((await api.delete('/menu/m3', token).expect(403)).body.error).toBe('Your role cannot do this.');
    }

    const guest = await api.guestToken('K4R92B');
    await api.post('/menu', sample, guest).expect(401);
    await api.patch('/menu/m1', { price: 20 }, guest).expect(401);
    await api.patch('/menu/m1/available', { available: false }, guest).expect(401);
    await api.delete('/menu/m3', guest).expect(401);
  });

  it('rejects invalid menu input with 400', async () => {
    const manager = await api.staffToken('MG-01');
    const badCreates = [
      {},
      { name: '   ', price: 10, prepMinutes: 5, category: 'local' },
      { name: 'x'.repeat(81), price: 10, prepMinutes: 5, category: 'local' },
      { name: 'Pho', description: 'x'.repeat(241), price: 10, prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: 0, prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: -5, prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: 0.001, prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: 100001, prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: '10', prepMinutes: 5, category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: 0, category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: -2, category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: 5.5, category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: 241, category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: '5', category: 'local' },
      { name: 'Pho', price: 10, prepMinutes: 5, category: 'dessert' },
      { name: 'Pho', price: 10, prepMinutes: 5, category: 'local', image: 'not-a-url' },
      { name: 'Pho', price: 10, prepMinutes: 5, category: 'local', image: 'javascript:alert(1)' },
      { name: 'Pho', price: 10, prepMinutes: 5, category: 'local', available: 'yes' },
    ];

    for (const body of badCreates) {
      await api.post('/menu', body, manager).expect(400);
    }

    await api.patch('/menu/m1/available', { available: 'no' }, manager).expect(400);
    await api.patch('/menu/m1', { price: 0 }, manager).expect(400);
    await api.patch('/menu/m1', { prepMinutes: 0 }, manager).expect(400);
    await api.patch('/menu/m1', { category: 'invalid' }, manager).expect(400);
    await api.patch('/menu/m1', { image: 'ftp://example.com/pho.jpg' }, manager).expect(400);

    expect(await prisma.menuItem.count()).toBe(6);
  });

  it('reception and managers can create, edit, and toggle availability with immediate sync to guests', async () => {
    const reception = await api.staffToken('RC-01');
    const manager = await api.staffToken('MG-01');
    const guest = await api.guestToken('K4R92B');

    const created = (
      await api
        .post(
          '/menu',
          {
            name: '  Bánh   Mì  Ốp La ',
            description: '  Baguette giòn, 2 trứng ốp la  ',
            price: 9.5,
            prepMinutes: 10,
            category: 'breakfast',
            image: 'https://example.com/banh-mi.jpg',
          },
          reception,
        )
        .expect(201)
    ).body;

    expect(created).toEqual({
      id: 'm7',
      name: 'Bánh Mì Ốp La',
      description: 'Baguette giòn, 2 trứng ốp la',
      price: 9.5,
      prepMinutes: 10,
      category: 'breakfast',
      image: 'https://example.com/banh-mi.jpg',
      available: true,
    });

    // Khách thấy ngay món mới
    const afterCreate = (await api.get('/menu', guest).expect(200)).body;
    expect(afterCreate.find((m: { id: string }) => m.id === 'm7')).toEqual(created);

    // Quản lý sửa thông tin & xoá ảnh về null
    const edited = (
      await api
        .patch('/menu/m7', { name: 'Bánh Mì Đặc Biệt', price: 11.25, prepMinutes: 12, category: 'local', image: null }, manager)
        .expect(200)
    ).body;
    expect(edited).toMatchObject({
      id: 'm7',
      name: 'Bánh Mì Đặc Biệt',
      price: 11.25,
      prepMinutes: 12,
      category: 'local',
      image: null,
      available: true,
    });

    // Tắt còn hàng -> đọc lại thấy available=false ngay lập tức
    const off = (await api.patch('/menu/m7/available', { available: false }, reception).expect(200)).body;
    expect(off.available).toBe(false);

    const guestSeesOff = (await api.get('/menu', guest).expect(200)).body;
    expect(guestSeesOff.find((m: { id: string }) => m.id === 'm7').available).toBe(false);

    const onlyAvailable = (await api.get('/menu?available=true', guest).expect(200)).body;
    expect(onlyAvailable.some((m: { id: string }) => m.id === 'm7')).toBe(false);

    const onlyUnavailable = (await api.get('/menu?available=false', guest).expect(200)).body;
    expect(onlyUnavailable.map((m: { id: string }) => m.id)).toEqual(['m7']);

    // Bật lại còn hàng
    const on = (await api.patch('/menu/m7/available', { available: true }, manager).expect(200)).body;
    expect(on.available).toBe(true);

    // Không tìm thấy -> 404
    await api.patch('/menu/m999', { price: 10 }, manager).expect(404);
    await api.patch('/menu/m999/available', { available: false }, manager).expect(404);
    await api.delete('/menu/m999', manager).expect(404);
  });

  it('deletes unused items and hides items already referenced in past orders', async () => {
    const manager = await api.staffToken('MG-01');
    const guest = await api.guestToken('K4R92B');

    // m3 chưa xuất hiện trong đơn nào -> xoá hẳn
    const deleted = (await api.delete('/menu/m3', manager).expect(200)).body;
    expect(deleted).toMatchObject({ action: 'deleted', item: { id: 'm3' } });
    await api.get('/menu/m3', guest).expect(404);

    // m1 đã có trong đơn #302 -> chỉ ẩn (available=false), giữ nguyên lịch sử đơn
    const hidden = (await api.delete('/menu/m1', manager).expect(200)).body;
    expect(hidden).toMatchObject({ action: 'hidden', item: { id: 'm1', available: false } });

    const m1 = (await api.get('/menu/m1', guest).expect(200)).body;
    expect(m1.available).toBe(false);

    const pastItems = await prisma.requestItem.count({ where: { menuItemId: 'm1' } });
    expect(pastItems).toBeGreaterThan(0);
  });

  it('documents menu routes in Swagger', async () => {
    const doc = (await api.get('/docs-json').expect(200)).body;
    expect(doc.paths['/api/menu'].get).toBeDefined();
    expect(doc.paths['/api/menu'].post.security).toEqual([{ staff: [] }]);
    expect(doc.paths['/api/menu/{id}/available'].patch.security).toEqual([{ staff: [] }]);
    expect(doc.paths['/api/menu/{id}'].delete.security).toEqual([{ staff: [] }]);
  });
});
