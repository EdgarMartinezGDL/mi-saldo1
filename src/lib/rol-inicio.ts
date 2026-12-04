import type { Role } from "@/lib/misaldo-data";

// Claude (R-3, 2026-12-04): fuera de app-shell para que la raíz (404, error y
// continuar sesión) no cargue el menú completo en /login.
/** Fixed home per role; independent of the menu order (Caja sits in the middle). */
const HOME: Record<Role, string> = {
  cliente: "/",
  empleado: "/caja",
  dueno: "/panel",
  staff: "/staff",
};

export function roleHome(role: Role) {
  return HOME[role] ?? "/";
}
