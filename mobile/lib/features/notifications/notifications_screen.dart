import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/date_formatter.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../../shared/widgets/motion_widgets.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  List<NotificationItem> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(apiClientProvider).getNotifications();
      if (!mounted) return;
      setState(() {
        _items = list;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat notifikasi operasional.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notifikasi Operasional')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(count: 3)
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _load)
                : _items.isEmpty
                    ? const EmptyStateView(
                        icon: Icons.notifications_none_rounded,
                        title: 'Tidak Ada Tindak Lanjut Tertunda',
                        subtitle:
                            'Semua pengajuan verifikasi, perbaikan, dan konfirmasi perpindahan telah tertangani.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _items.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final n = _items[idx];
                          final iconPath = n.type == 'KONFIRMASI_PERPINDAHAN'
                              ? 'assets/images/ic_transfers.png'
                              : n.type == 'VERIFIKASI_MENUNGGU'
                                  ? 'assets/images/ic_verified.png'
                                  : 'assets/images/ic_notifications.png';
                          return FadeSlideIn(
                            delayMs: (idx * 45).clamp(0, 320),
                            child: Card(
                              child: ListTile(
                                contentPadding: const EdgeInsets.all(12),
                                leading: Image.asset(
                                  iconPath,
                                  width: 42,
                                  height: 42,
                                  errorBuilder: (_, __, ___) => const Icon(
                                    Icons.notifications_active_outlined,
                                    color: AppColors.secondaryBlue,
                                  ),
                                ),
                                title: Text(
                                  n.title,
                                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                                ),
                                subtitle: Text(
                                  '${n.message}\n${DateFormatter.formatDateTime(n.createdAt)}',
                                  style: const TextStyle(fontSize: 12.5),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
      ),
    );
  }
}
