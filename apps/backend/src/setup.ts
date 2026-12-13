import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/http-exception.filter.js';

/** Cấu hình dùng chung cho main.ts và test e2e. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }));
  app.useGlobalFilters(new AllExceptionsFilter());

  const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins });
  return app;
}

/** Swagger UI tại /api/docs, OpenAPI JSON tại /api/docs-json. */
export function setupSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('HeartStealHotel API')
    .setDescription(
      'REST API cho app khách (Expo) và staff web (lễ tân, bếp, buồng phòng, quản lý).\n\n' +
        'Xác thực bằng JWT: khách đăng nhập bằng mã phòng 6 ký tự, nhân viên bằng mã nhân viên + mật khẩu. ' +
        'Gửi token ở header `Authorization: Bearer <token>`.',
    )
    .setVersion('0.1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'staff')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'guest')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, { jsonDocumentUrl: 'api/docs-json' });
  return document;
}
