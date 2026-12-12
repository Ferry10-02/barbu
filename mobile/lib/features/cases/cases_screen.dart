import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../auth/auth_provider.dart';

class CasesScreen extends ConsumerStatefulWidget {
  const CasesScreen({super.key});

  @override
  ConsumerState<CasesScreen> createState() => _CasesScreenState();
}

class _CasesScreenState extends ConsumerState<CasesScreen> {
  List<CaseRecord> _cases = [];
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
      final list = await ref.read(apiClientProvider).listCases();
      if (!mounted) return;
      setState(() {
        _cases = list;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  Future<void> _openCreateDialog() async {
    final refCtrl = TextEditingController();
    final titleCtrl = TextEditingController();
    final unitCtrl = TextEditingController(text: 'Seksi Tindak Pidana Umum');
    String caseType = 'Pidana Umum';

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Tambah Referensi Perkara'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: refCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Nomor Referensi Perkara *',
                    hintText: 'REF-2026-001',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Judul Ringkas Perkara *'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: caseType,
                  decoration: const InputDecoration(labelText: 'Jenis Perkara'),
                  items: const [
                    DropdownMenuItem(value: 'Pidana Umum', child: Text('Pidana Umum')),
                    DropdownMenuItem(value: 'Pidana Khusus', child: Text('Pidana Khusus')),
                    DropdownMenuItem(value: 'Lainnya', child: Text('Lainnya')),
                  ],
                  onChanged: (v) {
                    if (v != null) setDialogState(() => caseType = v);
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: unitCtrl,
                  decoration: const InputDecoration(labelText: 'Unit Penanganan'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Batal')),
            FilledButton(
              onPressed: () async {
                if (refCtrl.text.trim().length < 3 || titleCtrl.text.trim().length < 5) {
                  showAppToast(ctx, 'Nomor referensi dan judul wajib diisi.', isError: true);
                  return;
                }
                try {
                  await ref.read(apiClientProvider).createCase({
                    'case_reference_number': refCtrl.text.trim(),
                    'title': titleCtrl.text.trim(),
                    'case_type': caseType,
                    'handling_unit': unitCtrl.text.trim(),
                    'status': 'AKTIF',
                  });
                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                } on ApiException catch (e) {
                  if (ctx.mounted) showAppToast(ctx, e.message, isError: true);
                }
              },
              child: const Text('Simpan'),
            ),
          ],
        ),
      ),
    );
    if (saved == true) {
      if (mounted) showAppToast(context, 'Referensi perkara berhasil ditambahkan.');
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final canCreate = user?.role == 'petugas' || user?.role == 'admin';

    return Scaffold(
      appBar: AppBar(title: const Text('Referensi Perkara')),
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              backgroundColor: AppColors.primaryNavy,
              foregroundColor: Colors.white,
              onPressed: _openCreateDialog,
              icon: const Icon(Icons.add),
              label: const Text('Perkara'),
            )
          : null,
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList()
            : _error != null
                ? ErrorRetryView(message: _error!, onRetry: _load)
                : _cases.isEmpty
                    ? const EmptyStateView(
                        icon: Icons.gavel_outlined,
                        title: 'Belum Ada Referensi Perkara',
                        subtitle: 'Tambahkan referensi perkara untuk dikaitkan dengan barang bukti.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _cases.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final c = _cases[idx];
                          return Card(
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          c.caseReferenceNumber,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.secondaryBlue,
                                          ),
                                        ),
                                      ),
                                      StatusBadge(status: c.status),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    c.title,
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${c.caseType} • ${c.handlingUnit}',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
      ),
    );
  }
}
