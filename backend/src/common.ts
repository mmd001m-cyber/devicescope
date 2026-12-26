import { ArgumentsHost, BadRequestException, CallHandler, Catch, ExceptionFilter, ExecutionContext, HttpException, NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs';
import { z } from 'zod';

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new BadRequestException('Invalid input');
  return r.data;
}
export class Envelope implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data) => ({ success: true, data: data ?? null, message: null })));
  }
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const raw = e instanceof HttpException ? e.getStatus() : (e as { status?: number })?.status;
    const status = raw && raw >= 400 && raw < 500 ? raw : e instanceof HttpException ? e.getStatus() : 500;
    // Error messages can contain user data, so production logs only the error class.
    if (status >= 500) console.error(process.env.NODE_ENV === 'production' ? `Unhandled ${(e as Error)?.name}` : e);
    const message = status >= 500 ? 'Server error' : e instanceof HttpException ? e.message : 'Bad request';
    host.switchToHttp().getResponse().status(status).json({ success: false, data: null, message });
  }
}
