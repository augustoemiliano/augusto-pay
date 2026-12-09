// Formatting by hand instead of Intl: same output on Hermes, web and Jest.

export function money(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = String(abs % 100).padStart(2, '0');
  return `${sign}R$ ${reais},${centavos}`;
}

/** Base installment value, rounded down. The API adds the leftover cents to the first installment. */
export function installmentValue(cents: number, installments: number): number {
  return Math.floor(cents / installments);
}

export function maskCnpj(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export function isCnpj(input: string): boolean {
  const d = input.replace(/\D/g, '').split('').map(Number);
  if (d.length !== 14 || d.every((x) => x === d[0])) return false;
  const check = (len: number) => {
    const sum = d.slice(0, len).reduce((acc, n, i) => acc + n * (2 + ((len - 1 - i) % 8)), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === d[12] && check(13) === d[13];
}

/** "Padaria Bom Dia" -> "PB". */
export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'AP'
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-09T15:04:05.000000Z" -> "09/12/2026 às 12:04" in Brasilia time (fixed UTC-3). */
export function dateTime(iso: string): string {
  const t = new Date(new Date(iso).getTime() - 3 * 3600_000);
  return `${pad(t.getUTCDate())}/${pad(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} às ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
}

export function time(iso: string): string {
  return dateTime(iso).split(' às ')[1];
}

/** Today in Brasilia as YYYY-MM-DD, the format the API filters by. */
export function today(offsetDays = 0): string {
  const t = new Date(Date.now() - 3 * 3600_000 + offsetDays * 86_400_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-12-09" -> "qua, 9 dez"; today and tomorrow get their names. */
export function dayLabel(ymd: string): string {
  if (ymd === today()) return 'Hoje';
  if (ymd === today(1)) return 'Amanhã';
  const [y, m, d] = ymd.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]}, ${d} ${MONTHS[m - 1]}`;
}

export function weekdayShort(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
