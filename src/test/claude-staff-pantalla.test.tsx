import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/staff";

// Pantalla de Staff: resumen, pestañas por nivel, negocios (búsqueda, suspender/reactivar con motivo y TOTP)
// y personas (búsqueda exacta, ficha con saldos y rectificación ARCO solo de los campos que cambiaron).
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

describe("Staff: resumen y pestañas", () => {
  it("tarjetas del resumen, aviso de pocos lugares y el número de alertas en su pestaña", async () => {
    pinta();
    expect(await screen.findByText("5 lugares libres · 1 negocios sin número", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Quedan pocos lugares: da de alta otro portafolio")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Alertas pendientes"));
    expect(screen.getByText("pestaña alertas")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/lugares libres/));
    expect(screen.getByText("pestaña whatsapp")).toBeInTheDocument();
  });

  it("soporte no ve la pestaña de Auditoría; admin sí", async () => {
    m.admin = false;
    const { unmount } = pinta();
    await screen.findByText("No hay negocios que coincidan.", {}, { timeout: 5000 });
    expect(screen.queryByRole("button", { name: "Auditoría" })).toBeNull();
    expect(screen.queryByText("Nuevo negocio")).toBeNull();
    unmount();
    m.admin = true;
    pinta();
    pestana("Auditoría");
    expect(screen.getByText("pestaña auditoría")).toBeInTheDocument();
  });

  it("si el resumen falla avisa sin romper la pantalla", async () => {
    m.resumen.mockRejectedValue(new Error("red"));
    pinta();
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Algo salió mal. Intenta de nuevo."), { timeout: 5000 });
    expect(screen.getByText("Staff Mi Saldo Vip")).toBeInTheDocument();
  });
});

describe("Staff: negocios", () => {
  it.each([
    ["  ", undefined],
    ["a", undefined],
    ["Ca", "Ca"],
    ["331", undefined],
    ["+52 33-12", "523312"],
  ])("buscar %j consulta con %j", async (texto, busqueda) => {
    pinta();
    await waitFor(() => expect(m.negocios).toHaveBeenCalledTimes(1), { timeout: 5000 });
    fireEvent.change(screen.getByLabelText("Buscar negocio"), { target: { value: texto } });
    await waitFor(() => expect(m.negocios).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.negocios).toHaveBeenLastCalledWith({ busqueda });
  });

  it("fila con dueño, teléfono y vencimiento; tocarla abre el detalle", async () => {
    m.negocios.mockResolvedValue({ total: 1, negocios: [negocio("n1", "Café Luna")], siguiente: null });
    pinta();
    expect(await screen.findByText(/^Yola Ruiz · 33 1234 5678 · vence 31 dic/, {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Café Luna"));
    expect(screen.getByText("detalle n1")).toBeInTheDocument();
  });

  it("suspender pide motivo de 5+, va con TOTP, dice cuántas sesiones cerró y recarga", async () => {
    m.negocios.mockResolvedValue({ total: 1, negocios: [negocio("n1", "Café Luna")], siguiente: null });
    m.suspender.mockResolvedValue({ suspendido: true, sesiones_revocadas: 1 });
    pinta();
    fireEvent.click(await screen.findByText("Suspender", {}, { timeout: 5000 }));
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(d).getByText("¿Suspender Café Luna?")).toBeInTheDocument();
    const si = within(d).getByText("Sí, suspender");
    fireEvent.change(within(d).getByRole("textbox"), { target: { value: " abc " } });
    expect(si).toBeDisabled();
    fireEvent.change(within(d).getByRole("textbox"), { target: { value: " Falta de pago, WA-1 " } });
    fireEvent.click(si);
    await waitFor(() => expect(m.suspender).toHaveBeenCalledWith("n1", "Falta de pago, WA-1"), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Negocio suspendido", { description: "1 sesión cerrada." });
    await waitFor(() => expect(m.negocios).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("un suspendido ofrece reactivar; si falla, el diálogo sigue abierto con el motivo", async () => {
    m.negocios.mockResolvedValue({ total: 1, negocios: [negocio("n1", "Café Luna", "suspendida")], siguiente: null });
    m.reactivar.mockRejectedValue(new Error("red"));
    pinta();
    fireEvent.click(await screen.findByText("Reactivar", {}, { timeout: 5000 }));
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    fireEvent.change(within(d).getByRole("textbox"), { target: { value: "Ya pagó, SPEI 123" } });
    fireEvent.click(within(d).getByText("Sí, reactivar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalled(), { timeout: 5000 });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect((within(d).getByRole("textbox") as HTMLTextAreaElement).value).toBe("Ya pagó, SPEI 123");
  });
});

describe("Staff: personas", () => {
  const irAPersonas = async () => { pinta(); await waitFor(() => expect(m.negocios).toHaveBeenCalled(), { timeout: 5000 }); pestana("Personas"); };
  const buscar = (texto: string) => {
    fireEvent.change(screen.getByPlaceholderText(/Teléfono exacto/), { target: { value: texto } });
    fireEvent.click(screen.getByText("Buscar"));
  };

  it.each([
    ["33 1234 5678", "+523312345678"],
    ["+1 555 123 4567", "+1 555 123 4567"],
    ["  ana@x.mx ", "ana@x.mx"],
  ])("buscar %j manda %j", async (texto, esperado) => {
    m.buscar.mockResolvedValue([]);
    await irAPersonas();
    buscar(texto);
    await waitFor(() => expect(m.buscar).toHaveBeenCalledWith(esperado), { timeout: 5000 });
    expect(await screen.findByText("Nadie con ese teléfono o correo.", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("resultado con roles; la ficha muestra saldo, sellos, pago pendiente y reclamaciones", async () => {
    m.buscar.mockResolvedValue([persona("p1", "Ana", { roles: { dueno: [{ negocio_id: "n9", nombre_comercial: "Pan Sol" }], empleado: [], cliente: 1, staff: false } })]);
    m.ficha.mockResolvedValue(ficha("p1", "Ana"));
    await irAPersonas();
    buscar("3312345678");
    expect(await screen.findByText("33 1234 5678 · sin correo · cliente en 1 negocio · dueño de Pan Sol", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Ana Ruiz"));
    expect(await screen.findByText("$125.50", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Pago pendiente")).toBeInTheDocument();
    expect(screen.getByText("Premio listo")).toBeInTheDocument();
    expect(screen.getByText("1 reclamación pendiente")).toBeInTheDocument();
    expect(screen.getByText(/No acepta promociones/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Ajustar"));
    expect(screen.getByText("ajuste n1")).toBeInTheDocument();
  });

  it("rectificar manda solo lo que cambió (vacío = null), con motivo y TOTP", async () => {
    m.buscar.mockResolvedValue([persona("p1", "Ana")]);
    m.ficha.mockResolvedValue(ficha("p1", "Ana"));
    m.rectificar.mockResolvedValue({ cambios: [{ campo: "apellido_paterno" }, { campo: "nacimiento_dia" }], persona: persona("p1", "Ana") });
    await irAPersonas();
    buscar("3312345678");
    fireEvent.click(await screen.findByText("Ana Ruiz", {}, { timeout: 5000 }));
    await screen.findByText("Rectificar datos (ARCO)", {}, { timeout: 5000 });
    fireEvent.click(screen.getByText("Editar"));
    fireEvent.change(screen.getByLabelText("Apellido paterno"), { target: { value: "  " } });
    fireEvent.change(screen.getByLabelText("Día de nacimiento"), { target: { value: "7" } });
    const guardar = screen.getByText("Guardar rectificación").closest("button")!;
    expect(guardar).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Motivo (canal y folio)"), { target: { value: " ARCO WA-77 " } });
    fireEvent.click(guardar);
    await waitFor(() => expect(m.rectificar).toHaveBeenCalledWith("p1", { apellido_paterno: null, nacimiento_dia: 7, nacimiento_mes: 3 }, "ARCO WA-77"), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Datos rectificados", { description: "2 campos corregidos. La persona recibe un aviso." });
    await waitFor(() => expect(m.ficha).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("persona eliminada: sin ajustar ni rectificar; soporte tampoco", async () => {
    m.buscar.mockResolvedValue([persona("p1", "Ana")]);
    m.ficha.mockResolvedValue(ficha("p1", "Ana", { eliminada: true }));
    await irAPersonas();
    buscar("3312345678");
    fireEvent.click(await screen.findByText("Ana Ruiz", {}, { timeout: 5000 }));
    expect(await screen.findByText("Persona eliminada", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText("Ajustar")).toBeNull();
    expect(screen.queryByText("Rectificar datos (ARCO)")).toBeNull();
  });
});
