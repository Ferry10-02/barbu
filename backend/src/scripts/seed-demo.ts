import { getSupabaseAdmin } from '../config/supabase';
import { generateOpaqueQrToken } from '../utils/export';

/**
 * Skrip opsional untuk membuat akun & barang bukti sintetis (DATA DEMO)
 * setelah migrasi SQL 001-006 dan seed.sql dijalankan di Supabase.
 */
async function main() {
  const demoPasswords = {
    admin: process.env.DEMO_ADMIN_PASSWORD,
    petugas: process.env.DEMO_PETUGAS_PASSWORD,
    pimpinan: process.env.DEMO_PIMPINAN_PASSWORD,
  };
  const missingPasswords = Object.entries(demoPasswords)
    .filter(([, password]) => !password)
    .map(([role]) => role);
  if (missingPasswords.length > 0) {
    console.error(`Set password demo melalui environment: ${missingPasswords.join(', ')}.`);
    process.exit(1);
  }

  const supabase = getSupabaseAdmin();
  const demoUsers = [
    {
      email: 'admin.demo@sibarbu.local',
      password: demoPasswords.admin!,
      full_name: 'Drs. Hendra Wijaya (DEMO Admin)',
      nip: '198502102010011001',
      role: 'admin',
      unit_kerja: 'Subbagian Pengelolaan Barang Bukti',
    },
    {
      email: 'petugas@barbu.id',
      password: demoPasswords.petugas!,
      full_name: 'Rina Kusuma, S.H. (DEMO Petugas)',
      nip: '199305152019012002',
      role: 'petugas',
      unit_kerja: 'Petugas Pencatat Barang Bukti',
    },
    {
      email: 'pimpinan.demo@sibarbu.local',
      password: demoPasswords.pimpinan!,
      full_name: 'Bambang Pratama, S.H., M.H. (DEMO Pimpinan)',
      nip: '197808202003011003',
      role: 'pimpinan',
      unit_kerja: 'Kepala Seksi Pengelolaan Barang Bukti',
    },
  ] as const;

  // Ambil daftar user Supabase Auth yang sudah ada agar idempotent
  const { data: authList } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const existingAuthByEmail = new Map(
    (authList?.users ?? []).map((u) => [(u.email ?? '').toLowerCase(), u.id]),
  );

  const userIds: Record<string, string> = {};

  for (const u of demoUsers) {
    let userId = existingAuthByEmail.get(u.email.toLowerCase());

    if (!userId) {
      const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true,
        user_metadata: { full_name: u.full_name },
        app_metadata: { role: u.role },
      });

      if (authErr || !authData.user) {
        console.error(`Gagal membuat ${u.email}:`, authErr?.message);
        continue;
      }
      userId = authData.user.id;
    } else {
      // Pastikan kata sandi demo sinkron jika user sudah terbuat sebelumnya
      await supabase.auth.admin.updateUserById(userId, {
        password: u.password,
        email_confirm: true,
        app_metadata: { role: u.role },
      });
    }

    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: userId,
        nip: u.nip,
        full_name: u.full_name,
        email: u.email,
        role: u.role,
        unit_kerja: u.unit_kerja,
        is_active: true,
      },
      { onConflict: 'id' },
    );

    if (profErr) {
      console.error(`Gagal menyimpan profil ${u.email}:`, profErr.message);
      continue;
    }

    userIds[u.role] = userId;
    console.log(`Siap akun demo ${u.role}: ${u.email}`);
  }

  const { data: locations, error: locErr } = await supabase
    .from('storage_locations')
    .select('id, code')
    .limit(3);
  if (locErr) {
    console.error('Gagal membaca storage_locations:', locErr.message);
  }

  const { data: cases, error: caseErr } = await supabase
    .from('cases')
    .select('id, case_reference_number')
    .not('case_reference_number', 'is', null)
    .limit(3);
  if (caseErr) {
    console.error('Gagal membaca cases:', caseErr.message);
  }

  if (userIds.petugas && locations && locations.length > 0) {
    const sampleItems = [
      {
        registration_code: 'BRB-2026-DEMO01',
        qr_token: generateOpaqueQrToken(),
        name: 'Laptop Kerja 14 Inci Warna Abu-abu (DEMO)',
        category: 'Elektronik',
        description:
          'Unit laptop sintetis dalam kondisi baik beserta charger untuk pengujian SI-BARBU.',
        case_id: cases && cases.length > 0 ? cases[0].id : null,
        case_reference_number:
          cases && cases.length > 0 ? cases[0].case_reference_number : 'REF-DEMO-2026-001',
        received_date: '2026-11-15',
        initial_condition: 'BAIK',
        current_condition: 'BAIK',
        management_status: 'TERVERIFIKASI',
        storage_location_id: locations[0].id,
        recorded_by: userIds.petugas,
        verified_by: userIds.admin ?? null,
        verified_at: new Date().toISOString(),
        notes: 'Data sintetis untuk demonstrasi.',
      },
      {
        registration_code: 'BRB-2026-DEMO02',
        qr_token: generateOpaqueQrToken(),
        name: 'Bundel Dokumen Kontrak Proyek 3 Map (DEMO)',
        category: 'Dokumen & Surat',
        description:
          'Tiga map dokumen cetak tersegel plastik arsip untuk pengujian verifikasi.',
        case_id: cases && cases.length > 1 ? cases[1].id : null,
        case_reference_number:
          cases && cases.length > 1 ? cases[1].case_reference_number : 'REF-DEMO-2026-002',
        received_date: '2026-11-28',
        initial_condition: 'TERSEGEL',
        current_condition: 'TERSEGEL',
        management_status: 'MENUNGGU_VERIFIKASI',
        storage_location_id: locations[1 % locations.length].id,
        recorded_by: userIds.petugas,
        verified_by: null as string | null,
        verified_at: null as string | null,
        notes: 'Menunggu pemeriksaan admin (data sintetis).',
      },
    ];

    for (const item of sampleItems) {
      const { error: evErr } = await supabase
        .from('evidence_items')
        .upsert(item, { onConflict: 'registration_code', ignoreDuplicates: true });
      if (evErr) {
        console.error(`Gagal seed barang bukti ${item.registration_code}:`, evErr.message);
      }
    }
    console.log('Data barang bukti sintetis (DEMO) berhasil disiapkan.');
  }
}

main().catch((err) => {
  console.error('Seed demo gagal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
