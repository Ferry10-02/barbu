import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStorage {
  static const _accessKey = 'sibarbu_access_token';
  static const _refreshKey = 'sibarbu_refresh_token';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  String? _memAccess;
  String? _memRefresh;

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    _memAccess = accessToken;
    _memRefresh = refreshToken;
    try {
      await _storage.write(key: _accessKey, value: accessToken);
      await _storage.write(key: _refreshKey, value: refreshToken);
    } catch (_) {
      // Fallback ke memori bila berjalan pada environment test tanpa secure storage plugin
    }
  }

  Future<String?> getAccessToken() async {
    if (_memAccess != null) return _memAccess;
    try {
      _memAccess = await _storage.read(key: _accessKey);
    } catch (_) {}
    return _memAccess;
  }

  Future<String?> getRefreshToken() async {
    if (_memRefresh != null) return _memRefresh;
    try {
      _memRefresh = await _storage.read(key: _refreshKey);
    } catch (_) {}
    return _memRefresh;
  }

  Future<void> clear() async {
    _memAccess = null;
    _memRefresh = null;
    try {
      await _storage.delete(key: _accessKey);
      await _storage.delete(key: _refreshKey);
    } catch (_) {}
  }
}
