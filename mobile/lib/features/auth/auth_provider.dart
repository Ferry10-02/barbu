import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../shared/models/models.dart';
import '../../shared/services/token_storage.dart';

class AuthState {
  final bool isInitializing;
  final bool isLoading;
  final UserProfile? user;
  final String? error;

  const AuthState({
    this.isInitializing = true,
    this.isLoading = false,
    this.user,
    this.error,
  });

  bool get isAuthenticated => user != null;

  AuthState copyWith({
    bool? isInitializing,
    bool? isLoading,
    UserProfile? user,
    bool clearUser = false,
    String? error,
    bool clearError = false,
  }) {
    return AuthState(
      isInitializing: isInitializing ?? this.isInitializing,
      isLoading: isLoading ?? this.isLoading,
      user: clearUser ? null : (user ?? this.user),
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiClient _api;
  final TokenStorage _storage;

  AuthNotifier(this._api, this._storage) : super(const AuthState()) {
    restoreSession();
  }

  Future<void> restoreSession() async {
    final token = await _storage.getAccessToken();
    if (!mounted) return;
    if (token == null || token.isEmpty) {
      state = state.copyWith(isInitializing: false, clearUser: true);
      return;
    }
    try {
      final profile = await _api.getMe();
      if (!mounted) return;
      state = state.copyWith(isInitializing: false, user: profile, clearError: true);
    } catch (_) {
      await _storage.clear();
      if (!mounted) return;
      state = state.copyWith(isInitializing: false, clearUser: true);
    }
  }

  Future<bool> login(String email, String password) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final result = await _api.login(email.trim(), password);
      await _storage.saveTokens(
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      );
      if (!mounted) return false;
      state = state.copyWith(
        isInitializing: false,
        isLoading: false,
        user: result.user,
        clearError: true,
      );
      return true;
    } on ApiException catch (e) {
      if (!mounted) return false;
      state = state.copyWith(isLoading: false, error: e.message);
      return false;
    } catch (e) {
      if (!mounted) return false;
      state = state.copyWith(
        isLoading: false,
        error: 'Gagal masuk. Periksa koneksi jaringan Anda.',
      );
      return false;
    }
  }

  Future<void> logout() async {
    await _storage.clear();
    if (!mounted) return;
    state = const AuthState(isInitializing: false);
  }

  void handleSessionExpired() {
    if (!mounted) return;
    if (state.isAuthenticated) {
      state = const AuthState(
        isInitializing: false,
        error: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      );
    }
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  final api = ref.watch(apiClientProvider);
  final storage = ref.watch(tokenStorageProvider);
  final notifier = AuthNotifier(api, storage);

  ref.listen<int>(sessionExpiredSignalProvider, (prev, next) {
    if (prev != null && next != prev) {
      notifier.handleSessionExpired();
    }
  });

  return notifier;
});
