const JAKARTA_TZ = 'Asia/Jakarta';

/**
 * Format ISO timestamp atau tanggal menjadi dd/MM/yyyy pada zona waktu Asia/Jakarta.
 */
export function formatDateId(value: string | Date | null | undefined): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  return `${day}/${month}/${year}`;
}

/**
 * Format ISO timestamp menjadi dd/MM/yyyy HH:mm WIB pada zona waktu Asia/Jakarta.
 */
export function formatDateTimeId(value: string | Date | null | undefined): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);

  const dateStr = formatDateId(date);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${dateStr} ${timeStr} WIB`;
}
