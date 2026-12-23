import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../core/errors/api_exception.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/common_widgets.dart';

class QrScannerScreen extends ConsumerStatefulWidget {
  const QrScannerScreen({super.key});

  @override
  ConsumerState<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends ConsumerState<QrScannerScreen> {
  final MobileScannerController _scannerCtrl = MobileScannerController();
  final _manualTokenCtrl = TextEditingController();
  bool _processing = false;

  @override
  void dispose() {
    _scannerCtrl.dispose();
    _manualTokenCtrl.dispose();
    super.dispose();
  }

  Future<void> _validateToken(String token) async {
    final cleaned = token.trim();
    if (_processing || cleaned.isEmpty) return;

    setState(() => _processing = true);
    try {
      final item = await ref.read(apiClientProvider).lookupByQrToken(cleaned);
      if (!mounted) return;
      context.pushReplacement('/evidence/${item.id}');
    } on ApiException catch (e) {
      if (mounted) {
        showAppToast(context, e.message, isError: true);
      }
      await Future.delayed(const Duration(seconds: 2));
      if (mounted) setState(() => _processing = false);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'QR code tidak valid atau gagal diverifikasi.', isError: true);
      }
      await Future.delayed(const Duration(seconds: 2));
      if (mounted) setState(() => _processing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pindai QR Barang Bukti')),
      body: Column(
        children: [
          Expanded(
            flex: 3,
            child: Stack(
              fit: StackFit.expand,
              children: [
                MobileScanner(
                  controller: _scannerCtrl,
                  onDetect: (capture) {
                    final code = capture.barcodes.firstOrNull?.rawValue;
                    if (code != null) {
                      _validateToken(code);
                    }
                  },
                ),
                Center(
                  child: Container(
                    width: 220,
                    height: 220,
                    decoration: BoxDecoration(
                      border: Border.all(color: Colors.white, width: 2.5),
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                ),
                if (_processing)
                  Container(
                    color: Colors.black54,
                    child: const Center(
                      child: CircularProgressIndicator(color: Colors.white),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            flex: 2,
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Arahkan kamera ke label QR barang bukti',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Token QR divalidasi langsung ke server sesuai kewenangan akun Anda.',
                    style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _manualTokenCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Atau masukkan token QR manual',
                            hintText: 'Token heksadesimal 32 karakter',
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      FilledButton(
                        onPressed: _processing
                            ? null
                            : () => _validateToken(_manualTokenCtrl.text),
                        child: const Text('Cari'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
