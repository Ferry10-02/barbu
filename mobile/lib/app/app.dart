import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/config/app_config.dart';
import '../core/router/app_router.dart';
import '../core/theme/app_theme.dart';

class SibarbuMobileApp extends ConsumerWidget {
  final bool useSystemFont;
  const SibarbuMobileApp({super.key, this.useSystemFont = false});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(appRouterProvider);
    return MaterialApp.router(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.buildTheme(useSystemFont: useSystemFont),
      routerConfig: router,
    );
  }
}
