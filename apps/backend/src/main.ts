import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp, setupSwagger } from './setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  setupSwagger(app);
  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, '0.0.0.0'); // 0.0.0.0 để máy ảo / điện thoại cùng Wi-Fi gọi được
  Logger.log(`API http://localhost:${port}/api · Swagger http://localhost:${port}/api/docs`, 'Bootstrap');
}

void bootstrap();
