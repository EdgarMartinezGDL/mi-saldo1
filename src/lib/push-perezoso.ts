// Claude (R-3, 2026-12-04): push se carga solo al usarse (al entrar o salir),
// no al abrir la app. Misma interfaz que @/lib/push-dispositivo.
export const sincronizarPush = () => import("@/lib/push-dispositivo").then((m) => m.sincronizarPush());
export const desactivarPush = () => import("@/lib/push-dispositivo").then((m) => m.desactivarPush());
