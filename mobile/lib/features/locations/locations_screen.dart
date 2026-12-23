import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../../shared/widgets/motion_widgets.dart';

class LocationsScreen extends ConsumerStatefulWidget {
  const LocationsScreen({super.key});

  @override
  ConsumerState<LocationsScreen> createState() => _LocationsScreenState();
}

class _LocationsScreenState extends ConsumerState<LocationsScreen> {
  List<StorageLocation> _locations = [];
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
      final list = await ref.read(apiClientProvider).listLocations();
      if (!mounted) return;
      setState(() {
        _locations = list;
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
        _error = 'Gagal memuat daftar lokasi penyimpanan.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Lokasi Penyimpanan')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList()
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _load)
                : _locations.isEmpty
                    ? const EmptyStateView(
                        icon: Icons.warehouse_outlined,
                        title: 'Belum Ada Lokasi Penyimpanan',
                        subtitle: 'Administrator dapat menambahkan daftar gudang dan rak penyimpanan.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _locations.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final loc = _locations[idx];
                          return FadeSlideIn(
                            delayMs: (idx * 45).clamp(0, 320),
                            child: Card(
                              child: ListTile(
                                contentPadding: const EdgeInsets.all(14),
                                leading: Image.asset(
                                  'assets/images/ic_locations.png',
                                  width: 44,
                                  height: 44,
                                  errorBuilder: (_, __, ___) => Container(
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: AppColors.primaryNavy.withValues(alpha: 0.1),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: const Icon(
                                      Icons.warehouse_outlined,
                                      color: AppColors.primaryNavy,
                                    ),
                                  ),
                                ),
                                title: Text(
                                  '${loc.code} — ${loc.name}',
                                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5),
                                ),
                                subtitle: Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text(
                                    '${loc.building} • ${loc.room}${loc.rack != null ? ' • ${loc.rack}' : ''}\nKapasitas: ${loc.capacity} unit',
                                    style: const TextStyle(fontSize: 12.5),
                                  ),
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
