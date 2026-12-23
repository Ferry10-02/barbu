import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sibarbu_mobile/core/theme/app_theme.dart';
import 'package:sibarbu_mobile/core/utils/date_formatter.dart';
import 'package:sibarbu_mobile/features/auth/login_screen.dart';
import 'package:sibarbu_mobile/shared/widgets/common_widgets.dart';

void main() {
  test('DateFormatter memformat tanggal Indonesia dd/MM/yyyy dan WIB', () {
    expect(DateFormatter.formatDate('2026-11-25'), '25/11/2026');
    expect(DateFormatter.formatDateTime('2026-11-25T03:30:00Z'), '25/11/2026 10:30 WIB');
  });

  testWidgets('LoginScreen menampilkan form validasi Bahasa Indonesia', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.buildTheme(useSystemFont: true),
          home: const LoginScreen(),
        ),
      ),
    );

    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('SI-BARBU'), findsOneWidget);
    expect(find.text('Masuk ke Akun Petugas'), findsOneWidget);

    await tester.ensureVisible(find.text('Masuk'));
    await tester.tap(find.text('Masuk'));
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('Email wajib diisi.'), findsOneWidget);
    expect(find.text('Kata sandi wajib diisi.'), findsOneWidget);
  });

  testWidgets('ErrorRetryView dan StatusBadge merender dengan benar', (tester) async {
    var retried = false;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.buildTheme(useSystemFont: true),
        home: Scaffold(
          body: Column(
            children: [
              const StatusBadge(status: 'TERVERIFIKASI'),
              Expanded(
                child: ErrorRetryView(
                  message: 'Koneksi jaringan terputus.',
                  onRetry: () => retried = true,
                ),
              ),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Terverifikasi'), findsOneWidget);
    expect(find.text('Koneksi jaringan terputus.'), findsOneWidget);
    await tester.tap(find.text('Coba Lagi'));
    expect(retried, isTrue);
  });
}
