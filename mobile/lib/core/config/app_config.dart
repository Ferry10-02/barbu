/// Konfigurasi runtime aplikasi Android SI-BARBU.
/// JANGAN PERNAH menyimpan secret key atau service_role key di aplikasi klien!
class AppConfig {
  /// Default untuk Android emulator adalah 10.0.2.2; untuk perangkat fisik,
  /// jalankan dengan `--dart-define=API_BASE_URL=http://<IP_LAN_PC>:4000/api/v1`.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:4000/api/v1',
  );

  static const String appName = 'SI-BARBU';
  static const String appSubtitle =
      'Sistem Informasi Pendataan dan Pengelolaan Barang Bukti';
  // Allow the first request to a free public host to finish its cold start.
  static const Duration connectTimeout = Duration(seconds: 30);
  static const Duration receiveTimeout = Duration(seconds: 60);
}
