/**
 * Date utilities operating on local YYYY-MM-DD strings to avoid timezone bugs.
 */

export function toDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return toDateStr(dt);
}

export function diffDays(startStr: string, endStr: string): number {
  const a = parseDate(startStr);
  const b = parseDate(endStr);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getWeekday(dateStr: string): number {
  return parseDate(dateStr).getDay(); // 0=Sun..6=Sat
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function getDateRange(startStr: string, endStr: string): string[] {
  const result: string[] = [];
  if (startStr > endStr) return result;
  let curr = startStr;
  while (curr <= endStr) {
    result.push(curr);
    curr = addDays(curr, 1);
  }
  return result;
}

export function getWeekDates(anchorDateStr: string, weekStartsOn: 0 | 1 = 1): string[] {
  const dt = parseDate(anchorDateStr);
  const day = dt.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  dt.setDate(dt.getDate() - diff);
  const start = toDateStr(dt);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthDates(year: number, monthIndex: number): string[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const m = String(monthIndex + 1).padStart(2, '0');
  return Array.from({ length: daysInMonth }, (_, i) => {
    const d = String(i + 1).padStart(2, '0');
    return `${year}-${m}-${d}`;
  });
}

export function getCalendarGrid(year: number, monthIndex: number, weekStartsOn: 0 | 1 = 1): (string | null)[] {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const leadingEmpty = (firstDay - weekStartsOn + 7) % 7;
  const monthDates = getMonthDates(year, monthIndex);
  const grid: (string | null)[] = [
    ...Array(leadingEmpty).fill(null),
    ...monthDates,
  ];
  while (grid.length % 7 !== 0) {
    grid.push(null);
  }
  return grid;
}

export function getYearDates(year: number): string[] {
  return getDateRange(`${year}-01-01`, `${year}-12-31`);
}

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export const MONTH_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

export const MONTH_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function formatDateLong(dateStr: string): string {
  const dt = parseDate(dateStr);
  return `${WEEKDAY_FULL[dt.getDay()]}, ${dt.getDate()} de ${MONTH_FULL[dt.getMonth()]}`;
}

export function formatDateShort(dateStr: string): string {
  const dt = parseDate(dateStr);
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatRelativeTimestamp(ts: number | null): string {
  if (!ts) return 'Nunca';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Há ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  return `Há ${diffDay} dia${diffDay > 1 ? 's' : ''}`;
}
