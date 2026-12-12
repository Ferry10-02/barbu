import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.middleware';
import { validateQuery } from '../../middlewares/error.middleware';
import { SibarbuRepository } from '../../repositories/repository.interface';
import { formatDateTimeId } from '../../utils/date';
import { buildEvidenceCsv, buildEvidencePdfBuffer } from '../../utils/export';
import { sendSuccess } from '../../utils/response';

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

const summaryQuerySchema = z.object({
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const reportQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(100).optional(),
  status: statusEnum.optional(),
  location_id: z.string().uuid().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
});

function summarizeFilters(q: z.infer<typeof reportQuerySchema>): string {
  const parts: string[] = [];
  if (q.date_from || q.date_to) parts.push(`Periode: ${q.date_from ?? '...'} s/d ${q.date_to ?? '...'}`);
  if (q.category) parts.push(`Kategori: ${q.category}`);
  if (q.status) parts.push(`Status: ${q.status}`);
  if (q.location_id) parts.push(`Lokasi: ${q.location_id}`);
  if (q.search) parts.push(`Kata kunci: "${q.search}"`);
  return parts.length > 0 ? parts.join(' | ') : 'Semua data sesuai kewenangan';
}

export function createReportsRouter(repository: SibarbuRepository): Router {
  const router = Router();

  // GET /api/v1/reports/summary (Semua peran aktif melihat ringkasan sesuai lingkup hak akses)
  router.get('/summary', validateQuery(summaryQuerySchema), async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof summaryQuerySchema>;
      const summary = await repository.getDashboardSummary(q, req.user!);
      sendSuccess(res, summary, 'Ringkasan statistik berhasil dimuat.');
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/reports/evidence (Laporan terpaginasi)
  router.get(
    '/evidence',
    requireRole('admin', 'pimpinan', 'petugas'),
    validateQuery(reportQuerySchema),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof reportQuerySchema>;
        const result = await repository.listEvidence(
          {
            ...q,
            sort_by: 'received_date',
            sort_order: 'desc',
          },
          req.user!,
        );

        sendSuccess(
          res,
          {
            header: {
              title: 'Laporan Data Barang Bukti SI-BARBU',
              generated_at: formatDateTimeId(new Date()),
              generated_by: `${req.user!.full_name} (${req.user!.role.toUpperCase()})`,
              filters: summarizeFilters(q),
            },
            items: result.items,
          },
          'Laporan barang bukti berhasil dimuat.',
          200,
          result.meta,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/v1/reports/evidence.csv (Admin & Pimpinan)
  router.get(
    '/evidence.csv',
    requireRole('admin', 'pimpinan'),
    validateQuery(reportQuerySchema),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof reportQuerySchema>;
        const result = await repository.listEvidence(
          {
            ...q,
            page: 1,
            limit: 1000,
            sort_by: 'received_date',
            sort_order: 'desc',
          },
          req.user!,
        );

        const csv = buildEvidenceCsv(
          result.items,
          summarizeFilters(q),
          `${req.user!.full_name} (${req.user!.role.toUpperCase()})`,
        );

        const dateStamp = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="laporan-barang-bukti-${dateStamp}.csv"`,
        );
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/v1/reports/evidence.pdf (Admin & Pimpinan)
  router.get(
    '/evidence.pdf',
    requireRole('admin', 'pimpinan'),
    validateQuery(reportQuerySchema),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof reportQuerySchema>;
        const result = await repository.listEvidence(
          {
            ...q,
            page: 1,
            limit: 500,
            sort_by: 'received_date',
            sort_order: 'desc',
          },
          req.user!,
        );

        const pdfBuffer = await buildEvidencePdfBuffer(
          result.items,
          summarizeFilters(q),
          `${req.user!.full_name} (${req.user!.role.toUpperCase()})`,
        );

        const dateStamp = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="laporan-barang-bukti-${dateStamp}.pdf"`,
        );
        res.status(200).send(pdfBuffer);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
