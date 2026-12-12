import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodTypeAny } from 'zod';
import { AppError } from '../utils/response';

export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          'Data masukan tidak valid. Periksa kembali isian formulir.',
          parsed.error.flatten().fieldErrors,
        ),
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new AppError(
          400,
          'QUERY_VALIDATION_ERROR',
          'Parameter pencarian atau filter tidak valid.',
          parsed.error.flatten().fieldErrors,
        ),
      );
      return;
    }
    Object.assign(req.query, parsed.data);
    next();
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validasi data gagal.',
        details: err.flatten().fieldErrors,
      },
    });
    return;
  }

  // Multer file size / format errors
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({
      success: false,
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'Ukuran berkas melebihi batas maksimum 5 MB.',
      },
    });
    return;
  }

  const message =
    process.env.NODE_ENV === 'production'
      ? 'Terjadi kesalahan internal pada server.'
      : err instanceof Error
        ? err.message
        : 'Terjadi kesalahan yang tidak diketahui.';

  if (process.env.NODE_ENV !== 'test') {
    console.error('[SI-BARBU ERROR]', err instanceof Error ? err.message : 'Unknown error');
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'ENDPOINT_NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    },
  });
}
