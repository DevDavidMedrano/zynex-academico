/**
 * Fechas en la zona horaria de la institución (no la del navegador). Los campos `datetime-local` trabajan con
 * cadenas «YYYY-MM-DDTHH:mm» que se interpretan en esa zona y se envían como ISO con desplazamiento.
 */

const pad = (n: number) => String(n).padStart(2, "0");

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallTime(ms: number, timeZone: string): WallTime {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(new Date(ms))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year ?? 1970,
    month: out.month ?? 1,
    day: out.day ?? 1,
    hour: out.hour ?? 0,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  };
}

/** Desplazamiento de la zona respecto a UTC en un instante, en minutos (México centro: −360). */
function offsetMinutes(ms: number, timeZone: string): number {
  const w = wallTime(ms, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** «2026-12-22T23:59» en la zona → ISO con desplazamiento («2026-12-22T23:59:00-06:00»). `null` si no es válida. */
export function localInputToIso(value: string, timeZone: string): string | null {
  const m = LOCAL_RE.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Dos pasadas para acertar en los cambios de horario.
  let offset = offsetMinutes(guess - offsetMinutes(guess, timeZone) * 60_000, timeZone);
  offset = offsetMinutes(guess - offset * 60_000, timeZone);
  const sign = offset < 0 ? "-" : "+";
  const abs = Math.abs(offset);
  return `${value}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Instante ISO → «YYYY-MM-DDTHH:mm» en la zona (para rellenar un `datetime-local`). */
export function isoToLocalInput(iso: string, timeZone: string): string {
  const w = wallTime(new Date(iso).getTime(), timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`;
}

/** Hoy + `days` días a las 23:59 en la zona (fecha límite por defecto). */
export function endOfDayInDays(days: number, timeZone: string, now = Date.now()): string {
  const w = wallTime(now, timeZone);
  const date = new Date(Date.UTC(w.year, w.month - 1, w.day + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T23:59`;
}

/** Ahora en la zona, redondeado al minuto (valor inicial de «Disponible desde»). */
export function nowLocalInput(timeZone: string, now = Date.now()): string {
  return isoToLocalInput(new Date(now).toISOString(), timeZone);
}

const displayCache = new Map<string, Intl.DateTimeFormat>();
/** «lun 22 dic 2026, 23:59» en la zona de la institución. */
export function formatDateTime(iso: string, timeZone: string, withTime = true): string {
  const key = `${timeZone}|${withTime}`;
  let f = displayCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("es-MX", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
    });
    displayCache.set(key, f);
  }
  return f.format(new Date(iso));
}

const relative = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" });
/** «en 3 días», «hace 2 horas» (texto de apoyo; el estado real lo calcula el servidor). */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < hour) return relative.format(Math.round(diff / minute), "minute");
  if (abs < day) return relative.format(Math.round(diff / hour), "hour");
  return relative.format(Math.round(diff / day), "day");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Hoy en la zona de la institución como «YYYY-MM-DD». */
export function todayInZone(timeZone: string, now = Date.now()): string {
  return endOfDayInDays(0, timeZone, now).slice(0, 10);
}

/** «AAAA-MM-DD» (fecha sin hora) → «lun 22 dic 2026». Se ancla a mediodía UTC para no cambiar de día. */
export function formatDateOnly(date: string): string {
  return formatDateTime(`${date}T12:00:00Z`, "UTC", false);
}
