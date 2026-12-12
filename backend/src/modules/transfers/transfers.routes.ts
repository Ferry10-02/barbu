import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../../middlewares/error.middleware';
import { extractActorContext } from '../../middlewares/security.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { sendSuccess } from '../../utils/response';

const conditionEnum = z.enum([
  'BAIK',
  'RUSAK_RINGAN',
  'RUSAK_BERAT',
  'TERSEGEL',
  'BUTUH_PERAWATAN',
]);

const transferStatusEnum = z.enum([
  'DIAJUKAN',
  'MENUNGGU_KONFIRMASI',
  'SELESAI',
  'DITOLAK',
  'DIBATALKAN',
]);

const listSchema = z.object({
  status: transferStatusEnum.optional(),
  evidence_id: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createTransferSchema = z.object({
  evidence_id: z.string().uuid('ID barang bukti tidak valid.'),
  to_location_id: z.string().uuid('ID lokasi tujuan tidak valid.'),
  received_by: z.string().uuid('ID penerima tidak valid.').nullable().optional(),
  item_condition: conditionEnum,
  notes: z.string().trim().max(1000).nullable().optional(),
});

const confirmTransferSchema = z.object({
  item_condition: conditionEnum.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const rejectTransferSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan penolakan minimal 5 karakter.').max(1000),
});

const cancelTransferSchema = z.object({
  reason: z.string().trim().max(1000).nullable().optional(),
});

export function createTransfersRouter(repository: SibarbuRepository): Router {
  const router = Router();

  router.get('/', validateQuery(listSchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listSchema>;
      const result = await repository.listTransfers(q, req.user!);
      sendSuccess(res, result.items, 'Daftar perpindahan barang bukti berhasil dimuat.', 200, result.meta);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireRole('petugas', 'admin'),
    validateBody(createTransferSchema),
    async (req, res, next) => {
      try {
        const created = await repository.createTransfer(
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(
          res,
          created,
          'Pengajuan perpindahan dan serah terima berhasil dibuat.',
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/confirm',
    requireRole('petugas', 'admin'),
    validateBody(confirmTransferSchema),
    async (req, res, next) => {
      try {
        const confirmed = await repository.confirmTransfer(
          String(req.params.id),
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, confirmed, 'Serah terima barang bukti berhasil dikonfirmasi.');
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/reject',
    requireRole('petugas', 'admin'),
    validateBody(rejectTransferSchema),
    async (req, res, next) => {
      try {
        const rejected = await repository.rejectTransfer(
          String(req.params.id),
          req.body.reason,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, rejected, 'Pengajuan perpindahan barang bukti ditolak.');
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/cancel',
    requireRole('petugas', 'admin'),
    validateBody(cancelTransferSchema),
    async (req, res, next) => {
      try {
        const cancelled = await repository.cancelTransfer(
          String(req.params.id),
          req.body.reason ?? null,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, cancelled, 'Pengajuan perpindahan barang bukti dibatalkan.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
