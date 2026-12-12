import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { InMemoryTestRepository } from '../src/repositories/memory.repository';
import { StorageLocation, UserProfile } from '../src/types/domain';

describe('SI-BARBU Backend REST API — Integration & Security Test Suite', () => {
  let repo: InMemoryTestRepository;
  let app: ReturnType<typeof createApp>;

  const adminUser: UserProfile = {
    id: '11111111-1111-4111-8111-111111111111',
    nip: '198501012010011001',
    full_name: 'Admin Pengelola',
    email: 'admin@sibarbu.test',
    role: 'admin',
    unit_kerja: 'Bidang BB',
    phone: '081200000001',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const petugasUser: UserProfile = {
    id: '22222222-2222-4222-8222-222222222222',
    nip: '199301012019012002',
    full_name: 'Petugas Satu',
    email: 'petugas@sibarbu.test',
    role: 'petugas',
    unit_kerja: 'Bidang BB',
    phone: '081200000002',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const petugasDua: UserProfile = {
    id: '33333333-3333-4333-8333-333333333333',
    nip: '199401012020012003',
    full_name: 'Petugas Dua',
    email: 'petugas2@sibarbu.test',
    role: 'petugas',
    unit_kerja: 'Bidang BB',
    phone: '081200000003',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const pimpinanUser: UserProfile = {
    id: '44444444-4444-4444-8444-444444444444',
    nip: '197901012005011004',
    full_name: 'Pimpinan Bidang',
    email: 'pimpinan@sibarbu.test',
    role: 'pimpinan',
    unit_kerja: 'Pimpinan BB',
    phone: '081200000004',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const inactiveUser: UserProfile = {
    id: '55555555-5555-4555-8555-555555555555',
    nip: '199101012018011005',
    full_name: 'Petugas Nonaktif',
    email: 'nonaktif@sibarbu.test',
    role: 'petugas',
    unit_kerja: 'Bidang BB',
    phone: null,
    is_active: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  let locA: StorageLocation;
  let locB: StorageLocation;

  beforeEach(async () => {
    repo = new InMemoryTestRepository();
    repo.seedUser(adminUser, 'AdminPass123!', 'token-admin');
    repo.seedUser(petugasUser, 'PetugasPass123!', 'token-petugas');
    repo.seedUser(petugasDua, 'Petugas2Pass123!', 'token-petugas-2');
    repo.seedUser(pimpinanUser, 'PimpinanPass123!', 'token-pimpinan');
    repo.seedUser(inactiveUser, 'InactivePass123!', 'token-inactive');

    locA = await repo.createLocation(
      {
        code: 'LOK-A1',
        name: 'Rak Elektronik A1',
        building: 'Gedung I',
        room: 'Ruang 01',
        rack: 'A1',
        capacity: 100,
      },
      adminUser,
      { ipAddress: '127.0.0.1', userAgent: 'vitest' },
    );

    locB = await repo.createLocation(
      {
        code: 'LOK-B1',
        name: 'Ruang Transit B1',
        building: 'Gedung I',
        room: 'Ruang 02',
        rack: 'B1',
        capacity: 50,
      },
      adminUser,
      { ipAddress: '127.0.0.1', userAgent: 'vitest' },
    );

    app = createApp({ repository: repo, authVerifier: repo });
  });

  it('0. Health endpoint aktif dan mengembalikan status OK', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('OK');
  });

  it('1. Login berhasil dengan kredensial benar dan gagal dengan kredensial salah', async () => {
    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'petugas@sibarbu.test', password: 'PetugasPass123!' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.access_token).toBeTruthy();
    expect(ok.body.data.user.role).toBe('petugas');

    const fail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'petugas@sibarbu.test', password: 'SalahPassword!' });
    expect(fail.status).toBe(401);
    expect(fail.body.success).toBe(false);
  });

  it('2. Token tidak valid atau hilang ditolak dengan 401', async () => {
    const noToken = await request(app).get('/api/v1/auth/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-palsu-123');
    expect(badToken.status).toBe(401);
  });

  it('3. Pengguna tidak aktif ditolak saat login dan saat memanggil API', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nonaktif@sibarbu.test', password: 'InactivePass123!' });
    expect(loginRes.status).toBe(403);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-inactive');
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('4. Petugas & Pimpinan tidak dapat memanggil endpoint khusus Admin', async () => {
    const petugasUsers = await request(app)
      .get('/api/v1/users')
      .set('Authorization', 'Bearer token-petugas');
    expect(petugasUsers.status).toBe(403);

    const petugasAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', 'Bearer token-petugas');
    expect(petugasAudit.status).toBe(403);

    const pimpinanCreate = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-pimpinan')
      .send({
        name: 'Barang Pimpinan',
        category: 'Elektronik',
        description: 'Tidak boleh dibuat pimpinan',
        received_date: '2026-11-20',
        initial_condition: 'BAIK',
      });
    expect(pimpinanCreate.status).toBe(403);
  });

  it('5 & 6. Kode registrasi ganda ditolak (409) dan data wajib kosong ditolak (400)', async () => {
    const invalidRes = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({ name: '', category: '' });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    const first = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        registration_code: 'BRB-2026-UNIK01',
        name: 'Telepon Genggam Unit A',
        category: 'Elektronik',
        description: 'Unit warna hitam kondisi baik',
        received_date: '2026-11-25',
        initial_condition: 'BAIK',
        storage_location_id: locA.id,
      });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        registration_code: 'BRB-2026-UNIK01',
        name: 'Barang Ganda',
        category: 'Elektronik',
        description: 'Mencoba kode registrasi yang sama',
        received_date: '2026-11-25',
        initial_condition: 'BAIK',
      });
    expect(duplicate.status).toBe(409);
  });

  it('7. Pencarian, filter, sorting, dan pagination bekerja dengan benar', async () => {
    for (let i = 1; i <= 5; i++) {
      await request(app)
        .post('/api/v1/evidence')
        .set('Authorization', 'Bearer token-petugas')
        .send({
          name: `Laptop Bukti Nomor ${i}`,
          category: i % 2 === 0 ? 'Dokumen & Surat' : 'Elektronik',
          description: `Deskripsi barang bukti uji ke-${i}`,
          received_date: `2026-11-0${i}`,
          initial_condition: 'BAIK',
          storage_location_id: locA.id,
        });
    }

    const page1 = await request(app)
      .get('/api/v1/evidence?search=Laptop&category=Elektronik&page=1&limit=2')
      .set('Authorization', 'Bearer token-admin');
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta.total).toBe(3);
    expect(page1.body.meta.total_pages).toBe(2);
  });

  it('8 & 9. Upload foto dengan tipe tidak valid ditolak dan foto privat tidak dapat diakses tanpa izin', async () => {
    const created = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        name: 'Kamera Digital Uji',
        category: 'Elektronik',
        description: 'Unit kamera digital lengkap lensa',
        received_date: '2026-11-25',
        initial_condition: 'BAIK',
        storage_location_id: locA.id,
      });
    const evidenceId = created.body.data.id;

    // Upload file teks (bukan gambar) harus ditolak
    const badUpload = await request(app)
      .post(`/api/v1/evidence/${evidenceId}/photos`)
      .set('Authorization', 'Bearer token-petugas')
      .attach('photo', Buffer.from('bukan-gambar'), {
        filename: 'script.txt',
        contentType: 'text/plain',
      });
    expect(badUpload.status).toBe(400);

    // Upload JPEG valid berhasil
    const goodUpload = await request(app)
      .post(`/api/v1/evidence/${evidenceId}/photos`)
      .set('Authorization', 'Bearer token-petugas')
      .attach('photo', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), {
        filename: 'bukti.jpg',
        contentType: 'image/jpeg',
      });
    expect(goodUpload.status).toBe(201);
    const photoId = goodUpload.body.data.id;

    // Akses tanpa token ditolak (401)
    const noAuth = await request(app).get(
      `/api/v1/evidence/${evidenceId}/photos/${photoId}/signed-url`,
    );
    expect(noAuth.status).toBe(401);

    // Petugas lain yang tidak terkait (IDOR) ditolak (403)
    const otherPetugas = await request(app)
      .get(`/api/v1/evidence/${evidenceId}/photos/${photoId}/signed-url`)
      .set('Authorization', 'Bearer token-petugas-2');
    expect(otherPetugas.status).toBe(403);

    // Admin berwenang memperoleh signed URL
    const adminAccess = await request(app)
      .get(`/api/v1/evidence/${evidenceId}/photos/${photoId}/signed-url`)
      .set('Authorization', 'Bearer token-admin');
    expect(adminAccess.status).toBe(200);
    expect(adminAccess.body.data.signed_url).toBeTruthy();
  });

  it('10, 11, 12, 13, 14. Alur end-to-end: pendaftaran, verifikasi, kunci edit, perpindahan tidak bisa dikonfirmasi 2x, dan audit log immutable', async () => {
    // Petugas mendaftarkan barang & mengajukan verifikasi
    const created = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        name: 'Hard Disk Eksternal 2TB',
        category: 'Elektronik',
        description: 'Media penyimpanan tersegel plastik bukti',
        received_date: '2026-11-26',
        initial_condition: 'TERSEGEL',
        storage_location_id: locA.id,
        submit_immediately: true,
      });
    expect(created.status).toBe(201);
    const evidenceId = created.body.data.id;
    const qrToken = created.body.data.qr_token;

    // QR Code validasi via backend (tidak berisi data sensitif)
    expect(qrToken).toMatch(/^[a-f0-9]{32}$/);
    const qrLookup = await request(app)
      .get(`/api/v1/evidence/qr/${qrToken}`)
      .set('Authorization', 'Bearer token-admin');
    expect(qrLookup.status).toBe(200);
    expect(qrLookup.body.data.id).toBe(evidenceId);

    // Muncul di antrean verifikasi Web Admin
    const queue = await request(app)
      .get('/api/v1/verifications')
      .set('Authorization', 'Bearer token-admin');
    expect(queue.status).toBe(200);
    expect(queue.body.data.some((i: { id: string }) => i.id === evidenceId)).toBe(true);

    // Petugas tidak boleh memverifikasi sendiri
    const petugasVerify = await request(app)
      .post(`/api/v1/evidence/${evidenceId}/verify`)
      .set('Authorization', 'Bearer token-petugas')
      .send({});
    expect(petugasVerify.status).toBe(403);

    // Admin menyetujui verifikasi
    const verified = await request(app)
      .post(`/api/v1/evidence/${evidenceId}/verify`)
      .set('Authorization', 'Bearer token-admin')
      .send({ reason: 'Data dan dokumentasi lengkap.' });
    expect(verified.status).toBe(200);
    expect(verified.body.data.management_status).toBe('TERVERIFIKASI');

    // Data terverifikasi tidak boleh diubah diam-diam via PATCH
    const silentEdit = await request(app)
      .patch(`/api/v1/evidence/${evidenceId}`)
      .set('Authorization', 'Bearer token-petugas')
      .send({ name: 'Ubah Diam-Diam' });
    expect(silentEdit.status).toBe(409);

    // Ajukan perpindahan dari locA ke locB
    const trCreate = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        evidence_id: evidenceId,
        to_location_id: locB.id,
        received_by: petugasDua.id,
        item_condition: 'TERSEGEL',
        notes: 'Pemindahan untuk persiapan pemeriksaan persidangan',
      });
    expect(trCreate.status).toBe(201);
    const transferId = trCreate.body.data.id;

    // Lokasi barang BELUM berubah sebelum dikonfirmasi
    const beforeConfirm = await request(app)
      .get(`/api/v1/evidence/${evidenceId}`)
      .set('Authorization', 'Bearer token-admin');
    expect(beforeConfirm.body.data.storage_location_id).toBe(locA.id);
    expect(beforeConfirm.body.data.management_status).toBe('DALAM_PERPINDAHAN');

    // Konfirmasi pertama oleh penerima yang ditunjuk berhasil
    const confirm1 = await request(app)
      .post(`/api/v1/transfers/${transferId}/confirm`)
      .set('Authorization', 'Bearer token-petugas-2')
      .send({ item_condition: 'TERSEGEL', notes: 'Diterima dalam kondisi utuh' });
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.data.status).toBe('SELESAI');

    // Lokasi resmi kini berpindah ke locB
    const afterConfirm = await request(app)
      .get(`/api/v1/evidence/${evidenceId}`)
      .set('Authorization', 'Bearer token-admin');
    expect(afterConfirm.body.data.storage_location_id).toBe(locB.id);
    expect(afterConfirm.body.data.management_status).toBe('TERVERIFIKASI');

    // Konfirmasi kedua pada perpindahan yang sama DITOLAK
    const confirm2 = await request(app)
      .post(`/api/v1/transfers/${transferId}/confirm`)
      .set('Authorization', 'Bearer token-admin')
      .send({});
    expect(confirm2.status).toBe(400);

    // Audit log tercatat dan tidak dapat dimodifikasi atau dihapus
    const logs = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', 'Bearer token-admin');
    expect(logs.status).toBe(200);
    expect(logs.body.data.length).toBeGreaterThanOrEqual(4);

    const tamperDelete = await request(app)
      .delete(`/api/v1/audit-logs/${logs.body.data[0].id}`)
      .set('Authorization', 'Bearer token-admin');
    expect(tamperDelete.status).toBe(403);
    expect(tamperDelete.body.error.code).toBe('AUDIT_IMMUTABLE');
  });

  it('15. Laporan sesuai filter dan hak akses (JSON, CSV, dan PDF)', async () => {
    await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', 'Bearer token-petugas')
      .send({
        name: 'Berkas Audit Keuangan',
        category: 'Dokumen & Surat',
        description: 'Dua bundel dokumen audit',
        received_date: '2026-11-29',
        initial_condition: 'BAIK',
        storage_location_id: locA.id,
      });

    // Petugas tidak diizinkan ekspor CSV global
    const petugasCsv = await request(app)
      .get('/api/v1/reports/evidence.csv')
      .set('Authorization', 'Bearer token-petugas');
    expect(petugasCsv.status).toBe(403);

    // Pimpinan dapat mengambil summary, laporan CSV, dan PDF
    const summary = await request(app)
      .get('/api/v1/reports/summary')
      .set('Authorization', 'Bearer token-pimpinan');
    expect(summary.status).toBe(200);
    expect(summary.body.data.total_evidence).toBe(1);

    const csvRes = await request(app)
      .get('/api/v1/reports/evidence.csv?category=Dokumen%20%26%20Surat')
      .set('Authorization', 'Bearer token-pimpinan');
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Berkas Audit Keuangan');

    const pdfRes = await request(app)
      .get('/api/v1/reports/evidence.pdf')
      .set('Authorization', 'Bearer token-pimpinan');
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.length).toBeGreaterThan(200);
  });
});
