import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/date_formatter.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';
import '../auth/auth_provider.dart';

class EvidenceListScreen extends ConsumerStatefulWidget {
  const EvidenceListScreen({super.key});

  @override
  ConsumerState<EvidenceListScreen> createState() => _EvidenceListScreenState();
}

class _EvidenceListScreenState extends ConsumerState<EvidenceListScreen> {
  final _searchCtrl = TextEditingController();
  List<EvidenceItem> _items = [];
  PaginationMeta _meta = const PaginationMeta(
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  );
  String? _selectedCategory;
  String? _selectedStatus;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load(page: 1);
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load({int page = 1}) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(apiClientProvider)
          .listEvidence(
            search: _searchCtrl.text,
            category: _selectedCategory,
            status: _selectedStatus,
            page: page,
            limit: 15,
          );
      if (!mounted) return;
      setState(() {
        _items = res.items;
        _meta = res.meta;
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
        _error = 'Gagal memuat data barang bukti.';
        _loading = false;
      });
    }
  }

  void _openFilterSheet() {
    String? tempCat = _selectedCategory;
    String? tempStatus = _selectedStatus;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Filter Barang Bukti',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 16),
              DropdownButtonFormField<String?>(
                initialValue: tempCat,
                decoration: const InputDecoration(labelText: 'Kategori'),
                items: [
                  const DropdownMenuItem(
                    value: null,
                    child: Text('Semua Kategori'),
                  ),
                  ...AppConstants.evidenceCategories.map(
                    (c) => DropdownMenuItem(value: c, child: Text(c)),
                  ),
                ],
                onChanged: (v) => setSheetState(() => tempCat = v),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String?>(
                initialValue: tempStatus,
                decoration: const InputDecoration(
                  labelText: 'Status Pengelolaan',
                ),
                items: [
                  const DropdownMenuItem(
                    value: null,
                    child: Text('Semua Status'),
                  ),
                  ...AppConstants.managementStatuses.map(
                    (s) => DropdownMenuItem(
                      value: s,
                      child: Text(AppConstants.statusLabel(s)),
                    ),
                  ),
                ],
                onChanged: (v) => setSheetState(() => tempStatus = v),
              ),
              const SizedBox(height: 20),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () {
                        setState(() {
                          _selectedCategory = null;
                          _selectedStatus = null;
                        });
                        Navigator.of(ctx).pop();
                        _load(page: 1);
                      },
                      child: const Text('Reset'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed: () {
                        setState(() {
                          _selectedCategory = tempCat;
                          _selectedStatus = tempStatus;
                        });
                        Navigator.of(ctx).pop();
                        _load(page: 1);
                      },
                      child: const Text('Terapkan'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final canAdd = user?.role == 'petugas' || user?.role == 'admin';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Barang Bukti'),
        actions: [
          IconButton(
            tooltip: 'Filter',
            icon: const Icon(Icons.filter_list_rounded),
            style: IconButton.styleFrom(
              foregroundColor: AppColors.primaryNavy,
              backgroundColor: AppColors.background,
            ),
            onPressed: _openFilterSheet,
          ),
          const SizedBox(width: 8),
          IconButton(
            tooltip: 'Pindai QR',
            icon: const Icon(Icons.qr_code_scanner_rounded),
            style: IconButton.styleFrom(
              foregroundColor: AppColors.primaryNavy,
              backgroundColor: AppColors.background,
            ),
            onPressed: () => context.push('/qr-scan'),
          ),
          const SizedBox(width: 14),
        ],
      ),
      floatingActionButton: canAdd
          ? FloatingActionButton.extended(
              backgroundColor: AppColors.primaryNavy,
              foregroundColor: Colors.white,
              onPressed: () async {
                final created = await context.push<bool>('/evidence/new');
                if (created == true && mounted) _load(page: 1);
              },
              icon: const Icon(Icons.add),
              label: const Text('Tambah'),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
            child: TextField(
              controller: _searchCtrl,
              textInputAction: TextInputAction.search,
              onChanged: (_) => setState(() {}),
              onSubmitted: (_) => _load(page: 1),
              decoration: InputDecoration(
                hintText: 'Cari barang, kode, atau perkara',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _searchCtrl.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear),
                        onPressed: () {
                          _searchCtrl.clear();
                          setState(() {});
                          _load(page: 1);
                        },
                      )
                    : null,
              ),
            ),
          ),
          if (_selectedCategory != null || _selectedStatus != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: Row(
                children: [
                  if (_selectedCategory != null)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: InputChip(
                        label: Text(_selectedCategory!),
                        onDeleted: () {
                          setState(() => _selectedCategory = null);
                          _load(page: 1);
                        },
                      ),
                    ),
                  if (_selectedStatus != null)
                    InputChip(
                      label: Text(AppConstants.statusLabel(_selectedStatus!)),
                      onDeleted: () {
                        setState(() => _selectedStatus = null);
                        _load(page: 1);
                      },
                    ),
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 12),
            child: Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Daftar barang bukti',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.35,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Data tercatat dan status pengelolaannya',
                        style: TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 11,
                    vertical: 7,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.softBlue,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '${_meta.total} item',
                    style: const TextStyle(
                      color: AppColors.primaryNavy,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => _load(page: _meta.page),
              child: _loading
                  ? const SkeletonList()
                  : _error != null
                  ? ErrorRetryView(
                      message: _error!,
                      onRetry: () => _load(page: _meta.page),
                    )
                  : _items.isEmpty
                  ? EmptyStateView(
                      icon: Icons.inventory_2_outlined,
                      title: 'Belum Ada Barang Bukti',
                      subtitle:
                          'Data barang bukti tidak ditemukan atau belum tercatat untuk filter ini.',
                      actionLabel: canAdd ? 'Catat Barang Bukti' : null,
                      onAction: canAdd
                          ? () async {
                              final created = await context.push<bool>(
                                '/evidence/new',
                              );
                              if (created == true && mounted) _load(page: 1);
                            }
                          : null,
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 84),
                      itemCount: _items.length + (_meta.totalPages > 1 ? 1 : 0),
                      separatorBuilder: (_, __) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        if (index == _items.length) {
                          return Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              OutlinedButton(
                                onPressed: _meta.page > 1
                                    ? () => _load(page: _meta.page - 1)
                                    : null,
                                child: const Text('Sebelumnya'),
                              ),
                              Text(
                                'Halaman ${_meta.page} / ${_meta.totalPages}',
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                              OutlinedButton(
                                onPressed: _meta.page < _meta.totalPages
                                    ? () => _load(page: _meta.page + 1)
                                    : null,
                                child: const Text('Berikutnya'),
                              ),
                            ],
                          );
                        }
                        final item = _items[index];
                        return InkWell(
                          borderRadius: BorderRadius.circular(20),
                          onTap: () async {
                            await context.push('/evidence/${item.id}');
                            if (mounted) _load(page: _meta.page);
                          },
                          child: Card(
                            clipBehavior: Clip.antiAlias,
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          item.registrationCode,
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.secondaryBlue,
                                            letterSpacing: 0.15,
                                          ),
                                        ),
                                      ),
                                      StatusBadge(
                                        status: item.managementStatus,
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    item.name,
                                    style: const TextStyle(
                                      fontSize: 16,
                                      height: 1.25,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 9),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 7,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 9,
                                          vertical: 5,
                                        ),
                                        decoration: BoxDecoration(
                                          color: AppColors.background,
                                          borderRadius: BorderRadius.circular(
                                            8,
                                          ),
                                        ),
                                        child: Text(
                                          item.category,
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 9,
                                          vertical: 5,
                                        ),
                                        decoration: BoxDecoration(
                                          color: AppColors.background,
                                          borderRadius: BorderRadius.circular(
                                            8,
                                          ),
                                        ),
                                        child: Text(
                                          'Diterima ${DateFormatter.formatDate(item.receivedDate)}',
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w500,
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (item.locationName != null) ...[
                                    const SizedBox(height: 4),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.location_on_outlined,
                                          size: 14,
                                          color: AppColors.textSecondary,
                                        ),
                                        const SizedBox(width: 4),
                                        Expanded(
                                          child: Text(
                                            item.locationName!,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 12.5,
                                              color: AppColors.textSecondary,
                                            ),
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
          ),
        ],
      ),
    );
  }
}
