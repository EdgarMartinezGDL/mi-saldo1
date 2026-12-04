// Claude (R-3, 2026-12-04): fuera de components/negocio/asistente para que la
// definición de las rutas (validateSearch, que se carga al arrancar) no arrastre
// el asistente ni la API del dueño.
export const validarBusquedaAsistente = (search: Record<string, unknown>): { asistente?: 1 } =>
  search["asistente"] === "1" || search["asistente"] === 1 ? { asistente: 1 } : {};
