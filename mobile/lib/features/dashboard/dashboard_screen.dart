import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../../shared/widgets/motion_widgets.dart';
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
        titleSpacing: 16,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(9),
              child: Image.asset(
                'assets/images/app_logo.png',
                width: 30,
                height: 30,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const Icon(Icons.shield_outlined, size: 22),
              ),
            ),
            const SizedBox(width: 10),
            const Text('SI-BARBU'),
          ],
        ),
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
          const SizedBox(width: 4),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: _loading
            ? const SkeletonList(count: 4)
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _loadData)
                : ListView(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                    children: [
                      // Hero Welcome Banner dengan ilustrasi animasi mengambang
                      FadeSlideIn(
                        delayMs: 0,
                        child: Container(
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            gradient: AppColors.heroGradient,
                            borderRadius: BorderRadius.circular(20),
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primaryNavy.withValues(alpha: 0.18),
                                blurRadius: 18,
                                offset: const Offset(0, 8),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Halo, ${user?.fullName ?? 'Pengguna'}',
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 17.5,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: -0.2,
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.16),
                                        borderRadius: BorderRadius.circular(999),
                                        border: Border.all(
                                          color: Colors.white.withValues(alpha: 0.18),
                                        ),
                                      ),
                                      child: Text(
                                        AppConstants.roleLabel(user?.role ?? 'petugas'),
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                    if ((user?.unitKerja ?? '').isNotEmpty) ...[
                                      const SizedBox(height: 8),
                                      Text(
                                        user!.unitKerja,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          color: Colors.white.withValues(alpha: 0.78),
                                          fontSize: 12,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              const SizedBox(width: 12),
                              FloatingBob(
                                amplitude: 4.5,
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(14),
                                  child: Image.asset(
                                    'assets/images/hero_banner.png',
                                    width: 88,
                                    height: 88,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),

                      // Grid metrik
                      const FadeSlideIn(
                        delayMs: 70,
                        child: Text(
                          'Ringkasan Data',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      FadeSlideIn(
                        delayMs: 110,
                        child: GridView.count(
                          crossAxisCount: 2,
                          crossAxisSpacing: 12,
                          mainAxisSpacing: 12,
                          childAspectRatio: 1.18,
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
                      ),
                      const SizedBox(height: 20),

                      // Menu Cepat (Custom PNG Icon Tiles)
                      const FadeSlideIn(
                        delayMs: 160,
                        child: Text(
                          'Aksi Operasional',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      GridView.count(
                        crossAxisCount: 3,
                        crossAxisSpacing: 10,
                        mainAxisSpacing: 10,
                        childAspectRatio: 0.98,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        children: [
                          if (canCreate)
                            FadeSlideIn(
                              delayMs: 180,
                              child: _QuickActionTile(
                                iconAsset: 'assets/images/ic_add_evidence.png',
                                fallbackIcon: Icons.add_box_rounded,
                                label: 'Catat Baru',
                                color: AppColors.primaryNavy,
                                onTap: () => context.push('/evidence/new'),
                              ),
                            ),
                          FadeSlideIn(
                            delayMs: 220,
                            child: _QuickActionTile(
                              iconAsset: 'assets/images/ic_qr_scan.png',
                              fallbackIcon: Icons.qr_code_scanner_rounded,
                              label: 'Pindai QR',
                              color: AppColors.secondaryBlue,
                              onTap: () => context.push('/qr-scan'),
                            ),
                          ),
                          FadeSlideIn(
                            delayMs: 260,
                            child: _QuickActionTile(
                              iconAsset: 'assets/images/ic_cases.png',
                              fallbackIcon: Icons.gavel_rounded,
                              label: 'Perkara',
                              color: const Color(0xFF0F766E),
                              onTap: () => context.push('/cases'),
                            ),
                          ),
                          FadeSlideIn(
                            delayMs: 300,
                            child: _QuickActionTile(
                              iconAsset: 'assets/images/ic_locations.png',
                              fallbackIcon: Icons.warehouse_rounded,
                              label: 'Lokasi',
                              color: const Color(0xFF4338CA),
                              onTap: () => context.push('/locations'),
                            ),
                          ),
                          FadeSlideIn(
                            delayMs: 340,
                            child: _QuickActionTile(
                              iconAsset: 'assets/images/ic_reports.png',
                              fallbackIcon: Icons.assessment_rounded,
                              label: 'Laporan',
                              color: AppColors.warning,
                              onTap: () => context.push('/reports'),
                            ),
                          ),
                          FadeSlideIn(
                            delayMs: 380,
                            child: _QuickActionTile(
                              iconAsset: 'assets/images/ic_transfers.png',
                              fallbackIcon: Icons.swap_horiz_rounded,
                              label: 'Mutasi',
                              color: AppColors.success,
                              onTap: () => context.go('/transfers'),
                            ),
                          ),
                        ],
                      ),

                      const SizedBox(height: 22),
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
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              children: (_summary?.byCategory ?? []).map((entry) {
                                final cat = (entry['category'] ?? '-').toString();
                                final count = (entry['count'] as num?)?.toInt() ?? 0;
                                final total = (_summary?.totalEvidence ?? 1).clamp(1, 999999);
                                return Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 7),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Text(
                                            cat,
                                            style: const TextStyle(
                                              fontSize: 13.5,
                                              fontWeight: FontWeight.w500,
                                            ),
                                          ),
                                          Text(
                                            '$count barang',
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.primaryNavy,
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 7),
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(999),
                                        child: LinearProgressIndicator(
                                          value: count / total,
                                          minHeight: 8,
                                          backgroundColor: AppColors.softBlue,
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

class _QuickActionTile extends StatelessWidget {
  final String iconAsset;
  final IconData fallbackIcon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.iconAsset,
    required this.fallbackIcon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return PressableScale(
      onTap: onTap,
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: Ink(
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE5EAF2)),
              boxShadow: [
                BoxShadow(
                  color: AppColors.primaryNavy.withValues(alpha: 0.04),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Image.asset(
                    iconAsset,
                    width: 48,
                    height: 48,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: color.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(fallbackIcon, color: color, size: 22),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
