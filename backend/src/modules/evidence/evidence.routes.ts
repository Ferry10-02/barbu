import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../../middlewares/error.middleware';
import { extractActorContext } from '../../middlewares/security.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { AppError, sendSuccess } from '../../utils/response';

const conditionEnum = z.enum([
  'BAIK',
  'RUSAK_RINGAN',
  'RUSAK_BERAT',
  'TERSEGEL',
  'BUTUH_PERAWATAN',
]);

const statusEnum = z.enum([
  'DRAFT',
  'MENUNGGU_VERIFIKASI',
  'PERLU_PERBAIKAN',
  'TERVERIFIKASI',
  'DALAM_PERPINDAHAN',
  'DIKEMBALIKAN',
  'DIMUSNAHKAN',
  'SELESAI',
]);

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(100).optional(),
  status: statusEnum.optional(),
  location_id: z.string().uuid().optional(),
  case_id: z.string().uuid().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.').optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.').optional(),
  sort_by: z
    .enum(['created_at', 'updated_at', 'received_date', 'name', 'registration_code'])
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

const createEvidenceSchema = z.object({
  registration_code: z.string().trim().min(4).max(50).optional(),
  name: z.string().trim().min(3, 'Nama barang bukti minimal 3 karakter.').max(200),
  category: z.string().trim().min(2, 'Kategori wajib dipilih.').max(100),
  description: z.string().trim().min(5, 'Deskripsi barang bukti minimal 5 karakter.').max(2000),
  case_id: z.string().uuid().nullable().optional(),
  case_reference_number: z.string().trim().max(100).nullable().optional(),
  received_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal penerimaan harus berformat YYYY-MM-DD.'),
  initial_condition: conditionEnum,
  storage_location_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  submit_immediately: z.boolean().optional().default(false),
});

const updateEvidenceSchema = z.object({
  name: z.string().trim().min(3).max(200).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  case_id: z.string().uuid().nullable().optional(),
  case_reference_number: z.string().trim().max(100).nullable().optional(),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  initial_condition: conditionEnum.optional(),
  current_condition: conditionEnum.optional(),
  storage_location_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const verifySchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

const requestCorrectionSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan pengembalian minimal 5 karakter.').max(1000),
});

const createCorrectionSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan koreksi minimal 5 karakter.').max(1000),
  proposed_changes: z
    .object({
      name: z.string().trim().min(3).max(200).optional(),
      category: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().min(5).max(2000).optional(),
      current_condition: conditionEnum.optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'Minimal satu kolom usulan perubahan harus diisi.',
    }),
});

const reviewCorrectionSchema = z.object({
  decision: z.enum(['DISETUJUI', 'DITOLAK']),
  review_notes: z.string().trim().max(1000).optional(),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
});

export function createEvidenceRouter(repository: SibarbuRepository): Router {
  const router = Router();

  // GET /api/v1/evidence
  router.get('/', validateQuery(listQuerySchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listQuerySchema>;
      const result = await repository.listEvidence(q, req.user!);
      sendSuccess(res, result.items, 'Daftar barang bukti berhasil dimuat.', 200, result.meta);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/evidence
  router.post(
    '/',
    requireRole('petugas', 'admin'),
    validateBody(createEvidenceSchema),
    async (req, res, next) => {
      try {
        const created = await repository.createEvidence(
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, created, 'Barang bukti berhasil didaftarkan.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/v1/evidence/qr/:token
  router.get('/qr/:token', async (req, res, next) => {
    try {
      const token = String(req.params.token || '').trim();
      if (token.length < 8 || token.length > 128) {
        throw new AppError(400, 'INVALID_QR_TOKEN', 'Format token QR code tidak valid.');
      }
      const item = await repository.getEvidenceByQrToken(token, req.user!);
      if (!item) {
        throw new AppError(
          404,
          'QR_NOT_FOUND',
          'QR code tidak valid atau barang bukti tidak ditemukan.',
        );
      }
      sendSuccess(res, item, 'Barang bukti berhasil diidentifikasi melalui QR code.');
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/evidence/:id
  router.get('/:id', async (req, res, next) => {
    try {
      const item = await repository.getEvidenceById(req.params.id, req.user!);
      if (!item) {
        throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
      }
      sendSuccess(res, item, 'Detail barang bukti berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  // PATCH /api/v1/evidence/:id
  router.patch(
    '/:id',
    requireRole('petugas', 'admin'),
    validateBody(updateEvidenceSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.updateEvidence(
          String(req.params.id),
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Data barang bukti berhasil diperbarui.');
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/v1/evidence/:id/submit
  router.post('/:id/submit', requireRole('petugas', 'admin'), async (req, res, next) => {
    try {
      const submitted = await repository.submitEvidence(
        String(req.params.id),
        req.user!,
        extractActorContext(req),
      );
      sendSuccess(res, submitted, 'Barang bukti berhasil diajukan untuk verifikasi.');
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/evidence/:id/history
  router.get('/:id/history', async (req, res, next) => {
    try {
      const history = await repository.getEvidenceHistory(req.params.id, req.user!);
      sendSuccess(res, history, 'Riwayat barang bukti berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/evidence/:id/photos
  router.post(
    '/:id/photos',
    requireRole('petugas', 'admin'),
    upload.single('photo'),
    async (req, res, next) => {
      try {
        if (!req.file) {
          throw new AppError(400, 'PHOTO_REQUIRED', 'File foto dengan field "photo" wajib diunggah.');
        }
        const caption = typeof req.body?.caption === 'string' ? req.body.caption : null;
        const photo = await repository.uploadEvidencePhoto(
          String(req.params.id),
          req.file,
          caption,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, photo, 'Foto dokumentasi barang bukti berhasil diunggah.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/v1/evidence/:id/photos/:photoId/signed-url
  router.get('/:id/photos/:photoId/signed-url', async (req, res, next) => {
    try {
      const signed = await repository.getPhotoSignedUrl(
        req.params.id,
        req.params.photoId,
        req.user!,
      );
      sendSuccess(res, signed, 'Tautan sementara foto privat berhasil dibuat.');
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/evidence/:id/verify (Admin only)
  router.post(
    '/:id/verify',
    requireRole('admin'),
    validateBody(verifySchema),
    async (req, res, next) => {
      try {
        const result = await repository.verifyEvidence(
          String(req.params.id),
          'DISETUJUI',
          req.body.reason ?? null,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, result, 'Verifikasi barang bukti disetujui.');
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/v1/evidence/:id/request-correction (Admin only)
  router.post(
    '/:id/request-correction',
    requireRole('admin'),
    validateBody(requestCorrectionSchema),
    async (req, res, next) => {
      try {
        const result = await repository.verifyEvidence(
          String(req.params.id),
          'DIKEMBALIKAN',
          req.body.reason,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, result, 'Data barang bukti dikembalikan kepada petugas untuk perbaikan.');
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/v1/evidence/:id/corrections (Pengajuan koreksi resmi untuk data terverifikasi)
  router.post(
    '/:id/corrections',
    requireRole('petugas', 'admin'),
    validateBody(createCorrectionSchema),
    async (req, res, next) => {
      try {
        const created = await repository.createCorrectionRequest(
          String(req.params.id),
          req.body,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, created, 'Pengajuan koreksi data terverifikasi berhasil dikirim.', 201);
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/v1/evidence/:id/corrections
  router.get('/:id/corrections', async (req, res, next) => {
    try {
      const items = await repository.listCorrectionRequests(req.params.id, req.user!);
      sendSuccess(res, items, 'Daftar pengajuan koreksi berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/evidence/:id/corrections/:correctionId/review (Admin only)
  router.post(
    '/:id/corrections/:correctionId/review',
    requireRole('admin'),
    validateBody(reviewCorrectionSchema),
    async (req, res, next) => {
      try {
        const updated = await repository.reviewCorrectionRequest(
          String(req.params.correctionId),
          req.body.decision,
          req.body.review_notes ?? null,
          req.user!,
          extractActorContext(req),
        );
        sendSuccess(res, updated, 'Tinjauan pengajuan koreksi berhasil diproses.');
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createVerificationsRouter(repository: SibarbuRepository): Router {
  const router = Router();
  const querySchema = z.object({
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15),
  });

  // GET /api/v1/verifications (Admin & Pimpinan dapat memantau, hanya Admin memverifikasi)
  router.get(
    '/',
    requireRole('admin', 'pimpinan'),
    validateQuery(querySchema),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof querySchema>;
        const result = await repository.listPendingVerifications(q);
        sendSuccess(res, result.items, 'Antrean verifikasi berhasil dimuat.', 200, result.meta);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
