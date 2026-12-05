// Claude (2026-12-04): "hoy" como YYYY-MM-DD en la zona del dispositivo (o la que se pida).
// toISOString() da la fecha UTC: en México, después de las 6 PM ya es "mañana".
export const hoyLocal = (zona?: string, ahora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
