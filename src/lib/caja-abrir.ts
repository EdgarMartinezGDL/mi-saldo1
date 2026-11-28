/**
 * U-02 (Claude, 2026-11-24): "Abrir en la Caja" desde la ficha de Clientes.
 * El teléfono viaja por sessionStorage (no por la URL, para que no quede en el
 * historial) y la Caja lo toma una sola vez al abrirse.
 * C-15 (comité, 2026-11-28): vence a los 5 minutos (tiempo para abrir la caja
 * con el PIN POS), para que no lo tome quien abra la caja después en esa pestaña.
 */
const CLAVE = "misaldo-caja-abrir";
export const VIGENCIA_ABRIR_EN_CAJA_MS = 5 * 60_000;

export function pedirAbrirEnCaja(telefono: string) {
  const diez = telefono.replace(/\D/g, "").slice(-10);
  try { sessionStorage.setItem(CLAVE, JSON.stringify({ telefono: diez, hasta: Date.now() + VIGENCIA_ABRIR_EN_CAJA_MS })); } catch { /* sin almacenamiento: la Caja abre en la búsqueda */ }
}

export function tomarAbrirEnCaja(): string | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE);
    sessionStorage.removeItem(CLAVE);
    const { telefono, hasta } = JSON.parse(crudo ?? "null") ?? {};
    return typeof telefono === "string" && /^\d{10}$/.test(telefono) && typeof hasta === "number" && Date.now() <= hasta ? telefono : null;
  } catch { return null; }
}
