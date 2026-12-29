const TIME_ZONE = 'Asia/Jakarta';

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const dateTimeFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});
const numberFormat = new Intl.NumberFormat('id-ID');
const isoDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

export const formatNumber = (n: number) => numberFormat.format(n);

/** Tanggal tanpa jam (yyyy-mm-dd) dipatok ke tengah hari agar tidak bergeser zona waktu. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '–';
  const date = new Date(value.length === 10 ? `${value}T12:00:00+07:00` : value);
  return Number.isNaN(date.getTime()) ? '–' : dateFormat.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '–';
  return `${dateTimeFormat.format(new Date(value))} WIB`;
}

export const todayIso = (now = new Date()) => isoDateFormat.format(now);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toLocaleString('id-ID', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[i]}`;
}
