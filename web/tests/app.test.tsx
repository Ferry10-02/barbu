import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '../src/components/ui';
import { AuthProvider } from '../src/context/AuthContext';
import { LoginPage } from '../src/pages/LoginPage';
import { formatDateId, formatDateTimeId, statusLabel } from '../src/utils/format';

describe('SI-BARBU React Web Admin — Unit & Component Tests', () => {
  it('Memformat tanggal Indonesia dd/MM/yyyy dan waktu Asia/Jakarta (WIB)', () => {
    expect(formatDateId('2026-12-07')).toBe('07/12/2026');
    expect(formatDateTimeId('2026-12-07T03:30:00Z')).toBe('07/12/2026 10:30 WIB');
    expect(statusLabel('MENUNGGU_VERIFIKASI')).toBe('Menunggu Verifikasi');
  });

  it('StatusBadge menampilkan label Bahasa Indonesia sesuai status', () => {
    render(<StatusBadge status="TERVERIFIKASI" />);
    expect(screen.getByText('Terverifikasi')).toBeInTheDocument();
  });

  it('LoginPage menampilkan form Bahasa Indonesia dan validasi email/password kosong', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Masuk Web Admin')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Masuk ke Dashboard' }));
    expect(screen.getByText('Masukkan alamat email yang valid.')).toBeInTheDocument();
  });
});
