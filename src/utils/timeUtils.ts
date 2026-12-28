export const CERT_IN_SLA_WINDOW_SECONDS = 6 * 3600; // 6-hour mandatory reporting directive

const istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const istDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function toDate(input?: string | number | Date): Date {
  if (input instanceof Date) return input;
  if (typeof input === 'number' || typeof input === 'string') {
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

/** Formats any Date/ISO/epoch into strict 24-hour Indian Standard Time (`HH:mm:ss IST`). */
export function formatIST(input?: string | number | Date): string {
  const parts = istTimeFormatter.formatToParts(toDate(input));
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const ss = parts.find((p) => p.type === 'second')?.value ?? '00';
  const normHh = hh === '24' ? '00' : hh.padStart(2, '0');
  return `${normHh}:${mm.padStart(2, '0')}:${ss.padStart(2, '0')} IST`;
}

/** Formats full date + 24-hour IST timestamp for official CERT-In regulatory incident reports. */
export function formatISTFull(input?: string | number | Date): string {
  const parts = istDateTimeFormatter.formatToParts(toDate(input));
  const yyyy = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const mo = parts.find((p) => p.type === 'month')?.value ?? '01';
  const dd = parts.find((p) => p.type === 'day')?.value ?? '01';
  const hhRaw = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const hh = hhRaw === '24' ? '00' : hhRaw.padStart(2, '0');
  const mm = (parts.find((p) => p.type === 'minute')?.value ?? '00').padStart(2, '0');
  const ss = (parts.find((p) => p.type === 'second')?.value ?? '00').padStart(2, '0');
  return `${yyyy}-${mo}-${dd} ${hh}:${mm}:${ss} IST (UTC+05:30)`;
}

/** Formats the live CERT-In 6-Hour mandatory incident reporting SLA countdown (`05:59:xx`). */
export function formatCertInSlaCountdown(startedAtMs: number | null, nowMs = Date.now()): string {
  if (startedAtMs === null) return '06:00:00';
  const elapsedSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const remaining = Math.max(0, CERT_IN_SLA_WINDOW_SECONDS - elapsedSec);
  const hrs = String(Math.floor(remaining / 3600)).padStart(2, '0');
  const mins = String(Math.floor((remaining % 3600) / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}
