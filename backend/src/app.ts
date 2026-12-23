import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { openApiSpec } from './config/swagger';
import {
  createAuthMiddleware,
  SupabaseAuthVerifier,
} from './middlewares/auth.middleware';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import {
  generalRateLimiter,
  safeRequestLogger,
} from './middlewares/security.middleware';
import { createAuditRouter } from './modules/audit/audit.routes';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createCasesRouter } from './modules/cases/cases.routes';
import {
  createEvidenceRouter,
  createVerificationsRouter,
} from './modules/evidence/evidence.routes';
import { createLocationsRouter } from './modules/locations/locations.routes';
import { createReportsRouter } from './modules/reports/reports.routes';
import { createTransfersRouter } from './modules/transfers/transfers.routes';
import { createUsersRouter } from './modules/users/users.routes';
import {
  AuthTokenVerifier,
  SibarbuRepository,
} from './repositories/repository.interface';
import { SupabaseRepository } from './repositories/supabase.repository';
import { formatDateTimeId } from './utils/date';
import { sendSuccess } from './utils/response';

export interface AppDependencies {
  repository?: SibarbuRepository;
  authVerifier?: AuthTokenVerifier;
}

export function createApp(deps: AppDependencies = {}): Express {
  const repository = deps.repository ?? new SupabaseRepository();
  const authVerifier = deps.authVerifier ?? new SupabaseAuthVerifier();
  const authenticate = createAuthMiddleware(repository, authVerifier);

  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          env.NODE_ENV === 'development' ||
          env.NODE_ENV === 'test' ||
          env.corsOriginList.includes(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error('Origin tidak diizinkan oleh kebijakan CORS.'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(safeRequestLogger);
  }
  app.use('/api/v1', generalRateLimiter);

  // OpenAPI / Swagger UI
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiSpec));

  // Liveness check for the hosting platform; it must not depend on Supabase.
  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Health endpoint (tanpa autentikasi)
  app.get('/api/v1/health', async (_req, res) => {
    let dbConnected = false;
    try {
      if (env.isSupabaseConfigured || deps.repository !== undefined) {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        dbConnected = await Promise.race([
          repository.checkDatabaseHealth(),
          new Promise<boolean>((resolve) => {
            timeoutId = setTimeout(() => resolve(false), 3000);
          }),
        ]);
        if (timeoutId) clearTimeout(timeoutId);
      }
    } catch {
      dbConnected = false;
    }

    sendSuccess(
      res,
      {
        service: 'SI-BARBU Backend API',
        version: '1.0.0',
        status: 'OK',
        timezone: env.APP_TIMEZONE,
        server_time_wib: formatDateTimeId(new Date()),
        supabase_configured: env.isSupabaseConfigured,
        database_connected: dbConnected,
      },
      'Layanan SI-BARBU beroperasi normal.',
    );
  });

  // Auth routes
  app.use('/api/v1/auth', createAuthRouter(repository, authVerifier, authenticate));

  // Protected API v1 routes
  app.use('/api/v1/evidence', authenticate, createEvidenceRouter(repository));
  app.use('/api/v1/verifications', authenticate, createVerificationsRouter(repository));
  app.use('/api/v1/locations', authenticate, createLocationsRouter(repository));
  app.use('/api/v1/cases', authenticate, createCasesRouter(repository));
  app.use('/api/v1/transfers', authenticate, createTransfersRouter(repository));
  app.use('/api/v1/users', authenticate, createUsersRouter(repository, authVerifier));
  app.use('/api/v1/reports', authenticate, createReportsRouter(repository));
  app.use('/api/v1/audit-logs', authenticate, createAuditRouter(repository));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

// Vercel detects src/app.ts as the Express entry point and requires a default app export.
const app = createApp();
export default app;
