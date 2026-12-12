import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import { Request } from 'express';
import { env } from '../config/env';

export const generalRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Terlalu banyak permintaan. Silakan coba kembali beberapa saat lagi.',
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: 'Terlalu banyak percobaan autentikasi. Tunggu beberapa menit sebelum mencoba lagi.',
    },
  },
});

/**
 * Request logger yang tidak pernah mencatat token Authorization, kata sandi, atau body rahasia.
 */
export const safeRequestLogger = morgan((tokens, req, res) => {
  const cleanUrl = (tokens.url(req, res) || '').split('?')[0];
  return [
    `[${new Date().toISOString()}]`,
    tokens.method(req, res),
    cleanUrl,
    tokens.status(req, res),
    `${tokens['response-time'](req, res)}ms`,
  ].join(' ');
});

export function extractActorContext(req: Request) {
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress ?? null;
  const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
  return { ipAddress, userAgent };
}
