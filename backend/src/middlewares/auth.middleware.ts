import { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env';
import { getSupabaseAdmin, getSupabasePublic } from '../config/supabase';
import { AuthTokenVerifier, SibarbuRepository } from '../repositories/repository.interface';
import { UserProfile, UserRole } from '../types/domain';
import { AppError } from '../utils/response';

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
    }
  }
}

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

export class SupabaseAuthVerifier implements AuthTokenVerifier {
  async verifyAccessToken(token: string): Promise<{ userId: string; email?: string }> {
    // 1. Verifikasi asimetris menggunakan JWKS Supabase bila tersedia
    if (env.SUPABASE_JWKS_URL && env.SUPABASE_URL) {
      try {
        if (!cachedJwks) {
          cachedJwks = createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL));
        }
        const { payload } = await jwtVerify(token, cachedJwks, {
          issuer: `${env.SUPABASE_URL}/auth/v1`,
        });
        if (typeof payload.sub === 'string' && payload.sub.length > 0) {
          return {
            userId: payload.sub,
            email: typeof payload.email === 'string' ? payload.email : undefined,
          };
        }
      } catch {
        // Fallback ke verifikasi langsung Supabase Auth API (menangani HS256/key rotation)
      }
    }

    // 2. Fallback verifikasi resmi via Supabase Auth getUser
    const supabase = getSupabasePublic();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      throw new AppError(401, 'TOKEN_INVALID', 'Token autentikasi tidak valid atau telah kedaluwarsa.');
    }

    return {
      userId: data.user.id,
      email: data.user.email,
    };
  }

  async signInWithPassword(email: string, password: string) {
    const supabase = getSupabasePublic();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.name === 'AuthRetryableFetchError') {
      throw new AppError(
        503,
        'AUTH_SERVICE_UNAVAILABLE',
        'Layanan login tidak dapat menjangkau Supabase. Periksa koneksi server dan coba lagi.',
      );
    }
    if (error || !data.session || !data.user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi tidak valid.');
    }
    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user_id: data.user.id,
    };
  }

  async refreshSession(refreshToken: string) {
    const supabase = getSupabasePublic();
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session || !data.user) {
      throw new AppError(401, 'REFRESH_FAILED', 'Sesi tidak dapat diperbarui. Silakan masuk kembali.');
    }
    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user_id: data.user.id,
    };
  }

  async createAuthUser(input: {
    email: string;
    password: string;
    full_name: string;
    role: UserRole;
  }): Promise<{ id: string }> {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name,
      },
      app_metadata: {
        role: input.role,
      },
    });
    if (error || !data.user) {
      const status = error?.message.toLowerCase().includes('already') ? 409 : 400;
      throw new AppError(
        status,
        'USER_CREATE_FAILED',
        error?.message || 'Gagal membuat akun pengguna pada layanan autentikasi.',
      );
    }
    return { id: data.user.id };
  }
}

export function createAuthMiddleware(
  repository: SibarbuRepository,
  authVerifier: AuthTokenVerifier,
) {
  return async function authenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new AppError(401, 'UNAUTHORIZED', 'Header Authorization Bearer wajib disertakan.');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Token autentikasi kosong.');
      }

      const verified = await authVerifier.verifyAccessToken(token);

      // Selalu ambil profil & peran dari sumber tepercaya di database, BUKAN dari klien!
      const profile = await repository.getProfileById(verified.userId);
      if (!profile) {
        throw new AppError(
          403,
          'PROFILE_NOT_FOUND',
          'Profil pengguna belum terdaftar di sistem SI-BARBU.',
        );
      }

      if (!profile.is_active) {
        throw new AppError(
          403,
          'ACCOUNT_INACTIVE',
          'Akun Anda berstatus tidak aktif. Hubungi Administrator.',
        );
      }

      req.user = profile;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return function authorize(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Pengguna belum terautentikasi.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Akses ditolak. Peran '${req.user.role}' tidak memiliki kewenangan untuk tindakan ini.`,
        ),
      );
      return;
    }

    next();
  };
}
