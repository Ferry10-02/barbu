export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SI-BARBU REST API',
    version: '1.0.0',
    description:
      'API Sistem Informasi Pendataan dan Pengelolaan Barang Bukti (Prototipe Akademik). Seluruh endpoint sensitif dilindungi autentikasi Bearer JWT Supabase dan kontrol akses berbasis peran (RBAC).',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Pemeriksaan kesehatan layanan dan koneksi database',
        security: [],
        responses: { '200': { description: 'Layanan aktif' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Masuk menggunakan email dan kata sandi (Supabase Auth)',
        security: [],
        responses: { '200': { description: 'Login berhasil' }, '401': { description: 'Kredensial salah' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Mengambil profil dan peran pengguna terautentikasi',
        responses: { '200': { description: 'Profil pengguna' } },
      },
    },
    '/evidence': {
      get: {
        tags: ['Evidence'],
        summary: 'Daftar barang bukti dengan pencarian, filter, sorting, dan pagination',
        responses: { '200': { description: 'Daftar barang bukti' } },
      },
      post: {
        tags: ['Evidence'],
        summary: 'Mendaftarkan barang bukti baru (Petugas/Admin)',
        responses: { '201': { description: 'Barang bukti dibuat' } },
      },
    },
    '/evidence/qr/{token}': {
      get: {
        tags: ['Evidence'],
        summary: 'Identifikasi barang bukti menggunakan token QR acak',
        responses: { '200': { description: 'Barang bukti ditemukan' }, '404': { description: 'QR tidak ditemukan' } },
      },
    },
    '/evidence/{id}': {
      get: { tags: ['Evidence'], summary: 'Detail barang bukti', responses: { '200': { description: 'OK' } } },
      patch: {
        tags: ['Evidence'],
        summary: 'Ubah barang bukti berstatus DRAFT atau PERLU_PERBAIKAN',
        responses: { '200': { description: 'Diperbarui' }, '409': { description: 'Terkunci karena terverifikasi' } },
      },
    },
    '/evidence/{id}/submit': {
      post: { tags: ['Evidence'], summary: 'Ajukan barang bukti untuk verifikasi', responses: { '200': { description: 'Diajukan' } } },
    },
    '/evidence/{id}/history': {
      get: { tags: ['Evidence'], summary: 'Riwayat verifikasi, perpindahan, koreksi, dan audit barang bukti', responses: { '200': { description: 'OK' } } },
    },
    '/evidence/{id}/photos': {
      post: { tags: ['Evidence'], summary: 'Unggah foto barang bukti ke penyimpanan privat (maks 5MB, JPG/PNG/WEBP)', responses: { '201': { description: 'Foto tersimpan' } } },
    },
    '/evidence/{id}/verify': {
      post: { tags: ['Verification'], summary: 'Setujui verifikasi barang bukti (Admin)', responses: { '200': { description: 'Terverifikasi' } } },
    },
    '/evidence/{id}/request-correction': {
      post: { tags: ['Verification'], summary: 'Kembalikan barang bukti untuk perbaikan (Admin)', responses: { '200': { description: 'Dikembalikan' } } },
    },
    '/verifications': {
      get: { tags: ['Verification'], summary: 'Antrean barang bukti menunggu verifikasi', responses: { '200': { description: 'OK' } } },
    },
    '/locations': {
      get: { tags: ['Locations'], summary: 'Daftar lokasi penyimpanan', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Locations'], summary: 'Tambah lokasi penyimpanan (Admin)', responses: { '201': { description: 'Dibuat' } } },
    },
    '/locations/{id}': {
      patch: { tags: ['Locations'], summary: 'Ubah lokasi penyimpanan (Admin)', responses: { '200': { description: 'Diperbarui' } } },
    },
    '/transfers': {
      get: { tags: ['Transfers'], summary: 'Daftar perpindahan dan serah terima', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Transfers'], summary: 'Ajukan perpindahan lokasi barang bukti', responses: { '201': { description: 'Diajukan' } } },
    },
    '/transfers/{id}/confirm': {
      post: { tags: ['Transfers'], summary: 'Konfirmasi penerimaan perpindahan secara atomik', responses: { '200': { description: 'Selesai' } } },
    },
    '/transfers/{id}/reject': {
      post: { tags: ['Transfers'], summary: 'Tolak perpindahan barang bukti', responses: { '200': { description: 'Ditolak' } } },
    },
    '/cases': {
      get: { tags: ['Cases'], summary: 'Daftar referensi perkara', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Cases'], summary: 'Tambah referensi perkara', responses: { '201': { description: 'Dibuat' } } },
    },
    '/users': {
      get: { tags: ['Users'], summary: 'Daftar pengguna (Admin)', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Users'], summary: 'Buat akun pengguna melalui prosedur aman (Admin)', responses: { '201': { description: 'Dibuat' } } },
    },
    '/users/{id}/status': {
      patch: { tags: ['Users'], summary: 'Aktifkan/nonaktifkan akun pengguna (Admin)', responses: { '200': { description: 'Diperbarui' } } },
    },
    '/reports/summary': {
      get: { tags: ['Reports'], summary: 'Statistik dashboard berdasarkan database', responses: { '200': { description: 'OK' } } },
    },
    '/reports/evidence': {
      get: { tags: ['Reports'], summary: 'Laporan barang bukti terfilter & terpaginasi', responses: { '200': { description: 'OK' } } },
    },
    '/reports/evidence.csv': {
      get: { tags: ['Reports'], summary: 'Ekspor laporan barang bukti format CSV (Admin/Pimpinan)', responses: { '200': { description: 'Berkas CSV' } } },
    },
    '/reports/evidence.pdf': {
      get: { tags: ['Reports'], summary: 'Ekspor laporan barang bukti format PDF (Admin/Pimpinan)', responses: { '200': { description: 'Berkas PDF' } } },
    },
    '/audit-logs': {
      get: { tags: ['Audit'], summary: 'Log audit terproteksi (Admin/Pimpinan)', responses: { '200': { description: 'OK' } } },
    },
  },
};
