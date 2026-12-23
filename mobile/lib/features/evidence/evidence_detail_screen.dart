import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/date_formatter.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../auth/auth_provider.dart';

class EvidenceDetailScreen extends ConsumerStatefulWidget {
  final String evidenceId;
  const EvidenceDetailScreen({super.key, required this.evidenceId});

  @override
  ConsumerState<EvidenceDetailScreen> createState() => _EvidenceDetailScreenState();
}

class _EvidenceDetailScreenState extends ConsumerState<EvidenceDetailScreen> {
  EvidenceItem? _item;
  List<VerificationRecord> _verifications = [];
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
      final api = ref.read(apiClientProvider);
      final item = await api.getEvidenceDetail(widget.evidenceId);
      final history = await api.getEvidenceHistory(widget.evidenceId);
      if (!mounted) return;
      setState(() {
        _item = item;
        _verifications = history.verifications;
        _transfers = history.transfers;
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
        _error = 'Gagal memuat detail barang bukti.';
        _loading = false;
      });
    }
  }

  Future<void> _submitForVerification() async {
    final confirmed = await showConfirmDialog(
      context,
      title: 'Ajukan Verifikasi',
      message:
          'Data barang bukti akan dikirim ke antrean verifikasi Admin dan tidak dapat diubah selama proses pemeriksaan.',
      confirmText: 'Ajukan Sekarang',
    );
    if (!confirmed || !mounted) return;

    setState(() => _submitting = true);
    try {
      await ref.read(apiClientProvider).submitEvidence(widget.evidenceId);
      if (!mounted) return;
      showAppToast(context, 'Barang bukti berhasil diajukan untuk verifikasi.');
      await _load();
    } on ApiException catch (e) {
      if (mounted) showAppToast(context, e.message, isError: true);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Gagal mengajukan verifikasi barang bukti.', isError: true);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _pickAndUploadPhoto(ImageSource source) async {
    XFile? picked;
    try {
      final picker = ImagePicker();
      picked = await picker.pickImage(
        source: source,
        maxWidth: 1600,
        imageQuality: 82,
      );
    } catch (_) {
      if (mounted) {
        showAppToast(
          context,
          'Tidak dapat mengakses kamera atau galeri. Periksa izin aplikasi.',
          isError: true,
        );
      }
      return;
    }
    if (picked == null || !mounted) return;

    setState(() => _submitting = true);
    try {
      final bytes = await picked.readAsBytes();
      final lower = picked.name.toLowerCase();
      final mime = lower.endsWith('.png')
          ? 'image/png'
          : lower.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg';

      await ref.read(apiClientProvider).uploadEvidencePhoto(
            evidenceId: widget.evidenceId,
            bytes: bytes,
            fileName: picked.name,
            mimeType: mime,
          );
      if (!mounted) return;
      showAppToast(context, 'Foto dokumentasi berhasil diunggah.');
      await _load();
    } on ApiException catch (e) {
      if (mounted) showAppToast(context, e.message, isError: true);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Gagal mengunggah foto dokumentasi.', isError: true);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _openCorrectionDialog() async {
    final reasonCtrl = TextEditingController();
    final notesCtrl = TextEditingController(text: _item?.notes ?? '');
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Ajukan Koreksi Data Terverifikasi'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Barang bukti terverifikasi tidak dapat diubah langsung. Ajukan koreksi agar ditinjau Admin.',
                  style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: reasonCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: 'Alasan Koreksi (wajib)',
                    hintText: 'Jelaskan alasan koreksi secara jelas',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Catatan Usulan Baru'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Batal'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Kirim Pengajuan'),
            ),
          ],
        ),
      );
      if (ok != true || !mounted) return;
      final reason = reasonCtrl.text.trim();
      final proposedNotes = notesCtrl.text.trim();
      if (reason.length < 5) {
        showAppToast(context, 'Alasan koreksi minimal 5 karakter.', isError: true);
        return;
      }

      setState(() => _submitting = true);
      try {
        await ref.read(apiClientProvider).requestCorrection(
              widget.evidenceId,
              reason,
              {'notes': proposedNotes.isEmpty ? null : proposedNotes},
            );
        if (!mounted) return;
        showAppToast(context, 'Pengajuan koreksi berhasil dikirim.');
        await _load();
      } on ApiException catch (e) {
        if (mounted) showAppToast(context, e.message, isError: true);
      } catch (_) {
        if (mounted) {
          showAppToast(context, 'Gagal mengirim pengajuan koreksi.', isError: true);
        }
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
    } finally {
      reasonCtrl.dispose();
      notesCtrl.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final canMutate = user?.role == 'petugas' || user?.role == 'admin';
    final canEditOrSubmit = user?.role == 'admin' ||
        (user?.role == 'petugas' && _item != null && _item!.recordedBy == user?.id);

    return Scaffold(
      appBar: AppBar(
        title: Text(_item?.registrationCode ?? 'Detail Barang Bukti'),
        actions: [
          if (_item != null && _item!.isEditable && canEditOrSubmit)
            IconButton(
              tooltip: 'Edit Data',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                final updated = await context.push<bool>(
                  '/evidence/${_item!.id}/edit',
                  extra: _item,
                );
                if (updated == true && mounted) _load();
              },
            ),
        ],
      ),
      body: _loading
          ? const SkeletonList(count: 3)
          : _error != null
              ? ErrorRetryView(message: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // Informasi Utama
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      _item!.name,
                                      style: const TextStyle(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  StatusBadge(status: _item!.managementStatus),
                                ],
                              ),
                              const SizedBox(height: 12),
                              _InfoRow('Kode Internal', _item!.registrationCode),
                              _InfoRow('Kategori', _item!.category),
                              _InfoRow(
                                'Ref. Perkara',
                                _item!.caseReferenceNumber ?? '-',
                              ),
                              _InfoRow(
                                'Tanggal Terima',
                                DateFormatter.formatDate(_item!.receivedDate),
                              ),
                              _InfoRow(
                                'Kondisi Awal / Kini',
                                '${AppConstants.conditionLabel(_item!.initialCondition)} / ${AppConstants.conditionLabel(_item!.currentCondition)}',
                              ),
                              _InfoRow(
                                'Lokasi Penyimpanan',
                                _item!.locationName ?? 'Belum ditempatkan',
                              ),
                              _InfoRow(
                                'Petugas Pencatat',
                                _item!.recorderName ?? _item!.recordedBy,
                              ),
                              if (_item!.verifierName != null)
                                _InfoRow(
                                  'Diverifikasi Oleh',
                                  '${_item!.verifierName} (${DateFormatter.formatDateTime(_item!.verifiedAt)})',
                                ),
                              const Divider(height: 20),
                              const Text(
                                'Deskripsi',
                                style: TextStyle(
                                  fontWeight: FontWeight.w600,
                                  fontSize: 13,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(_item!.description, style: const TextStyle(fontSize: 14)),
                              if (_item!.notes != null && _item!.notes!.isNotEmpty) ...[
                                const SizedBox(height: 10),
                                const Text(
                                  'Catatan',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w600,
                                    fontSize: 13,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(_item!.notes!, style: const TextStyle(fontSize: 13.5)),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // Tombol Aksi
                      if (canMutate) ...[
                        Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: [
                            if (_item!.isEditable && canEditOrSubmit)
                              FilledButton.icon(
                                onPressed: _submitting ? null : _submitForVerification,
                                icon: const Icon(Icons.send_rounded, size: 18),
                                label: const Text('Ajukan Verifikasi'),
                              ),
                            if (_item!.managementStatus == 'TERVERIFIKASI') ...[
                              FilledButton.icon(
                                onPressed: () => context.go('/transfers'),
                                icon: const Icon(Icons.swap_horiz_rounded, size: 18),
                                label: const Text('Ajukan Perpindahan'),
                              ),
                              OutlinedButton.icon(
                                onPressed: _submitting ? null : _openCorrectionDialog,
                                icon: const Icon(Icons.rule_folder_outlined, size: 18),
                                label: const Text('Ajukan Koreksi'),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 16),
                      ],

                      // QR Code Identifikasi (Hanya memuat token acak tanpa data sensitif)
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Row(
                            children: [
                              QrImageView(
                                data: _item!.qrToken,
                                version: QrVersions.auto,
                                size: 96,
                                backgroundColor: Colors.white,
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Label QR Identifikasi',
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    const Text(
                                      'QR hanya berisi token identifikasi acak. Validasi dilakukan melalui server sesuai hak akses.',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      'Token: ${_item!.qrToken.substring(0, _item!.qrToken.length > 12 ? 12 : _item!.qrToken.length)}...',
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        fontFamily: 'monospace',
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Dokumentasi Foto Privat
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    'Dokumentasi Foto (${_item!.photos.length})',
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  if (canMutate)
                                    PopupMenuButton<ImageSource>(
                                      onSelected: _pickAndUploadPhoto,
                                      itemBuilder: (_) => const [
                                        PopupMenuItem(
                                          value: ImageSource.camera,
                                          child: Text('Ambil dari Kamera'),
                                        ),
                                        PopupMenuItem(
                                          value: ImageSource.gallery,
                                          child: Text('Pilih dari Galeri'),
                                        ),
                                      ],
                                      child: const Chip(
                                        avatar: Icon(Icons.add_a_photo_outlined, size: 16),
                                        label: Text('Unggah Foto'),
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              if (_item!.photos.isEmpty)
                                const Text(
                                  'Belum ada foto dokumentasi untuk barang bukti ini.',
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: AppColors.textSecondary,
                                  ),
                                )
                              else
                                SizedBox(
                                  height: 120,
                                  child: ListView.separated(
                                    scrollDirection: Axis.horizontal,
                                    itemCount: _item!.photos.length,
                                    separatorBuilder: (_, __) => const SizedBox(width: 10),
                                    itemBuilder: (_, idx) {
                                      final photo = _item!.photos[idx];
                                      return ClipRRect(
                                        borderRadius: BorderRadius.circular(10),
                                        child: Container(
                                          width: 120,
                                          color: AppColors.background,
                                          child: photo.signedUrl != null
                                              ? Image.network(
                                                  photo.signedUrl!,
                                                  fit: BoxFit.cover,
                                                  errorBuilder: (_, __, ___) => const Center(
                                                    child: Icon(Icons.broken_image_outlined),
                                                  ),
                                                )
                                              : const Center(
                                                  child: Icon(Icons.image_outlined),
                                                ),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Riwayat Verifikasi & Perpindahan
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Riwayat Proses & Verifikasi',
                                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                              ),
                              const SizedBox(height: 10),
                              if (_verifications.isEmpty && _transfers.isEmpty)
                                const Text(
                                  'Belum ada riwayat verifikasi atau perpindahan.',
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: AppColors.textSecondary,
                                  ),
                                )
                              else ...[
                                ..._verifications.map(
                                  (v) => ListTile(
                                    dense: true,
                                    contentPadding: EdgeInsets.zero,
                                    leading: const Icon(
                                      Icons.verified_outlined,
                                      color: AppColors.secondaryBlue,
                                    ),
                                    title: Text(
                                      '${v.action} (${AppConstants.statusLabel(v.previousStatus)} -> ${AppConstants.statusLabel(v.newStatus)})',
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    subtitle: Text(
                                      '${v.reason ?? '-'}\n${DateFormatter.formatDateTime(v.createdAt)}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                ),
                                ..._transfers.map(
                                  (t) => ListTile(
                                    dense: true,
                                    contentPadding: EdgeInsets.zero,
                                    leading: const Icon(
                                      Icons.swap_horiz_rounded,
                                      color: AppColors.success,
                                    ),
                                    title: Text(
                                      'Perpindahan (${AppConstants.statusLabel(t.status)})',
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    subtitle: Text(
                                      '${t.fromLocationName ?? '-'} -> ${t.toLocationName ?? '-'}\n${DateFormatter.formatDateTime(t.requestedAt)}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  const _InfoRow(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 130,
            child: Text(
              label,
              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w500,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
