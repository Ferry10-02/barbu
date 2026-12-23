class AppConstants {
  static const List<String> evidenceCategories = [
    'Elektronik',
    'Dokumen & Surat',
    'Kendaraan',
    'Uang Tunai & Berharga',
    'Narkotika & Obat Terlarang',
    'Barang Lainnya',
  ];

  static const List<String> evidenceConditions = [
    'BAIK',
    'RUSAK_RINGAN',
    'RUSAK_BERAT',
    'TERSEGEL',
    'BUTUH_PERAWATAN',
  ];

  static const List<String> managementStatuses = [
    'DRAFT',
    'MENUNGGU_VERIFIKASI',
    'PERLU_PERBAIKAN',
    'TERVERIFIKASI',
    'DALAM_PERPINDAHAN',
    'DIKEMBALIKAN',
    'DIMUSNAHKAN',
    'SELESAI',
  ];

  static String conditionLabel(String value) {
    switch (value) {
      case 'BAIK':
        return 'Baik';
      case 'RUSAK_RINGAN':
        return 'Rusak Ringan';
      case 'RUSAK_BERAT':
        return 'Rusak Berat';
      case 'TERSEGEL':
        return 'Tersegel';
      case 'BUTUH_PERAWATAN':
        return 'Butuh Perawatan';
      default:
        return value;
    }
  }

  static String statusLabel(String status) {
    switch (status) {
      case 'DRAFT':
        return 'Draf';
      case 'MENUNGGU_VERIFIKASI':
        return 'Menunggu Verifikasi';
      case 'PERLU_PERBAIKAN':
        return 'Perlu Perbaikan';
      case 'TERVERIFIKASI':
        return 'Terverifikasi';
      case 'DALAM_PERPINDAHAN':
        return 'Dalam Perpindahan';
      case 'DIKEMBALIKAN':
        return 'Dikembalikan';
      case 'DIMUSNAHKAN':
        return 'Dimusnahkan';
      case 'SELESAI':
        return 'Selesai';
      case 'DIAJUKAN':
        return 'Diajukan';
      case 'MENUNGGU_KONFIRMASI':
        return 'Menunggu Konfirmasi';
      case 'DITOLAK':
        return 'Ditolak';
      case 'DIBATALKAN':
        return 'Dibatalkan';
      case 'AKTIF':
        return 'Aktif';
      case 'PROSES_SIDANG':
        return 'Proses Sidang';
      case 'INKRACHT':
        return 'Inkracht';
      case 'ARSIP':
        return 'Arsip';
      case 'MENUNGGU':
        return 'Menunggu';
      case 'DISETUJUI':
        return 'Disetujui';
      default:
        return status;
    }
  }

  static String roleLabel(String role) {
    switch (role) {
      case 'admin':
        return 'Administrator';
      case 'pimpinan':
        return 'Pimpinan';
      case 'petugas':
        return 'Petugas Barang Bukti';
      default:
        return role;
    }
  }
}
