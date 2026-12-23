import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/date_formatter.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../../shared/widgets/motion_widgets.dart';
import '../auth/auth_provider.dart';

class TransfersScreen extends ConsumerStatefulWidget {
  const TransfersScreen({super.key});

  @override
  ConsumerState<TransfersScreen> createState() => _TransfersScreenState();
}

class _TransfersScreenState extends ConsumerState<TransfersScreen> {
  List<EvidenceTransfer> _transfers = [];
  bool _loading = true;
  bool _submitting = false;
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
      final list = await ref.read(apiClientProvider).listTransfers();
      if (!mounted) return;
      setState(() {
        _transfers = list;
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
        _error = 'Gagal memuat daftar perpindahan barang bukti.';
        _loading = false;
      });
    }
  }

  Future<void> _openCreateTransferDialog() async {
    if (_submitting) return;
    final api = ref.read(apiClientProvider);
    List<EvidenceItem> verifiedItems = [];
    List<StorageLocation> locations = [];
    List<Map<String, dynamic>> eligibleReceivers = [];

    try {
      final res = await Future.wait([
        api.listEvidence(status: 'TERVERIFIKASI', limit: 50),
        api.listLocations(),
        api.listUserDirectory(),
      ]);
      verifiedItems = (res[0] as ({List<EvidenceItem> items, PaginationMeta meta})).items;
      locations = res[1] as List<StorageLocation>;
      final users = res[2] as List<Map<String, dynamic>>;
      eligibleReceivers = users
          .where((u) => u['role'] == 'petugas' || u['role'] == 'admin')
          .toList();
    } on ApiException catch (e) {
      if (mounted) showAppToast(context, e.message, isError: true);
      return;
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Gagal memuat data referensi perpindahan.', isError: true);
      }
      return;
    }

    if (!mounted) return;
    if (verifiedItems.isEmpty) {
      showAppToast(
        context,
        'Belum ada barang bukti berstatus TERVERIFIKASI yang siap dipindahkan.',
        isError: true,
      );
      return;
    }
    if (locations.isEmpty) {
      showAppToast(
        context,
        'Belum ada lokasi penyimpanan aktif untuk tujuan perpindahan.',
        isError: true,
      );
      return;
    }

    String selectedEvidenceId = verifiedItems.first.id;
    String? selectedLocationId = locations.first.id;
    String? selectedReceiverId =
        eligibleReceivers.isNotEmpty ? eligibleReceivers.first['id'].toString() : null;
    String condition = 'BAIK';
    final notesCtrl = TextEditingController();

    try {
      final created = await showDialog<bool>(
        context: context,
        builder: (ctx) {
          bool dialogSubmitting = false;
          String? dialogError;
          return StatefulBuilder(
            builder: (ctx, setDialogState) => AlertDialog(
              title: const Text('Ajukan Serah Terima / Perpindahan'),
              content: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (dialogError != null) ...[
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: const Color(0xFFFECACA)),
                        ),
                        child: Text(
                          dialogError!,
                          style: const TextStyle(color: AppColors.danger, fontSize: 12.5),
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                    DropdownButtonFormField<String>(
                      initialValue: selectedEvidenceId,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Barang Bukti Terverifikasi *'),
                      items: verifiedItems
                          .map(
                            (e) => DropdownMenuItem(
                              value: e.id,
                              child: Text(
                                '${e.registrationCode} — ${e.name}',
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: dialogSubmitting
                          ? null
                          : (v) {
                              if (v != null) setDialogState(() => selectedEvidenceId = v);
                            },
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String?>(
                      initialValue: selectedLocationId,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Lokasi Tujuan *'),
                      items: locations
                          .map(
                            (l) => DropdownMenuItem(
                              value: l.id,
                              child: Text(
                                '${l.code} — ${l.name}',
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: dialogSubmitting
                          ? null
                          : (v) => setDialogState(() => selectedLocationId = v),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String?>(
                      initialValue: selectedReceiverId,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Pihak Penerima'),
                      items: eligibleReceivers
                          .map(
                            (u) => DropdownMenuItem(
                              value: u['id'].toString(),
                              child: Text(
                                '${u['full_name']} (${u['role']})',
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: dialogSubmitting
                          ? null
                          : (v) => setDialogState(() => selectedReceiverId = v),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      initialValue: condition,
                      decoration: const InputDecoration(labelText: 'Kondisi Saat Serah Terima'),
                      items: AppConstants.evidenceConditions
                          .map(
                            (c) => DropdownMenuItem(
                              value: c,
                              child: Text(AppConstants.conditionLabel(c)),
                            ),
                          )
                          .toList(),
                      onChanged: dialogSubmitting
                          ? null
                          : (v) {
                              if (v != null) setDialogState(() => condition = v);
                            },
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: notesCtrl,
                      enabled: !dialogSubmitting,
                      maxLines: 2,
                      decoration: const InputDecoration(labelText: 'Catatan Perpindahan'),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: dialogSubmitting ? null : () => Navigator.of(ctx).pop(false),
                  child: const Text('Batal'),
                ),
                FilledButton(
                  onPressed: dialogSubmitting
                      ? null
                      : () async {
                          if (selectedLocationId == null) {
                            setDialogState(() => dialogError = 'Pilih lokasi tujuan terlebih dahulu.');
                            return;
                          }
                          setDialogState(() {
                            dialogSubmitting = true;
                            dialogError = null;
                          });
                          try {
                            await api.createTransfer({
                              'evidence_id': selectedEvidenceId,
                              'to_location_id': selectedLocationId,
                              'received_by': selectedReceiverId,
                              'item_condition': condition,
                              'notes': notesCtrl.text.trim().isEmpty ? null : notesCtrl.text.trim(),
                            });
                            if (ctx.mounted) Navigator.of(ctx).pop(true);
                          } on ApiException catch (e) {
                            if (ctx.mounted) {
                              setDialogState(() {
                                dialogSubmitting = false;
                                dialogError = e.message;
                              });
                            }
                          } catch (_) {
                            if (ctx.mounted) {
                              setDialogState(() {
                                dialogSubmitting = false;
                                dialogError = 'Gagal mengajukan perpindahan barang bukti.';
                              });
                            }
                          }
                        },
                  child: dialogSubmitting
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Text('Ajukan'),
                ),
              ],
            ),
          );
        },
      );

      if (created == true && mounted) {
        showAppToast(context, 'Pengajuan perpindahan berhasil dibuat.');
        _load();
      }
    } finally {
      notesCtrl.dispose();
    }
  }

  Future<void> _confirmTransfer(EvidenceTransfer t) async {
    if (_submitting) return;
    final ok = await showConfirmDialog(
      context,
      title: 'Konfirmasi Penerimaan',
      message:
          'Dengan mengonfirmasi, lokasi resmi barang bukti akan berpindah ke ${t.toLocationName ?? 'lokasi tujuan'}.',
      confirmText: 'Konfirmasi Terima',
    );
    if (!ok || !mounted) return;

    setState(() => _submitting = true);
    try {
      await ref.read(apiClientProvider).confirmTransfer(t.id);
      if (!mounted) return;
      showAppToast(context, 'Serah terima berhasil dikonfirmasi.');
      await _load();
    } on ApiException catch (e) {
      if (mounted) showAppToast(context, e.message, isError: true);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Gagal mengonfirmasi serah terima.', isError: true);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _rejectTransfer(EvidenceTransfer t) async {
    if (_submitting) return;
    final reasonCtrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Tolak Perpindahan'),
          content: TextField(
            controller: reasonCtrl,
            maxLines: 2,
            decoration: const InputDecoration(labelText: 'Alasan penolakan (wajib)'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Batal')),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Tolak'),
            ),
          ],
        ),
      );
      if (ok != true || !mounted) return;
      final reason = reasonCtrl.text.trim();
      if (reason.length < 5) {
        showAppToast(context, 'Alasan penolakan minimal 5 karakter.', isError: true);
        return;
      }

      setState(() => _submitting = true);
      try {
        await ref.read(apiClientProvider).rejectTransfer(t.id, reason);
        if (!mounted) return;
        showAppToast(context, 'Pengajuan perpindahan ditolak.');
        await _load();
      } on ApiException catch (e) {
        if (mounted) showAppToast(context, e.message, isError: true);
      } catch (_) {
        if (mounted) {
          showAppToast(context, 'Gagal menolak pengajuan perpindahan.', isError: true);
        }
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
    } finally {
      reasonCtrl.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final canCreate = user?.role == 'petugas' || user?.role == 'admin';

    return Scaffold(
      appBar: AppBar(title: const Text('Serah Terima & Perpindahan')),
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              backgroundColor: AppColors.primaryNavy,
              foregroundColor: Colors.white,
              onPressed: _openCreateTransferDialog,
              icon: const Icon(Icons.swap_horiz_rounded),
              label: const Text('Pindahkan'),
            )
          : null,
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList()
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _load)
                : _transfers.isEmpty
                    ? const EmptyStateView(
                        icon: Icons.swap_horiz_rounded,
                        title: 'Belum Ada Transaksi Perpindahan',
                        subtitle:
                            'Riwayat perpindahan lokasi dan serah terima barang bukti akan muncul di sini.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 84),
                        itemCount: _transfers.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final t = _transfers[idx];
                          final isPending = t.status == 'DIAJUKAN' ||
                              t.status == 'MENUNGGU_KONFIRMASI';
                          final canConfirm = isPending &&
                              (user?.role == 'admin' ||
                                  (user?.role == 'petugas' && t.receivedBy == user?.id));

                          return FadeSlideIn(
                            delayMs: (idx * 45).clamp(0, 320),
                            child: Card(
                              child: Padding(
                                padding: const EdgeInsets.all(14),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Image.asset(
                                          'assets/images/ic_transfers.png',
                                          width: 34,
                                          height: 34,
                                          errorBuilder: (_, __, ___) => const Icon(
                                            Icons.swap_horiz_rounded,
                                            color: AppColors.success,
                                          ),
                                        ),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: Text(
                                            '${t.evidenceCode ?? '-'} — ${t.evidenceName ?? 'Barang Bukti'}',
                                            style: const TextStyle(
                                              fontWeight: FontWeight.w700,
                                              fontSize: 14.5,
                                            ),
                                          ),
                                        ),
                                        StatusBadge(status: t.status),
                                      ],
                                    ),
                                  const SizedBox(height: 8),
                                  Text(
                                    'Asal: ${t.fromLocationName ?? 'Belum ditempatkan'}\nTujuan: ${t.toLocationName ?? '-'}',
                                    style: const TextStyle(fontSize: 13),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    'Penyerah: ${t.handedOverName ?? '-'} • Penerima: ${t.receivedByName ?? '-'}',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  Text(
                                    'Diajukan: ${DateFormatter.formatDateTime(t.requestedAt)}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  if (canConfirm) ...[
                                    const SizedBox(height: 12),
                                    Row(
                                      children: [
                                        Expanded(
                                          child: OutlinedButton(
                                            onPressed: _submitting ? null : () => _rejectTransfer(t),
                                            child: const Text('Tolak'),
                                          ),
                                        ),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: FilledButton(
                                            onPressed: _submitting ? null : () => _confirmTransfer(t),
                                            child: const Text('Konfirmasi'),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ],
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
