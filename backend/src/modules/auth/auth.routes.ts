import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { authRateLimiter } from '../../middlewares/security.middleware';
import { validateBody } from '../../middlewares/error.middleware';
import { AuthTokenVerifier, SibarbuRepository } from '../../repositories/repository.interface';
import { AppError, sendSuccess } from '../../utils/response';

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

const refreshSchema = z.object({
  refresh_token: z.string().min(1, 'Refresh token wajib diisi.'),
});

export function createAuthRouter(
  repository: SibarbuRepository,
  authVerifier: AuthTokenVerifier,
  authenticate: ReturnType<typeof import('../../middlewares/auth.middleware').createAuthMiddleware>,
): Router {
  const router = Router();

  /**
   * POST /api/v1/auth/login
   * Masuk melalui Supabase Auth, lalu memverifikasi profil & status aktif di database.
   */
  router.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;
      const session = await authVerifier.signInWithPassword(email, password);
      const profile = await repository.getProfileById(session.user_id);

      if (!profile) {
        throw new AppError(
          403,
          'PROFILE_NOT_FOUND',
          'Akun autentikasi ditemukan, tetapi profil SI-BARBU belum terdaftar.',
        );
      }

      if (!profile.is_active) {
        throw new AppError(
          403,
          'ACCOUNT_INACTIVE',
          'Akun Anda tidak aktif. Silakan hubungi Administrator.',
        );
      }

      sendSuccess(
        res,
        {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_in: session.expires_in,
          user: profile,
        },
        'Berhasil masuk ke SI-BARBU.',
      );
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/auth/refresh
   */
  router.post('/refresh', authRateLimiter, validateBody(refreshSchema), async (req, res, next) => {
    try {
      const { refresh_token } = req.body as z.infer<typeof refreshSchema>;
      const session = await authVerifier.refreshSession(refresh_token);
      const profile = await repository.getProfileById(session.user_id);

      if (!profile || !profile.is_active) {
        throw new AppError(403, 'ACCOUNT_INACTIVE', 'Akun tidak aktif atau tidak ditemukan.');
      }

      sendSuccess(
        res,
        {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_in: session.expires_in,
          user: profile,
        },
        'Sesi berhasil diperbarui.',
      );
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/auth/me
   */
  router.get('/me', authenticate, (req, res) => {
    sendSuccess(res, req.user, 'Profil pengguna berhasil dimuat.');
  });

  /**
   * GET /api/v1/auth/notifications
   * Notifikasi operasional nyata berdasarkan data yang membutuhkan tindak lanjut pengguna.
   */
  router.get(
    '/notifications',
    authenticate,
    requireRole('petugas', 'admin', 'pimpinan'),
    async (req, res, next) => {
      try {
        const actor = req.user!;
        const notifications: Array<{
          id: string;
          type: string;
          title: string;
          message: string;
          entity_id: string;
          created_at: string;
        }> = [];

        if (actor.role === 'admin') {
          const pending = await repository.listPendingVerifications({ page: 1, limit: 10 });
          for (const item of pending.items) {
            notifications.push({
              id: `ver-${item.id}`,
              type: 'VERIFIKASI_MENUNGGU',
              title: 'Menunggu Verifikasi',
              message: `${item.registration_code} — ${item.name} menunggu pemeriksaan verifikasi.`,
              entity_id: item.id,
              created_at: item.updated_at,
            });
          }
        }

        if (actor.role === 'petugas') {
          const revisions = await repository.listEvidence(
            { status: 'PERLU_PERBAIKAN', page: 1, limit: 10 },
            actor,
          );
          for (const item of revisions.items) {
            notifications.push({
              id: `rev-${item.id}`,
              type: 'PERLU_PERBAIKAN',
              title: 'Perlu Perbaikan Data',
              message: `${item.registration_code} — ${item.name} dikembalikan oleh Admin untuk diperbaiki.`,
              entity_id: item.id,
              created_at: item.updated_at,
            });
          }
        }

        const transfers = await repository.listTransfers(
          { status: 'MENUNGGU_KONFIRMASI', page: 1, limit: 10 },
          actor,
        );
        for (const tr of transfers.items) {
          if (actor.role === 'admin' || tr.received_by === actor.id) {
            notifications.push({
              id: `tr-${tr.id}`,
              type: 'KONFIRMASI_PERPINDAHAN',
              title: 'Konfirmasi Serah Terima',
              message: `Perpindahan ${tr.evidence_code ?? tr.evidence_id} menunggu konfirmasi penerimaan.`,
              entity_id: tr.id,
              created_at: tr.requested_at,
            });
          }
        }

        sendSuccess(res, notifications, 'Notifikasi operasional berhasil dimuat.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
