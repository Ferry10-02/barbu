import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../../middlewares/error.middleware';
import { extractActorContext } from '../../middlewares/security.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { sendSuccess } from '../../utils/response';

const listSchema = z.object({
  search: z.string().trim().max(120).optional(),
  is_active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const createLocationSchema = z.object({
  code: z.string().trim().min(3, 'Kode lokasi minimal 3 karakter.').max(40),
  name: z.string().trim().min(3, 'Nama lokasi minimal 3 karakter.').max(150),
  building: z.string().trim().min(2, 'Nama gedung wajib diisi.').max(100),
  room: z.string().trim().min(1, 'Nama ruang wajib diisi.').max(100),
  rack: z.string().trim().max(100).nullable().optional(),
  capacity: z.coerce.number().int().min(0).max(100000).default(100),
  description: z.string().trim().max(500).nullable().optional(),
});

const updateLocationSchema = z.object({
  name: z.string().trim().min(3).max(150).optional(),
  building: z.string().trim().min(2).max(100).optional(),
  room: z.string().trim().min(1).max(100).optional(),
  rack: z.string().trim().max(100).nullable().optional(),
  capacity: z.coerce.number().int().min(0).max(100000).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

export function createLocationsRouter(repository: SibarbuRepository): Router {
  const router = Router();

  router.get('/', validateQuery(listSchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listSchema>;
      const result = await repository.listLocations(q);
      sendSuccess(res, result.items, 'Daftar lokasi penyimpanan berhasil dimuat.', 200, result.meta);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireRole('admin'),
    validateBody(createLocationSchema),
    async (req, res, next) => {
      try {
        const created = await repository.createLocation(
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, created, 'Lokasi penyimpanan berhasil ditambahkan.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id',
    requireRole('admin'),
    validateBody(updateLocationSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.updateLocation(
          String(req.params.id),
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Lokasi penyimpanan berhasil diperbarui.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
