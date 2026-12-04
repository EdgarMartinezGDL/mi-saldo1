import type { ContextoDisponible } from "@/lib/api/auth";
import type { Rol } from "@/lib/api/client";

// Claude (R-3, 2026-12-04): fuera de components/mis-negocios para que la raíz
// (CambioPorAviso) no cargue el selector de negocios en cada visita.
export const ROL_TEXTO: Record<Rol, string> = { cliente: "Cliente", empleado: "Empleado", dueno: "Dueño", staff: "Staff Mi Saldo Vip" };

export const etiquetaContexto = (c: Pick<ContextoDisponible, "rol" | "nombre_comercial">) =>
  c.rol === "staff" || !c.nombre_comercial ? ROL_TEXTO[c.rol] : `${c.nombre_comercial} · ${ROL_TEXTO[c.rol]}`;
