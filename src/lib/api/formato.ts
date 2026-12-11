/** Display helpers for backend values (centavos, business dates, UTC instants). */
export const pesos = (centavos: number | null | undefined, moneda = "MXN") =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: moneda }).format((centavos ?? 0) / 100);

/**
 * "250.50" typed by the cashier → 25050. Returns 0 for empty/invalid input.
 * Claude (2026-12-06): the comma separates thousands ("1,500" → $1,500.00, "1,500.50" → $1,500.50);
 * with only 1–2 digits after it, it is the decimal point ("250,5" → $250.50). Any other comma → invalid.
 * At most 2 decimals: "1.999" → invalid.
 */
/** Backend limit for any amount (MONTO_MAXIMO_CENTAVOS): $1,000,000,000. */
export const MONTO_MAXIMO_CENTAVOS = 100_000_000_000;

const centavosSinTope = (texto: string) => {
  let t = texto.trim();
  if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  else if (t.includes(",")) {
    if (!/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(t)) return 0;
    t = t.replace(/,/g, "");
  }
  // Committee review (2026-12-07): more than 2 decimals is invalid ("1.999" used to round to $2.00 silently).
  if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(t)) return 0;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/** Committee review (2026-12-09 annex, P4): above the backend limit is invalid too. */
export const aCentavos = (texto: string) => {
  const c = centavosSinTope(texto);
  return c <= MONTO_MAXIMO_CENTAVOS ? c : 0;
};

/**
 * Committee review (2026-12-09, B-18): why a typed amount is invalid, or null when it is empty or valid.
 * Shown next to the field instead of leaving the button disabled without a reason.
 */
export const avisoMonto = (texto: string): string | null => {
  const t = texto.trim();
  if (!t || aCentavos(t) > 0) return null;
  if (centavosSinTope(t) > MONTO_MAXIMO_CENTAVOS) return "Máximo $1,000,000,000";
  // Q1 (ChatGPT Z-01): when the dots look like thousands, show a fixed example; never propose a reading of the typed number.
  if (/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(t))
    return "Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar";
  if (/\.\d{3,}$/.test(t)) return "Máximo 2 decimales, por ejemplo 250.50";
  return "Escribe un monto mayor que $0, por ejemplo 250.50 o 1,500";
};

/** Visual recency only; device time never authorizes business operations. */
export function esClienteNuevo(clienteDesde: string, ahora = new Date()): boolean {
  const diferencia = ahora.getTime() - new Date(clienteDesde).getTime();
  return diferencia >= 0 && diferencia < 604_800_000;
}

/** AAAA-MM-DD (business day) → "29 dic 2026". */
export const fechaCorta = (f: string | null | undefined) => {
  if (!f) return "";
  const [y, m, d] = f.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)),
  );
};

/** P47: business calendar day "AAAA-MM-DD" → "29 de noviembre", without converting time zones. */
export const diaMes = (f: string | null | undefined) => {
  if (!f) return "";
  const [y, m, d] = f.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)),
  );
};

/** ISO instant → "22 oct 2026" in the business time zone. */
export const diaDeInstante = (iso: string | null | undefined, zona = "America/Mexico_City") =>
  iso ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: zona }).format(new Date(iso)) : "";

/** ISO instant → local business time. */
export const instante = (iso: string | null | undefined, zona = "America/Mexico_City") =>
  iso
    ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: zona }).format(new Date(iso))
    : "";

export interface Caducidad {
  fecha_vencimiento: string | null;
  dias_para_vencer: number | null;
  vence_pronto: boolean;
  vencido: boolean;
}

export const textoCaducidad = (c: Partial<Caducidad>) => {
  if (c.vencido) return `Venció el ${fechaCorta(c.fecha_vencimiento)}`;
  if (!c.fecha_vencimiento) return "No vence";
  if (c.dias_para_vencer === 0) return "Vence hoy";
  return `Vence el ${fechaCorta(c.fecha_vencimiento)}`;
};

/** Mexican 10-digit input → "55 1234 5678"; other E.164 shown as-is. */
export const telefonoVisible = (tel: string | null | undefined) => {
  if (!tel) return "Sin teléfono";
  const d = tel.startsWith("+52") ? tel.slice(3) : null;
  if (d && d.length === 10) return `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
  return tel;
};

export const nombreCompleto = (p: { nombre: string; apellido_paterno?: string | null; apellido_materno?: string | null }) =>
  [p.nombre, p.apellido_paterno, p.apellido_materno].filter(Boolean).join(" ");

export const query = (params: Record<string, string | number | boolean | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

export const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/** Server-computed opening status → one short line. Never recompute on the device. */
export function textoEstadoHorario(f: {
  horario_publicado: boolean;
  abierto_ahora: boolean | null;
  cierra_a: string | null;
  abre_proximo: { dia_semana: number; hora: string; en_dias: number } | null;
}): string {
  if (!f.horario_publicado) return "Horario no disponible";
  if (f.abierto_ahora) return `Abierto · cierra a las ${f.cierra_a}`;
  const a = f.abre_proximo;
  if (!a) return "Cerrado";
  if (a.en_dias === 0) return `Cerrado · abre hoy a las ${a.hora}`;
  if (a.en_dias === 1) return `Cerrado · abre mañana a las ${a.hora}`;
  return `Cerrado · abre el ${DIAS_SEMANA[a.dia_semana]?.toLowerCase()} a las ${a.hora}`;
}

/** "Cómo llegar": Google Maps search by text (no coordinates). */
export const enlaceMapa = (nombre: string, direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nombre}, ${direccion}`)}`;
