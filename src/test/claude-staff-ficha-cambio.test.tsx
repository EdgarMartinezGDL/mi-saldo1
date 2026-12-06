import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/staff";

// Staff → Personas: si Staff está rectificando a una persona y abre la ficha de otra, el formulario ARCO
// no debe conservar los datos de la primera (se mandarían como cambios de la segunda).
const m = vi.hoisted(() => ({
  resumen: vi.fn(), negocios: vi.fn(), suspender: vi.fn(), reactivar: vi.fn(), buscar: vi.fn(), ficha: vi.fn(), rectificar: vi.fn(),
  conTotp: vi.fn(), toastOk: vi.fn(), toastError: vi.fn(), admin: true,
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/requiere-sesion", async (o) => ({ ...await o<typeof import("@/components/requiere-sesion")>(), RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/components/staff/comun", async (o) => ({ ...await o<typeof import("@/components/staff/comun")>(), useNivelStaff: () => ({ esAdmin: m.admin, nivel: m.admin ? "admin" : "soporte" }) }));
vi.mock("@/components/staff/detalle-negocio", async (o) => ({ ...await o<typeof import("@/components/staff/detalle-negocio")>(), DetalleNegocio: ({ negocioId }: { negocioId: string | null }) => (negocioId ? <p>detalle {negocioId}</p> : null) }));
vi.mock("@/components/staff/ajuste-staff", () => ({ AjusteStaff: ({ negocioId }: { negocioId: string | null }) => (negocioId ? <p>ajuste {negocioId}</p> : null) }));
vi.mock("@/components/staff/solicitudes-qr", () => ({ PestanaSolicitudesQr: () => <p>pestaña qr</p> }));
vi.mock("@/components/staff/alertas", () => ({ PestanaAlertas: () => <p>pestaña alertas</p> }));
vi.mock("@/components/staff/auditoria", () => ({ PestanaAuditoria: () => <p>pestaña auditoría</p> }));
vi.mock("@/components/staff/notificaciones", () => ({ PestanaNotificaciones: () => <p>pestaña notificaciones</p> }));
vi.mock("@/components/staff/equipo", () => ({ PestanaEquipo: () => <p>pestaña equipo</p> }));
vi.mock("@/components/staff/ficha-acciones", () => ({ AccionesPersona: () => null, DatosFicha: () => null }));
vi.mock("@/components/staff/nuevo-negocio", () => ({ NuevoNegocio: ({ abierto }: { abierto: boolean }) => (abierto ? <p>alta abierta</p> : null) }));
vi.mock("@/components/staff/portafolios", () => ({ PestanaWhatsapp: () => <p>pestaña whatsapp</p> }));
vi.mock("@/components/staff/precio-membresia", () => ({ TarjetaPrecioMembresia: () => null }));
vi.mock("@/lib/api/staff", async (o) => ({
  ...await o<typeof import("@/lib/api/staff")>(),
  resumenStaff: m.resumen, negociosStaff: m.negocios, suspenderNegocio: m.suspender, reactivarNegocio: m.reactivar,
  buscarPersonas: m.buscar, fichaPersona: m.ficha, rectificarDatos: m.rectificar,
}));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const pinta = () => render(<QueryClientProvider client={new QueryClient()}><Pantalla /></QueryClientProvider>);
const RESUMEN = {
  negocios: { total: 12, por_estado: {}, vencen_7_dias: 3, sin_pago: 2 }, alertas_pendientes: 4,
  whatsapp: { lugares_libres: 5, alerta_capacidad: true, negocios_sin_whatsapp: 1 }, staff: { miembros_activos: 2, admins_activos: 1 },
};
const negocio = (id: string, nombre: string, estado = "activa") => ({
  negocio_id: id, nombre_comercial: nombre, dueno: { nombre: "Yola", apellido_paterno: "Ruiz", telefono: "+523312345678" },
  membresia: { estado, fecha_vencimiento: "2026-12-31", aviso_pago_pendiente: false, bloqueo_desde: null },
});
const persona = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  persona_id: id, nombre, apellido_paterno: "Ruiz", apellido_materno: null, telefono: "+523312345678", correo: null, cuenta_activada: true, tiene_2fa: false,
  roles: { dueno: [], empleado: [], cliente: 2, staff: false }, ...extra,
});
const ficha = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  ...persona(id, nombre), nacimiento_dia: 5, nacimiento_mes: 3, eliminada: false,
  clientes: [{
    negocio_cliente_id: "nc1", negocio: { negocio_id: "n1", nombre_comercial: "Café Luna", membresia: "gracia" },
    monedero: { saldo_centavos: 12_550, fecha_vencimiento: "2027-03-01" },
    tarjetas: [{ tarjeta_digital_id: "t1", tarjeta: "Café", estado: "completa", sellos_actuales: 10, sellos_requeridos: 10, fecha_vencimiento: null }],
    reclamaciones_pendientes: 1, cliente_desde: "2026-10-01", ultima_compra_en: null, acepta_promociones: false,
  }],
  ...extra,
});
const pestana = (t: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${t}`) }));

beforeEach(() => {
  vi.clearAllMocks();
  m.admin = true;
  m.resumen.mockResolvedValue(RESUMEN);
  m.negocios.mockResolvedValue({ total: 0, negocios: [], siguiente: null });
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("Staff: ficha al cambiar de persona", () => {
  it("abrir otra persona con la rectificación abierta no le manda los datos de la anterior", async () => {
    m.buscar.mockResolvedValue([persona("p1", "Ana"), persona("p2", "Beto", { apellido_paterno: "Soto" })]);
    m.ficha.mockImplementation(async (id: string) => (id === "p1" ? ficha("p1", "Ana") : { ...ficha("p2", "Beto"), apellido_paterno: "Soto", nacimiento_dia: 9, nacimiento_mes: 9 }));
    m.rectificar.mockResolvedValue({ cambios: [{ campo: "nacimiento_dia" }], persona: persona("p2", "Beto") });
    pinta();
    await waitFor(() => expect(m.negocios).toHaveBeenCalled(), { timeout: 5000 });
    pestana("Personas");
    fireEvent.change(screen.getByPlaceholderText(/Teléfono exacto/), { target: { value: "3312345678" } });
    fireEvent.click(screen.getByText("Buscar"));
    fireEvent.click(await screen.findByText("Ana Ruiz", {}, { timeout: 5000 }));
    await screen.findByText("Rectificar datos (ARCO)", {}, { timeout: 5000 });
    fireEvent.click(screen.getByText("Editar"));
    expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Ana");
    fireEvent.click(screen.getAllByText("Beto Soto").at(-1)!);
    await screen.findByText("Beto Soto", { selector: "p.text-lg" }, { timeout: 5000 });
    const nombre = screen.queryByLabelText("Nombre") as HTMLInputElement | null;
    if (nombre) expect(nombre.value).toBe("Beto");
    else fireEvent.click(screen.getByText("Editar"));
    fireEvent.change(screen.getByLabelText("Día de nacimiento"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Motivo (canal y folio)"), { target: { value: "ARCO WA-88" } });
    fireEvent.click(screen.getByText("Guardar rectificación"));
    await waitFor(() => expect(m.rectificar).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.rectificar).toHaveBeenCalledWith("p2", { nacimiento_dia: 10, nacimiento_mes: 9 }, "ARCO WA-88");
  });
});
