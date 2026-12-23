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
        titleSpacing: 18,
        title: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                color: AppColors.softBlue,
                borderRadius: BorderRadius.circular(13),
                border: Border.all(color: AppColors.border),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Image.asset(
                  'assets/images/app_logo.png',
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) =>
                      const Icon(Icons.shield_outlined, size: 22),
                ),
              ),
            ),
            const SizedBox(width: 11),
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text('SI-BARBU'),
                SizedBox(height: 1),
                Text(
                  'PENGELOLAAN BARANG BUKTI',
                  style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.72,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Pindai QR Code',
            icon: const Icon(Icons.qr_code_scanner_rounded),
            style: IconButton.styleFrom(
              foregroundColor: AppColors.primaryNavy,
              backgroundColor: AppColors.background,
              minimumSize: const Size(42, 42),
              maximumSize: const Size(42, 42),
            ),
            onPressed: () => context.push('/qr-scan'),
          ),
          const SizedBox(width: 8),
          IconButton(
            tooltip: 'Notifikasi',
            icon: const Icon(Icons.notifications_none_rounded),
            style: IconButton.styleFrom(
              foregroundColor: AppColors.primaryNavy,
              backgroundColor: AppColors.background,
              minimumSize: const Size(42, 42),
              maximumSize: const Size(42, 42),
            ),
            onPressed: () => context.push('/notifications'),
          ),
          const SizedBox(width: 14),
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
                      clipBehavior: Clip.antiAlias,
                      decoration: BoxDecoration(
                        gradient: AppColors.heroGradient,
                        borderRadius: BorderRadius.circular(24),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.primaryNavy.withValues(
                              alpha: 0.16,
                            ),
                            blurRadius: 26,
                            offset: const Offset(0, 12),
                          ),
                        ],
                      ),
                      child: Stack(
                        children: [
                          Positioned(
                            right: -42,
                            top: -55,
                            child: Container(
                              width: 170,
                              height: 170,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.08),
                                  width: 24,
                                ),
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(20),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Container(
                                            width: 7,
                                            height: 7,
                                            decoration: const BoxDecoration(
                                              color: Color(0xFF6EE7C1),
                                              shape: BoxShape.circle,
                                            ),
                                          ),
                                          const SizedBox(width: 7),
                                          Text(
                                            'DASHBOARD OPERASIONAL',
                                            style: TextStyle(
                                              color: Colors.white.withValues(
                                                alpha: 0.78,
                                              ),
                                              fontSize: 10,
                                              fontWeight: FontWeight.w700,
                                              letterSpacing: 1.05,
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 17),
                                      const Text(
                                        'Selamat datang,',
                                        style: TextStyle(
                                          color: Colors.white,
                                          fontSize: 14,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        user?.fullName ?? 'Pengguna',
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 22,
                                          height: 1.12,
                                          fontWeight: FontWeight.w800,
                                          letterSpacing: -0.7,
                                        ),
                                      ),
                                      const SizedBox(height: 12),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 11,
                                          vertical: 6,
                                        ),
                                        decoration: BoxDecoration(
                                          color: Colors.white.withValues(
                                            alpha: 0.13,
                                          ),
                                          borderRadius: BorderRadius.circular(
                                            999,
                                          ),
                                          border: Border.all(
                                            color: Colors.white.withValues(
                                              alpha: 0.18,
                                            ),
                                          ),
                                        ),
                                        child: Text(
                                          AppConstants.roleLabel(
                                            user?.role ?? 'petugas',
                                          ),
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                      if ((user?.unitKerja ?? '')
                                          .isNotEmpty) ...[
                                        const SizedBox(height: 10),
                                        Row(
                                          children: [
                                            Icon(
                                              Icons.location_on_outlined,
                                              size: 14,
                                              color: Colors.white.withValues(
                                                alpha: 0.8,
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            Expanded(
                                              child: Text(
                                                user!.unitKerja,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(
                                                  color: Colors.white
                                                      .withValues(alpha: 0.8),
                                                  fontSize: 12,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                FloatingBob(
                                  amplitude: 3,
                                  child: Container(
                                    width: 76,
                                    height: 76,
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(
                                        alpha: 0.12,
                                      ),
                                      borderRadius: BorderRadius.circular(22),
                                      border: Border.all(
                                        color: Colors.white.withValues(
                                          alpha: 0.18,
                                        ),
                                      ),
                                    ),
                                    padding: const EdgeInsets.all(8),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(15),
                                      child: Image.asset(
                                        'assets/images/app_logo.png',
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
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
                      'Ringkasan barang bukti',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.45,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  const SizedBox(height: 3),
                  const Text(
                    'Pantau status penyimpanan dan verifikasi.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 13),
                  FadeSlideIn(
                    delayMs: 110,
                    child: GridView.count(
                      crossAxisCount: 2,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                      childAspectRatio: 0.92,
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
                      'Akses cepat',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.45,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  const SizedBox(height: 3),
                  const Text(
                    'Fitur utama untuk pekerjaan harian.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 13),
                  GridView.count(
                    crossAxisCount: 3,
                    crossAxisSpacing: 10,
                    mainAxisSpacing: 10,
                    childAspectRatio: 0.72,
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
                            final count =
                                (entry['count'] as num?)?.toInt() ?? 0;
                            final total = (_summary?.totalEvidence ?? 1).clamp(
                              1,
                              999999,
                            );
                            return Padding(
                              padding: const EdgeInsets.symmetric(vertical: 7),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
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
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Ink(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.border),
            boxShadow: [
              BoxShadow(
                color: AppColors.primaryNavy.withValues(alpha: 0.035),
                blurRadius: 16,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 13),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 50,
                  height: 50,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.09),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Image.asset(
                    iconAsset,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) =>
                        Icon(fallbackIcon, color: color, size: 24),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  label,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 11.5,
                    height: 1.2,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
