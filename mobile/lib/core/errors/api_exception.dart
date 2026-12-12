import 'package:dio/dio.dart';

class ApiException implements Exception {
  final int? statusCode;
  final String code;
  final String message;

  const ApiException({
    this.statusCode,
    required this.code,
    required this.message,
  });

  factory ApiException.fromDio(DioException err) {
    if (err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout ||
        err.type == DioExceptionType.sendTimeout) {
      return const ApiException(
        code: 'TIMEOUT',
        message: 'Koneksi ke server habis waktu. Periksa jaringan Anda lalu coba lagi.',
      );
    }

    if (err.type == DioExceptionType.connectionError) {
      return const ApiException(
        code: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server SI-BARBU. Pastikan backend aktif dan jaringan terhubung.',
      );
    }

    final response = err.response;
    final data = response?.data;
    if (data is Map<String, dynamic>) {
      final errorObj = data['error'];
      if (errorObj is Map<String, dynamic>) {
        return ApiException(
          statusCode: response?.statusCode,
          code: (errorObj['code'] ?? 'API_ERROR').toString(),
          message: (errorObj['message'] ?? 'Permintaan gagal diproses.').toString(),
        );
      }
      if (data['message'] != null) {
        return ApiException(
          statusCode: response?.statusCode,
          code: 'API_ERROR',
          message: data['message'].toString(),
        );
      }
    }

    return ApiException(
      statusCode: response?.statusCode,
      code: 'UNKNOWN_ERROR',
      message: 'Terjadi kesalahan saat berkomunikasi dengan server (HTTP ${response?.statusCode ?? '-'}).',
    );
  }

  @override
  String toString() => message;
}
