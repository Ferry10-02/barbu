import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../../middlewares/error.middleware';
import { extractActorContext } from '../../middlewares/security.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { AppError, sendSuccess } from '../../utils/response';

const caseStatusEnum = z.enum(['AKTIF', 'PROSES_SIDANG', 'INKRACHT', 'SELESAI', 'ARSIP']);

const listSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: caseStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createCaseSchema = z.object({
  case_reference_number: z
    .string()
    .trim()
    .min(3, 'Nomor referensi perkara minimal 3 karakter.')
    .max(100),
  title: z.string().trim().min(5, 'Judul ringkas perkara minimal 5 karakter.').max(255),
  case_type: z.string().trim().min(2).max(80).default('Pidana Umum'),
  status: caseStatusEnum.default('AKTIF'),
  handling_unit: z.string().trim().min(2).max(150).default('Seksi Tindak Pidana Umum'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const updateCaseSchema = z.object({
  title: z.string().trim().min(5).max(255).optional(),
  case_type: z.string().trim().min(2).max(80).optional(),
  status: caseStatusEnum.optional(),
  handling_unit: z.string().trim().min(2).max(150).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export function createCasesRouter(repository: SibarbuRepository): Router {
  const router = Router();

  router.get('/', validateQuery(listSchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listSchema>;
      const result = await repository.listCases(q);
      sendSuccess(res, result.items, 'Daftar referensi perkara berhasil dimuat.', 200, result.meta);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const item = await repository.getCaseById(req.params.id);
      if (!item) throw new AppError(404, 'CASE_NOT_FOUND', 'Referensi perkara tidak ditemukan.');
      sendSuccess(res, item, 'Detail perkara berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireRole('petugas', 'admin'),
    validateBody(createCaseSchema),
    async (req, res, next) => {
      try {
        const created = await repository.createCase(req.body, req.user!, extractActorContext(req));
        sendSuccess(res, created, 'Referensi perkara berhasil ditambahkan.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id',
    requireRole('admin'),
    validateBody(updateCaseSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.updateCase(
          String(req.params.id),
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Referensi perkara berhasil diperbarui.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
