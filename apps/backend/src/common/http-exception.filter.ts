import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

/**
 * Mọi lỗi trả về cùng một dạng để app khách và staff web hiển thị trực tiếp:
 *   { statusCode: 400, error: "Thông điệp dễ hiểu", details?: [...] }
 * Lỗi 5xx không lộ chi tiết nội bộ.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      return res.status(status).json({ statusCode: status, error: 'Internal Server Error' });
    }

    const body = (exception as HttpException).getResponse();
    let message: string;
    let details: string[] | undefined;
    if (typeof body === 'string') {
      message = body;
    } else {
      const m = (body as { message?: string | string[] }).message;
      if (Array.isArray(m)) {
        details = m;
        message = m[0] ?? 'Invalid request.';
      } else {
        message = m ?? (exception as Error).message;
      }
    }
    res.status(status).json({ statusCode: status, error: message, ...(details && details.length > 1 && { details }) });
  }
}
