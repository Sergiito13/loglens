import type { HttpStatusFamily } from '../../../../core/logs/analysis/httpAccessOverview';

export const httpNumber = new Intl.NumberFormat('es-ES');
export const httpPercent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 2 });
const sizeNumber = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
export const httpDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' });

export const httpSeries: ReadonlyArray<{ id: HttpStatusFamily; label: string; color: string }> = [
  { id: '1xx', label: 'Información', color: '#34bdcf' },
  { id: '2xx', label: 'Correctas', color: '#ae72ff' },
  { id: '3xx', label: 'Redirecciones', color: '#8198f5' },
  { id: '4xx', label: 'Errores de cliente', color: '#ff9258' },
  { id: '5xx', label: 'Errores de servidor', color: '#ff3186' },
];

export function httpShare(count: number, total: number) {
  return total > 0 ? count / total : 0;
}

export function formatServedBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1_000 && unit < units.length - 1) { size /= 1_000; unit++; }
  return sizeNumber.format(size) + ' ' + units[unit];
}

export function httpInterval(stepMs: number) {
  if (stepMs % 3_600_000 === 0) return httpNumber.format(stepMs / 3_600_000) + ' h';
  if (stepMs % 60_000 === 0) return httpNumber.format(stepMs / 60_000) + ' min';
  if (stepMs >= 3_600_000) {
    const hours = Math.floor(stepMs / 3_600_000);
    const minutes = Math.floor((stepMs % 3_600_000) / 60_000);
    return hours + ' h' + (minutes ? ' ' + minutes + ' min' : '');
  }
  if (stepMs >= 60_000) return Math.floor(stepMs / 60_000) + ' min ' + ((stepMs % 60_000) / 1_000) + ' s';
  return httpNumber.format(stepMs / 1_000) + ' s';
}
