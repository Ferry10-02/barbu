import { getSupabaseAdmin } from '../config/supabase';

/**
 * Skrip bootstrap aman untuk membuat akun Administrator pertama SI-BARBU.
 * Jalankan dari PowerShell:
 *   $env:BOOTSTRAP_ADMIN_EMAIL="admin@sibarbu.demo"
 *   $env:BOOTSTRAP_ADMIN_PASSWORD="PasswordKuat123!"
 *   $env:BOOTSTRAP_ADMIN_NAME="Administrator SI-BARBU"
 *   npm.cmd run bootstrap:admin
 */
async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Administrator SI-BARBU';
  const nip = process.env.BOOTSTRAP_ADMIN_NIP?.trim() || '199001012020011001';

  if (!email || !password) {
    console.error(
      'ERROR: Variabel environment BOOTSTRAP_ADMIN_EMAIL dan BOOTSTRAP_ADMIN_PASSWORD wajib diisi.',
    );
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('ERROR: BOOTSTRAP_ADMIN_PASSWORD minimal 10 karakter.');
    process.exit(1);
  }

  const supabase = getSupabaseAdmin();

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id, email, role')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    console.log(`Akun admin dengan email ${email} sudah terdaftar (id: ${existingProfile.id}).`);
    return;
  }

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: { role: 'admin' },
  });

  if (createErr || !created.user) {
    console.error('Gagal membuat user di Supabase Auth:', createErr?.message);
    process.exit(1);
  }

  const { error: profErr } = await supabase.from('profiles').insert({
    id: created.user.id,
    nip,
    full_name: fullName,
    email,
    role: 'admin',
    unit_kerja: 'Bidang Pemulihan Aset dan Pengelolaan Barang Bukti',
    is_active: true,
  });

  if (profErr) {
    console.error('Gagal menyimpan profil admin:', profErr.message);
    process.exit(1);
  }

  console.log(`Berhasil membuat akun Administrator pertama: ${email} (id: ${created.user.id})`);
}

main().catch((err) => {
  console.error('Bootstrap gagal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
