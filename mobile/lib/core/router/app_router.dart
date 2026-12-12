import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/auth/auth_provider.dart';
import '../../features/auth/login_screen.dart';
import '../../features/cases/cases_screen.dart';
import '../../features/dashboard/dashboard_screen.dart';
import '../../features/evidence/evidence_detail_screen.dart';
import '../../features/evidence/evidence_form_screen.dart';
import '../../features/evidence/evidence_list_screen.dart';
import '../../features/evidence/qr_scanner_screen.dart';
import '../../features/locations/locations_screen.dart';
import '../../features/notifications/notifications_screen.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/reports/reports_screen.dart';
import '../../features/transfers/transfers_screen.dart';
import '../../shared/models/models.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authProvider);

  return GoRouter(
    initialLocation: '/dashboard',
    redirect: (context, state) {
      if (authState.isInitializing) return null;
      final loggedIn = authState.isAuthenticated;
      final isLogin = state.matchedLocation == '/login';

      if (!loggedIn && !isLogin) return '/login';
      if (loggedIn && isLogin) return '/dashboard';
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => const LoginScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return Scaffold(
            body: navigationShell,
            bottomNavigationBar: NavigationBar(
              selectedIndex: navigationShell.currentIndex,
              onDestinationSelected: (idx) => navigationShell.goBranch(
                idx,
                initialLocation: idx == navigationShell.currentIndex,
              ),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.dashboard_outlined),
                  selectedIcon: Icon(Icons.dashboard_rounded),
                  label: 'Beranda',
                ),
                NavigationDestination(
                  icon: Icon(Icons.inventory_2_outlined),
                  selectedIcon: Icon(Icons.inventory_2_rounded),
                  label: 'Barang',
                ),
                NavigationDestination(
                  icon: Icon(Icons.swap_horiz_rounded),
                  selectedIcon: Icon(Icons.swap_horiz_rounded),
                  label: 'Mutasi',
                ),
                NavigationDestination(
                  icon: Icon(Icons.person_outline_rounded),
                  selectedIcon: Icon(Icons.person_rounded),
                  label: 'Profil',
                ),
              ],
            ),
          );
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/dashboard',
                builder: (_, __) => const DashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/evidence',
                builder: (_, __) => const EvidenceListScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/transfers',
                builder: (_, __) => const TransfersScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (_, __) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/evidence/new',
        builder: (_, __) => const EvidenceFormScreen(),
      ),
      GoRoute(
        path: '/evidence/:id',
        builder: (_, state) => EvidenceDetailScreen(
          evidenceId: state.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/evidence/:id/edit',
        builder: (_, state) => EvidenceFormScreen(
          existing: state.extra as EvidenceItem?,
        ),
      ),
      GoRoute(
        path: '/qr-scan',
        builder: (_, __) => const QrScannerScreen(),
      ),
      GoRoute(
        path: '/cases',
        builder: (_, __) => const CasesScreen(),
      ),
      GoRoute(
        path: '/locations',
        builder: (_, __) => const LocationsScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (_, __) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/reports',
        builder: (_, __) => const ReportsScreen(),
      ),
    ],
  );
});
