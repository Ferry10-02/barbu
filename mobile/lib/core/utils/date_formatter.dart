import 'package:intl/intl.dart';

class DateFormatter {
  static final DateFormat _dateId = DateFormat('dd/MM/yyyy');
  static final DateFormat _dateTimeId = DateFormat('dd/MM/yyyy HH:mm');
  static final DateFormat _isoDate = DateFormat('yyyy-MM-dd');

  /// Mengonversi waktu ke zona waktu Asia/Jakarta (UTC+7) secara konsisten.
  static DateTime toWib(DateTime dt) {
    return dt.toUtc().add(const Duration(hours: 7));
  }

  static String formatDate(String? raw) {
    if (raw == null || raw.trim().isEmpty) return '-';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw;
    if (raw.length == 10) {
      return _dateId.format(parsed);
    }
    return _dateId.format(toWib(parsed));
  }

  static String formatDateTime(String? raw) {
    if (raw == null || raw.trim().isEmpty) return '-';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw;
    return '${_dateTimeId.format(toWib(parsed))} WIB';
  }

  static String toIsoDate(DateTime date) => _isoDate.format(date);
}
