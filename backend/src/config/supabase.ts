import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

let adminClient: SupabaseClient | null = null;
let publicClient: SupabaseClient | null = null;

/**
 * Client server-side dengan secret key (hanya digunakan di backend setelah verifikasi otorisasi eksplisit).
 * JANGAN PERNAH mengekspos secret key ke frontend Flutter.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    throw new Error(
      'Konfigurasi SUPABASE_URL dan SUPABASE_SECRET_KEY belum tersedia di environment backend.',
    );
  }
  if (!adminClient) {
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}

/**
 * Client dengan publishable key untuk operasi autentikasi login/refresh Supabase Auth.
 */
export function getSupabasePublic(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      'Konfigurasi SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY belum tersedia di environment backend.',
    );
  }
  if (!publicClient) {
    publicClient = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return publicClient;
}
