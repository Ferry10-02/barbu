import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../../middlewares/error.middleware';
import { extractActorContext } from '../../middlewares/security.middleware';
import { AuthTokenVerifier, SibarbuRepository } from '../../repositories/repository.interface';
import { sendSuccess } from '../../utils/response';

const roleEnum = z.enum(['petugas', 'admin', 'pimpinan']);

const listSchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: roleEnum.optional(),
  is_active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createUserSchema = z.object({
  nip: z.string().trim().max(30).nullable().optional(),
  full_name: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(150),
  email: z.string().trim().email('Format email tidak valid.'),
  password: z
    .string()
    .min(10, 'Kata sandi minimal 10 karakter.')
    .regex(/[A-Z]/, 'Kata sandi harus mengandung huruf besar.')
    .regex(/[a-z]/, 'Kata sandi harus mengandung huruf kecil.')
    .regex(/[0-9]/, 'Kata sandi harus mengandung angka.'),
  role: roleEnum,
  unit_kerja: z
    .string()
    .trim()
    .min(3)
    .max(150)
    .default('Bidang Pemulihan Aset dan Pengelolaan Barang Bukti'),
  phone: z.string().trim().max(30).nullable().optional(),
});

const statusSchema = z.object({
  is_active: z.boolean(),
});

const updateRoleSchema = z.object({
  role: roleEnum,
});

export function createUsersRouter(
  repository: SibarbuRepository,
  authVerifier: AuthTokenVerifier,
): Router {
  const router = Router();

  // Hanya Admin dapat mengelola pengguna
  router.get('/', requireRole('admin'), validateQuery(listSchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listSchema>;
      const result = await repository.listUsers(q);
      sendSuccess(res, result.items, 'Daftar pengguna berhasil dimuat.', 200, result.meta);
    } catch (err) {
      next(err);
    }
  });

  // Daftar petugas aktif ringan untuk pilihan penerima serah terima
  router.get('/directory', requireRole('petugas', 'admin', 'pimpinan'), async (_req, res, next) => {
    try {
      const result = await repository.listUsers({ is_active: true, page: 1, limit: 100 });
      const minimal = result.items.map((u) => ({
        id: u.id,
        full_name: u.full_name,
        role: u.role,
        unit_kerja: u.unit_kerja,
      }));
      sendSuccess(res, minimal, 'Direktori pengguna aktif berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireRole('admin'),
    validateBody(createUserSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createUserSchema>;
        const authUser = await authVerifier.createAuthUser({
          email: body.email,
          password: body.password,
          full_name: body.full_name,
          role: body.role,
        });
        const profile = await repository.createProfile({
          id: authUser.id,
          nip: body.nip ?? null,
          full_name: body.full_name,
          email: body.email,
          role: body.role,
          unit_kerja: body.unit_kerja,
          phone: body.phone ?? null,
        });
        sendSuccess(res, profile, 'Akun pengguna baru berhasil dibuat.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id/status',
    requireRole('admin'),
    validateBody(statusSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.updateUserStatus(
          String(req.params.id),
          req.body.is_active,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Status akun pengguna berhasil diperbarui.');
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id/role',
    requireRole('admin'),
    validateBody(updateRoleSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.updateUserRole(
          String(req.params.id),
          req.body.role,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Peran pengguna berhasil diperbarui.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
