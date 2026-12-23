import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/utils/date_formatter.dart';
import '../../shared/models/models.dart';
import '../../shared/widgets/common_widgets.dart';

class EvidenceFormScreen extends ConsumerStatefulWidget {
  final String? evidenceId;
  final EvidenceItem? existing;
  const EvidenceFormScreen({super.key, this.evidenceId, this.existing});

  @override
  ConsumerState<EvidenceFormScreen> createState() => _EvidenceFormScreenState();
}

class _EvidenceFormScreenState extends ConsumerState<EvidenceFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  final _caseRefCtrl = TextEditingController();

  String _category = AppConstants.evidenceCategories.first;
  String _condition = AppConstants.evidenceConditions.first;
  DateTime _receivedDate = DateTime.now();
  String? _selectedLocationId;
  String? _selectedCaseId;
  bool _submitImmediately = true;

  EvidenceItem? _loadedExisting;
  List<StorageLocation> _locations = [];
  List<CaseRecord> _cases = [];
  bool _loadingRefs = true;
  String? _loadError;
  bool _saving = false;

  EvidenceItem? get _effectiveExisting => _loadedExisting ?? widget.existing;
  bool get _isEdit => widget.existing != null || widget.evidenceId != null;

  List<String> get _availableCategories {
    if (AppConstants.evidenceCategories.contains(_category)) {
      return AppConstants.evidenceCategories;
    }
    return [_category, ...AppConstants.evidenceCategories];
  }

  void _populateFromExisting(EvidenceItem ex) {
    _nameCtrl.text = ex.name;
    _descCtrl.text = ex.description;
    _notesCtrl.text = ex.notes ?? '';
    _caseRefCtrl.text = ex.caseReferenceNumber ?? '';
    _category = ex.category.trim().isNotEmpty
        ? ex.category.trim()
        : AppConstants.evidenceCategories.first;
    _condition = AppConstants.evidenceConditions.contains(ex.initialCondition)
        ? ex.initialCondition
        : AppConstants.evidenceConditions.first;
    _receivedDate = DateTime.tryParse(ex.receivedDate) ?? DateTime.now();
    _selectedLocationId = ex.storageLocationId;
    _selectedCaseId = ex.caseId;
    _submitImmediately = false;
  }

  @override
  void initState() {
    super.initState();
    final ex = widget.existing;
    if (ex != null) {
      _populateFromExisting(ex);
    }
    _loadReferences();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _notesCtrl.dispose();
    _caseRefCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadReferences() async {
    setState(() {
      _loadingRefs = true;
      _loadError = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final futures = <Future<dynamic>>[api.listLocations(), api.listCases()];
      final needsExistingFetch = widget.existing == null && widget.evidenceId != null;
      if (needsExistingFetch) {
        futures.add(api.getEvidenceDetail(widget.evidenceId!));
      }

      final results = await Future.wait(futures);
      if (!mounted) return;
      setState(() {
        _locations = results[0] as List<StorageLocation>;
        _cases = results[1] as List<CaseRecord>;
        if (needsExistingFetch) {
          final fetched = results[2] as EvidenceItem;
          _loadedExisting = fetched;
          _populateFromExisting(fetched);
        }
        _loadingRefs = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loadError = e.message;
        _loadingRefs = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadError = 'Gagal memuat data referensi formulir.';
        _loadingRefs = false;
      });
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _receivedDate,
      firstDate: DateTime(2015),
      lastDate: DateTime.now().add(const Duration(days: 1)),
    );
    if (!mounted) return;
    if (picked != null) {
      setState(() => _receivedDate = picked);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = <String, dynamic>{
      'name': _nameCtrl.text.trim(),
      'category': _category,
      'description': _descCtrl.text.trim(),
      'case_id': _selectedCaseId,
      'case_reference_number':
          _caseRefCtrl.text.trim().isEmpty ? null : _caseRefCtrl.text.trim(),
      'received_date': DateFormatter.toIsoDate(_receivedDate),
      'initial_condition': _condition,
      'storage_location_id': _selectedLocationId,
      'notes': _notesCtrl.text.trim().isEmpty ? null : _notesCtrl.text.trim(),
      if (!_isEdit) 'submit_immediately': _submitImmediately,
    };

    try {
      final api = ref.read(apiClientProvider);
      if (_isEdit) {
        final targetId = _effectiveExisting?.id ?? widget.evidenceId!;
        await api.updateEvidence(targetId, payload);
      } else {
        await api.createEvidence(payload);
      }
      if (!mounted) return;
      showAppToast(
        context,
        _isEdit
            ? 'Data barang bukti berhasil diperbarui.'
            : 'Barang bukti berhasil didaftarkan.',
      );
      context.pop(true);
    } on ApiException catch (e) {
      if (mounted) showAppToast(context, e.message, isError: true);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Gagal menyimpan data barang bukti.', isError: true);
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_isEdit ? 'Edit Barang Bukti' : 'Catat Barang Bukti'),
      ),
      body: _loadingRefs
          ? const SkeletonList(count: 3)
          : _loadError != null
              ? ErrorRetryView(message: _loadError!, onRetry: _loadReferences)
              : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text(
                              'Identitas Barang Bukti',
                              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 14),
                            TextFormField(
                              controller: _nameCtrl,
                              decoration: const InputDecoration(
                                labelText: 'Nama Barang Bukti *',
                                hintText: 'Contoh: Laptop 14 inci warna abu-abu',
                              ),
                              validator: (v) => (v == null || v.trim().length < 3)
                                  ? 'Nama barang minimal 3 karakter.'
                                  : null,
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String>(
                              initialValue: _category,
                              decoration: const InputDecoration(labelText: 'Kategori *'),
                              items: _availableCategories
                                  .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                                  .toList(),
                              onChanged: (v) {
                                if (v != null) setState(() => _category = v);
                              },
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _descCtrl,
                              maxLines: 3,
                              decoration: const InputDecoration(
                                labelText: 'Deskripsi Fisik / Ciri Khusus *',
                                hintText: 'Jelaskan ciri fisik, jumlah unit, kelengkapan',
                              ),
                              validator: (v) => (v == null || v.trim().length < 5)
                                  ? 'Deskripsi minimal 5 karakter.'
                                  : null,
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text(
                              'Penerimaan, Perkara & Lokasi',
                              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 14),
                            InkWell(
                              onTap: _pickDate,
                              child: InputDecorator(
                                decoration: const InputDecoration(
                                  labelText: 'Tanggal Penerimaan (dd/MM/yyyy) *',
                                  suffixIcon: Icon(Icons.calendar_today_outlined),
                                ),
                                child: Text(
                                  DateFormatter.formatDate(
                                    DateFormatter.toIsoDate(_receivedDate),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String>(
                              initialValue: _condition,
                              decoration: const InputDecoration(labelText: 'Kondisi Awal *'),
                              items: AppConstants.evidenceConditions
                                  .map(
                                    (c) => DropdownMenuItem(
                                      value: c,
                                      child: Text(AppConstants.conditionLabel(c)),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (v) {
                                if (v != null) setState(() => _condition = v);
                              },
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String?>(
                              initialValue: _cases.any((c) => c.id == _selectedCaseId)
                                  ? _selectedCaseId
                                  : null,
                              decoration: const InputDecoration(
                                labelText: 'Referensi Perkara (Opsional)',
                              ),
                              items: [
                                const DropdownMenuItem(
                                  value: null,
                                  child: Text('Tidak dikaitkan / isi manual'),
                                ),
                                ..._cases.map(
                                  (c) => DropdownMenuItem(
                                    value: c.id,
                                    child: Text(
                                      '${c.caseReferenceNumber} — ${c.title}',
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ),
                              ],
                              onChanged: (v) {
                                setState(() {
                                  _selectedCaseId = v;
                                  if (v != null) {
                                    final matched = _cases.firstWhere((c) => c.id == v);
                                    _caseRefCtrl.text = matched.caseReferenceNumber;
                                  }
                                });
                              },
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _caseRefCtrl,
                              decoration: const InputDecoration(
                                labelText: 'Nomor Referensi Perkara (Diizinkan)',
                                hintText: 'Contoh: REF-DEMO-2026-001',
                              ),
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String?>(
                              initialValue: _locations.any((l) => l.id == _selectedLocationId)
                                  ? _selectedLocationId
                                  : null,
                              decoration: const InputDecoration(
                                labelText: 'Lokasi Penyimpanan Aktual',
                              ),
                              items: [
                                const DropdownMenuItem(
                                  value: null,
                                  child: Text('Belum ditempatkan'),
                                ),
                                ..._locations.map(
                                  (l) => DropdownMenuItem(
                                    value: l.id,
                                    child: Text(
                                      '${l.code} — ${l.name}',
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ),
                              ],
                              onChanged: (v) => setState(() => _selectedLocationId = v),
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _notesCtrl,
                              maxLines: 2,
                              decoration: const InputDecoration(
                                labelText: 'Catatan Tambahan',
                              ),
                            ),
                            if (!_isEdit) ...[
                              const SizedBox(height: 8),
                              SwitchListTile(
                                contentPadding: EdgeInsets.zero,
                                value: _submitImmediately,
                                onChanged: (v) => setState(() => _submitImmediately = v),
                                title: const Text(
                                  'Langsung ajukan verifikasi',
                                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                                ),
                                subtitle: const Text(
                                  'Jika nonaktif, data disimpan sebagai Draf.',
                                  style: TextStyle(fontSize: 12),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _saving ? null : _save,
                      child: _saving
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(_isEdit ? 'Simpan Perubahan' : 'Simpan Barang Bukti'),
                    ),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
    );
  }
}
