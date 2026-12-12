import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../auth/auth_provider.dart';

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  DashboardSummary? _summary;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final summary = await ref.read(apiClientProvider).getSummary();
      if (!mounted) return;
      setState(() {
        _summary = summary;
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
        _error = 'Gagal memuat ringkasan dashboard.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final canCreate = user?.role == 'petugas' || user?.role == 'admin';

    return Scaffold(
      appBar: AppBar(
        title: const Text('SI-BARBU'),
        actions: [
          IconButton(
            tooltip: 'Pindai QR Code',
            icon: const Icon(Icons.qr_code_scanner_rounded),
            onPressed: () => context.push('/qr-scan'),
          ),
          IconButton(
            tooltip: 'Notifikasi',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () => context.push('/notifications'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: _loading
            ? const SkeletonList(count: 4)
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _loadData)
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // Kartu identitas pengguna
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: AppColors.primaryNavy,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Selamat datang, ${user?.fullName ?? 'Pengguna'}',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 17,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: 0.16),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    AppConstants.roleLabel(user?.role ?? 'petugas'),
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    user?.unitKerja ?? '',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Color(0xFFCBD5E1),
                                      fontSize: 12.5,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Grid metrik
                      GridView.count(
                        crossAxisCount: 2,
                        crossAxisSpacing: 12,
                        mainAxisSpacing: 12,
                        childAspectRatio: 1.2,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        children: [
                          StatMetricCard(
                            label: user?.role == 'petugas'
                                ? 'Barang Dicatat'
                                : 'Total Terdaftar',
                            value: '${_summary?.totalEvidence ?? 0}',
                            icon: Icons.inventory_2_outlined,
                            accentColor: AppColors.primaryNavy,
                            onTap: () => context.go('/evidence'),
                          ),
                          StatMetricCard(
                            label: 'Menunggu Verifikasi',
                            value: '${_summary?.pendingVerification ?? 0}',
                            icon: Icons.hourglass_top_rounded,
                            accentColor: AppColors.secondaryBlue,
                            onTap: () => context.go('/evidence'),
                          ),
                          StatMetricCard(
                            label: 'Perlu Perbaikan',
                            value: '${_summary?.needsRevision ?? 0}',
                            icon: Icons.edit_note_rounded,
                            accentColor: AppColors.warning,
                            onTap: () => context.go('/evidence'),
                          ),
                          StatMetricCard(
                            label: 'Dalam Perpindahan',
                            value: '${_summary?.inTransfer ?? 0}',
                            icon: Icons.swap_horiz_rounded,
                            accentColor: AppColors.success,
                            onTap: () => context.go('/transfers'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 20),

                      // Aksi cepat
                      const Text(
                        'Aksi Operasional',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          if (canCreate)
                            FilledButton.icon(
                              onPressed: () => context.push('/evidence/new'),
                              icon: const Icon(Icons.add_box_outlined, size: 18),
                              label: const Text('Catat Barang Bukti'),
                            ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/qr-scan'),
                            icon: const Icon(Icons.qr_code_scanner_rounded, size: 18),
                            label: const Text('Pindai QR'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/cases'),
                            icon: const Icon(Icons.gavel_outlined, size: 18),
                            label: const Text('Referensi Perkara'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/locations'),
                            icon: const Icon(Icons.warehouse_outlined, size: 18),
                            label: const Text('Lokasi Gudang'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/reports'),
                            icon: const Icon(Icons.assessment_outlined, size: 18),
                            label: const Text('Ringkasan Laporan'),
                          ),
                        ],
                      ),

                      const SizedBox(height: 20),
                      if ((_summary?.byCategory ?? []).isNotEmpty) ...[
                        const Text(
                          'Distribusi per Kategori',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              children: (_summary?.byCategory ?? []).map((entry) {
                                final cat = (entry['category'] ?? '-').toString();
                                final count = (entry['count'] as num?)?.toInt() ?? 0;
                                final total = (_summary?.totalEvidence ?? 1).clamp(1, 999999);
                                return Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 6),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Text(cat, style: const TextStyle(fontSize: 13.5)),
                                          Text(
                                            '$count barang',
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 6),
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(999),
                                        child: LinearProgressIndicator(
                                          value: count / total,
                                          minHeight: 7,
                                          backgroundColor: AppColors.background,
                                          color: AppColors.secondaryBlue,
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              }).toList(),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
      ),
    );
  }
}
