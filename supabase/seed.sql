-- ==============================================================================
-- SI-BARBU Seed Data Sintetis (DATA DEMO / PENGEMBANGAN)
-- CATATAN: Seluruh data di bawah ini adalah DATA SINTETIS untuk keperluan
-- pengembangan dan pengujian akademik, BUKAN data resmi lembaga mana pun.
-- ==============================================================================

-- 1. Kategori Barang Bukti (Referensi)
INSERT INTO public.evidence_categories (code, name, description)
VALUES
    ('KAT-ELK', 'Elektronik', 'Perangkat telepon genggam, laptop, media penyimpanan, CCTV (data sintetis).'),
    ('KAT-DOK', 'Dokumen & Surat', 'Berkas kontrak, bukti transaksi, dokumen cetak yang disita (data sintetis).'),
    ('KAT-KDR', 'Kendaraan', 'Kendaraan roda dua atau roda empat beserta kelengkapannya (data sintetis).'),
    ('KAT-UAG', 'Uang Tunai & Berharga', 'Uang tunai atau instrumen bernilai dalam kemasan tersegel (data sintetis).'),
    ('KAT-NRK', 'Narkotika & Obat Terlarang', 'Barang bukti tersegel laboratorium sesuai protokol penyimpanan khusus (data sintetis).'),
    ('KAT-LNN', 'Barang Lainnya', 'Barang bukti fisik lain yang tidak termasuk kategori di atas (data sintetis).')
ON CONFLICT (code) DO NOTHING;

-- 2. Lokasi Penyimpanan Sintetis
INSERT INTO public.storage_locations (code, name, building, room, rack, capacity, description)
VALUES
    ('LOK-GD1-R01-A1', 'Gudang Utama - Rak Elektronik A1', 'Gedung Barang Bukti I', 'Ruang Penyimpanan 01', 'Rak A1', 120, 'Penyimpanan perangkat elektronik dengan pengendalian kelembapan (sintetis).'),
    ('LOK-GD1-R02-B1', 'Gudang Utama - Lemari Dokumen B1', 'Gedung Barang Bukti I', 'Ruang Arsip 02', 'Lemari B1', 250, 'Lemari arsip tahan api untuk berkas dan surat (sintetis).'),
    ('LOK-GD1-R03-K1', 'Ruang Khusus Tersegel K1', 'Gedung Barang Bukti I', 'Ruang Akses Terbatas 03', 'Brankas K1', 80, 'Ruang akses terbatas dengan pengamanan berlapis (sintetis).'),
    ('LOK-GD2-H01-P1', 'Halaman Parkir Tertutup P1', 'Gedung Barang Bukti II', 'Area Kendaraan 01', 'Blok P1', 40, 'Area penyimpanan kendaraan roda dua dan roda empat (sintetis).'),
    ('LOK-GD1-R04-C2', 'Ruang Transit Pemeriksaan C2', 'Gedung Barang Bukti I', 'Ruang Transit 04', 'Rak C2', 60, 'Area transit sementara sebelum penempatan permanen atau persidangan (sintetis).')
ON CONFLICT (code) DO NOTHING;

-- 3. Referensi Perkara Sintetis (tanpa data pribadi sensitif)
INSERT INTO public.cases (case_reference_number, title, case_type, status, handling_unit, notes)
VALUES
    ('REF-DEMO-2026-001', 'Perkara Sintetis Penggelapan Aset Inventaris', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-002', 'Perkara Sintetis Pemalsuan Dokumen Niaga', 'Pidana Khusus', 'PROSES_SIDANG', 'Seksi Tindak Pidana Khusus', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-003', 'Perkara Sintetis Pencurian Kendaraan Bermotor', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-004', 'Perkara Sintetis Tindak Pidana Transaksi Elektronik', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.')
ON CONFLICT (case_reference_number) DO NOTHING;

-- CATATAN PENTING:
-- Akun pengguna (Admin pertama, Petugas, Pimpinan) dan contoh barang bukti sintetis
-- dibuat melalui skrip bootstrap aman di backend (`npm.cmd run bootstrap:admin` / `npm.cmd run seed:demo`)
-- agar akun dibuat secara sah melalui Supabase Auth Admin API tanpa menulis password hash mentah di SQL.
