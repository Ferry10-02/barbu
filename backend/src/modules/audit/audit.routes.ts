import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateQuery } from '../../middlewares/error.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { AppError, sendSuccess } from '../../utils/response';

const listSchema = z.object({
  action: z.string().trim().max(80).optional(),
  entity_type: z.string().trim().max(60).optional(),
  actor_id: z.string().uuid().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export function createAuditRouter(repository: SibarbuRepository): Router {
  const router = Router();

  // GET /api/v1/audit-logs (Hanya Admin & Pimpinan)
  router.get(
    '/',
    requireRole('admin', 'pimpinan'),
    validateQuery(listSchema),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof listSchema>;
        const result = await repository.listAuditLogs(q);
        sendSuccess(res, result.items, 'Log audit berhasil dimuat.', 200, result.meta);
      } catch (err) {
        next(err);
      }
    },
  );

  // Eksplisit menolak segala upaya pengubahan atau penghapusan audit log
  const rejectMutation = (_req: unknown, _res: unknown, next: (e: unknown) => void) => {
    next(
      new AppError(
        403,
        'AUDIT_IMMUTABLE',
        'Log audit bersifat permanen (immutable) dan tidak dapat diubah atau dihapus.',
      ),
    );
  };

  router.post('/', rejectMutation);
  router.put('/:id', rejectMutation);
  router.patch('/:id', rejectMutation);
  router.delete('/:id', rejectMutation);

  return router;
}
