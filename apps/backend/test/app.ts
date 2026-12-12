import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { seedDatabase } from '../prisma/seed.js';
import { AppModule } from '../src/app.module.js';
import { LoginThrottle } from '../src/auth/login-throttle.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { configureApp, setupSwagger } from '../src/setup.js';

/** Dựng app Nest đầy đủ (giống main.ts) cho test e2e. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  setupSwagger(app);
  await app.init();
  return app;
}

/** Nạp lại dữ liệu mẫu và xoá bộ đếm đăng nhập sai. */
export async function resetState(app: INestApplication) {
  await seedDatabase(app.get(PrismaService), { quiet: true });
  app.get(LoginThrottle).reset();
}

/** Các hàm gọi API tiện dụng cho test. */
export function client(app: INestApplication) {
  const http = () => request(app.getHttpServer());
  const auth = (token?: string) => (token ? { Authorization: `Bearer ${token}` } : {});
  return {
    get: (path: string, token?: string) => http().get(`/api${path}`).set(auth(token)),
    post: (path: string, body: object = {}, token?: string) => http().post(`/api${path}`).set(auth(token)).send(body),
    patch: (path: string, body: object = {}, token?: string) => http().patch(`/api${path}`).set(auth(token)).send(body),
    delete: (path: string, token?: string) => http().delete(`/api${path}`).set(auth(token)),
    staffToken: async (login = 'RC-01', password = 'shift2026') =>
      (await http().post('/api/auth/staff').send({ login, password }).expect(201)).body.token as string,
    guestToken: async (code: string) => (await http().post('/api/auth/guest').send({ code }).expect(201)).body.token as string,
  };
}
