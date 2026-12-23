import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';
import '../../core/config/app_config.dart';
import '../../core/errors/api_exception.dart';
import '../../shared/models/models.dart';
import '../../shared/services/token_storage.dart';

final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

/// Counter signal incremented whenever token refresh fails so AuthNotifier
/// can synchronize state and redirect to `/login` without circular providers.
final sessionExpiredSignalProvider = StateProvider<int>((ref) => 0);

final apiClientProvider = Provider<ApiClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  return ApiClient(
    storage,
    onSessionExpired: () {
      ref.read(sessionExpiredSignalProvider.notifier).state++;
    },
  );
});

class ApiClient {
  final TokenStorage _tokenStorage;
  final void Function()? _onSessionExpired;
  late final Dio _dio;
  Future<String?>? _refreshInFlight;

  ApiClient(this._tokenStorage, {void Function()? onSessionExpired})
      : _onSessionExpired = onSessionExpired {
    _dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: AppConfig.connectTimeout,
        receiveTimeout: AppConfig.receiveTimeout,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _tokenStorage.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final path = err.requestOptions.path;
          final alreadyRetried = err.requestOptions.extra['retried'] == true;

          if (status == 401 &&
              !alreadyRetried &&
              !path.contains('/auth/login') &&
              !path.contains('/auth/refresh')) {
            final newAccess = await _refreshAccessToken();
            if (newAccess != null && newAccess.isNotEmpty) {
              // Dio 5 FormData streams cannot be reused once finalized;
              // callers such as uploadEvidencePhoto handle rebuilding FormData.
              if (err.requestOptions.data is FormData) {
                err.requestOptions.extra['tokenRefreshed'] = true;
                return handler.next(err);
              }
              try {
                final retryOpts = err.requestOptions;
                retryOpts.extra['retried'] = true;
                retryOpts.headers['Authorization'] = 'Bearer $newAccess';
                final retryRes = await _dio.fetch(retryOpts);
                return handler.resolve(retryRes);
              } on DioException catch (retryErr) {
                return handler.next(retryErr);
              } catch (_) {
                return handler.next(err);
              }
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  /// Single-flight refresh token exchange to prevent concurrent 401 races
  /// from invalidating rotated Supabase refresh tokens.
  Future<String?> _refreshAccessToken() {
    final existing = _refreshInFlight;
    if (existing != null) return existing;

    final future = () async {
      final refreshToken = await _tokenStorage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        await _tokenStorage.clear();
        _onSessionExpired?.call();
        return null;
      }

      try {
        final refreshDio = Dio(
          BaseOptions(
            baseUrl: AppConfig.apiBaseUrl,
            connectTimeout: AppConfig.connectTimeout,
            receiveTimeout: AppConfig.receiveTimeout,
            headers: {
              'Accept': 'application/json',
              'Content-Type': 'application/json',
            },
          ),
        );
        final res = await refreshDio.post(
          '/auth/refresh',
          data: {'refresh_token': refreshToken},
        );
        final data = res.data['data'] as Map<String, dynamic>;
        final newAccess = data['access_token'].toString();
        final newRefresh = data['refresh_token'].toString();
        await _tokenStorage.saveTokens(
          accessToken: newAccess,
          refreshToken: newRefresh,
        );
        return newAccess;
      } catch (_) {
        await _tokenStorage.clear();
        _onSessionExpired?.call();
        return null;
      } finally {
        _refreshInFlight = null;
      }
    }();

    _refreshInFlight = future;
    return future;
  }

  Future<T> _request<T>(Future<Response<dynamic>> Function() call, T Function(dynamic) mapper) async {
    try {
      final res = await call();
      return mapper(res.data);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    } on ApiException {
      rethrow;
    } catch (_) {
      throw const ApiException(
        code: 'PARSE_ERROR',
        message: 'Format respons server tidak valid. Silakan coba lagi.',
      );
    }
  }

  // AUTH
  Future<({String accessToken, String refreshToken, UserProfile user})> login(
    String email,
    String password,
  ) {
    return _request(
      () => _dio.post('/auth/login', data: {'email': email, 'password': password}),
      (body) {
        final data = body['data'] as Map<String, dynamic>;
        return (
          accessToken: data['access_token'].toString(),
          refreshToken: data['refresh_token'].toString(),
          user: UserProfile.fromJson(data['user'] as Map<String, dynamic>),
        );
      },
    );
  }

  Future<UserProfile> getMe() {
    return _request(
      () => _dio.get('/auth/me'),
      (body) => UserProfile.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<List<NotificationItem>> getNotifications() {
    return _request(
      () => _dio.get('/auth/notifications'),
      (body) => (body['data'] as List<dynamic>)
          .map((e) => NotificationItem.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  // DASHBOARD / REPORTS
  Future<DashboardSummary> getSummary({String? dateFrom, String? dateTo}) {
    return _request(
      () => _dio.get(
        '/reports/summary',
        queryParameters: {
          if (dateFrom != null && dateFrom.isNotEmpty) 'date_from': dateFrom,
          if (dateTo != null && dateTo.isNotEmpty) 'date_to': dateTo,
        },
      ),
      (body) => DashboardSummary.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  // EVIDENCE
  Future<({List<EvidenceItem> items, PaginationMeta meta})> listEvidence({
    String? search,
    String? category,
    String? status,
    String? locationId,
    String sortBy = 'created_at',
    String sortOrder = 'desc',
    int page = 1,
    int limit = 15,
  }) {
    return _request(
      () => _dio.get(
        '/evidence',
        queryParameters: {
          if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
          if (category != null && category.isNotEmpty) 'category': category,
          if (status != null && status.isNotEmpty) 'status': status,
          if (locationId != null && locationId.isNotEmpty) 'location_id': locationId,
          'sort_by': sortBy,
          'sort_order': sortOrder,
          'page': page,
          'limit': limit,
        },
      ),
      (body) => (
        items: (body['data'] as List<dynamic>)
            .map((e) => EvidenceItem.fromJson(e as Map<String, dynamic>))
            .toList(),
        meta: PaginationMeta.fromJson(body['meta'] as Map<String, dynamic>?),
      ),
    );
  }

  Future<EvidenceItem> getEvidenceDetail(String id) {
    return _request(
      () => _dio.get('/evidence/$id'),
      (body) => EvidenceItem.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceItem> lookupByQrToken(String qrToken) {
    final encoded = Uri.encodeComponent(qrToken.trim());
    return _request(
      () => _dio.get('/evidence/qr/$encoded'),
      (body) => EvidenceItem.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceItem> createEvidence(Map<String, dynamic> payload) {
    return _request(
      () => _dio.post('/evidence', data: payload),
      (body) => EvidenceItem.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceItem> updateEvidence(String id, Map<String, dynamic> payload) {
    return _request(
      () => _dio.patch('/evidence/$id', data: payload),
      (body) => EvidenceItem.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceItem> submitEvidence(String id) {
    return _request(
      () => _dio.post('/evidence/$id/submit'),
      (body) => EvidenceItem.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<void> requestCorrection(
    String evidenceId,
    String reason,
    Map<String, dynamic> proposedChanges,
  ) {
    return _request(
      () => _dio.post(
        '/evidence/$evidenceId/corrections',
        data: {'reason': reason, 'proposed_changes': proposedChanges},
      ),
      (_) {},
    );
  }

  Future<EvidencePhoto> uploadEvidencePhoto({
    required String evidenceId,
    required List<int> bytes,
    required String fileName,
    required String mimeType,
    String? caption,
  }) async {
    final parts = mimeType.split('/');
    FormData buildFormData() => FormData.fromMap({
          'photo': MultipartFile.fromBytes(
            bytes,
            filename: fileName,
            contentType: MediaType(parts.first, parts.length > 1 ? parts[1] : 'jpeg'),
          ),
          if (caption != null && caption.trim().isNotEmpty) 'caption': caption.trim(),
        });

    Future<Response<dynamic>> sendOnce({required bool retried}) => _dio.post(
          '/evidence/$evidenceId/photos',
          data: buildFormData(),
          options: Options(
            contentType: 'multipart/form-data',
            extra: {'retried': retried},
          ),
        );

    try {
      final res = await sendOnce(retried: false);
      return EvidencePhoto.fromJson(res.data['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401 &&
          e.requestOptions.extra['tokenRefreshed'] == true) {
        return _request(
          () => sendOnce(retried: true),
          (body) => EvidencePhoto.fromJson(body['data'] as Map<String, dynamic>),
        );
      }
      throw ApiException.fromDio(e);
    } on ApiException {
      rethrow;
    } catch (_) {
      throw const ApiException(
        code: 'PARSE_ERROR',
        message: 'Format respons unggah foto tidak valid.',
      );
    }
  }

  Future<({List<VerificationRecord> verifications, List<EvidenceTransfer> transfers})>
      getEvidenceHistory(String id) {
    return _request(
      () => _dio.get('/evidence/$id/history'),
      (body) {
        final data = body['data'] as Map<String, dynamic>;
        return (
          verifications: (data['verifications'] as List<dynamic>? ?? [])
              .map((e) => VerificationRecord.fromJson(e as Map<String, dynamic>))
              .toList(),
          transfers: (data['transfers'] as List<dynamic>? ?? [])
              .map((e) => EvidenceTransfer.fromJson(e as Map<String, dynamic>))
              .toList(),
        );
      },
    );
  }

  // LOCATIONS & CASES & USERS DIRECTORY
  Future<List<StorageLocation>> listLocations() {
    return _request(
      () => _dio.get('/locations', queryParameters: {'limit': 100, 'is_active': 'true'}),
      (body) => (body['data'] as List<dynamic>)
          .map((e) => StorageLocation.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  Future<List<CaseRecord>> listCases({String? search}) {
    return _request(
      () => _dio.get(
        '/cases',
        queryParameters: {
          'limit': 100,
          if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
        },
      ),
      (body) => (body['data'] as List<dynamic>)
          .map((e) => CaseRecord.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  Future<CaseRecord> createCase(Map<String, dynamic> payload) {
    return _request(
      () => _dio.post('/cases', data: payload),
      (body) => CaseRecord.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<List<Map<String, dynamic>>> listUserDirectory() {
    return _request(
      () => _dio.get('/users/directory'),
      (body) => List<Map<String, dynamic>>.from(body['data'] as List<dynamic>),
    );
  }

  // TRANSFERS
  Future<List<EvidenceTransfer>> listTransfers({String? status}) {
    return _request(
      () => _dio.get(
        '/transfers',
        queryParameters: {
          'limit': 50,
          if (status != null && status.isNotEmpty) 'status': status,
        },
      ),
      (body) => (body['data'] as List<dynamic>)
          .map((e) => EvidenceTransfer.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  Future<EvidenceTransfer> createTransfer(Map<String, dynamic> payload) {
    return _request(
      () => _dio.post('/transfers', data: payload),
      (body) => EvidenceTransfer.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceTransfer> confirmTransfer(
    String transferId, {
    String? condition,
    String? notes,
  }) {
    return _request(
      () => _dio.post(
        '/transfers/$transferId/confirm',
        data: {
          if (condition != null) 'item_condition': condition,
          if (notes != null && notes.isNotEmpty) 'notes': notes,
        },
      ),
      (body) => EvidenceTransfer.fromJson(body['data'] as Map<String, dynamic>),
    );
  }

  Future<EvidenceTransfer> rejectTransfer(String transferId, String reason) {
    return _request(
      () => _dio.post('/transfers/$transferId/reject', data: {'reason': reason}),
      (body) => EvidenceTransfer.fromJson(body['data'] as Map<String, dynamic>),
    );
  }
}
