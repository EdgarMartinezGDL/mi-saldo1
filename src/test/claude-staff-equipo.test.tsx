import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PestanaEquipo } from "@/components/staff/equipo";
import { ApiError } from "@/lib/api/client";

// Staff → Equipo: quién puede hacer qué (solo admin, nunca sobre sí mismo), que cada acción vaya con TOTP
// y motivo cuando queda en la auditoría, y que "último admin" no se pueda bajar.
const m = vi.hoisted(() => ({
  equipo: vi.fn(), sesion: vi.fn(), alta: vi.fn(), baja: vi.fn(), nivel: vi.fn(), reactivar: vi.fn(), reinvitar: vi.fn(),
  conTotp: vi.fn(), toastOk: vi.fn(), toastError: vi.fn(), admin: true,
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/components/staff/comun", async (o) => ({ ...await o<typeof import("@/components/staff/comun")>(), useNivelStaff: () => ({ esAdmin: m.admin, nivel: m.admin ? "admin" : "soporte" }) }));
vi.mock("@/lib/api/staff", async (o) => ({
  ...await o<typeof import("@/lib/api/staff")>(),
  equipo: m.equipo, miSesion: m.sesion, altaMiembro: m.alta, bajaMiembro: m.baja, nivelMiembro: m.nivel, reactivarMiembro: m.reactivar, reinvitarMiembro: m.reinvitar,
}));

const miembro = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  persona_id: id, nombre, apellido_paterno: null, apellido_materno: null, telefono: "+523312345678", correo: `${id}@x.mx`, nivel: "soporte", activo: true,
  cuenta_activada: true, totp: "activo", invitacion_vence_en: null, creado_en: "2026-11-01T00:00:00Z", baja_en: null, baja_motivo: null, baja_por: null, ...extra,
});
const EQUIPO = {
  admins_activos: 1,
  miembros: [
    miembro("yo", "Laura", { nivel: "admin" }),
    miembro("ana", "Ana", { cuenta_activada: false, totp: "sin_totp", invitacion_vence_en: "2026-12-09T18:00:00Z" }),
    miembro("beto", "Beto", { activo: false, baja_en: "2026-11-20T18:00:00Z", baja_por: { nombre: "Laura" }, baja_motivo: "Ya no trabaja aquí" }),
  ],
};
const pinta = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PestanaEquipo /></QueryClientProvider>);
const fila = (nombre: string) => screen.getByText(new RegExp(`^${nombre}( \\(tú\\))?$`)).closest("li") as HTMLElement;
const dialogo = () => screen.findByRole("alertdialog", {}, { timeout: 5000 });
const motivo = (d: HTMLElement, t: string) => fireEvent.change(within(d).getByLabelText("Motivo"), { target: { value: t } });

beforeEach(() => {
  vi.clearAllMocks();
  m.admin = true;
  m.equipo.mockResolvedValue(EQUIPO);
  m.sesion.mockResolvedValue({ persona_id: "yo", rol: "staff", negocio_id: null });
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("Staff → Equipo: lista", () => {
  it("activos, de baja, estado de la cuenta y el 2FA; 'tú' sin acciones sobre sí mismo", async () => {
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    expect(screen.getByText("2 activos · 1 admin")).toBeInTheDocument();
    expect(within(fila("Laura")).queryByText("Dar de baja")).toBeNull();
    expect(within(fila("Laura")).queryByText("Cambiar nivel")).toBeNull();
    expect(within(fila("Ana")).getByText(/^Invitación pendiente \(vence .*\) · Sin 2FA$/)).toBeInTheDocument();
    expect(within(fila("Ana")).getByText("Reenviar invitación")).toBeInTheDocument();
    expect(screen.getByText("De baja")).toBeInTheDocument();
    expect(within(fila("Beto")).getByText(/^Baja el .* por Laura: Ya no trabaja aquí$/)).toBeInTheDocument();
    expect(within(fila("Beto")).getByText("Reactivar")).toBeInTheDocument();
  });

  it("soporte solo mira: sin 'Nuevo miembro' ni acciones", async () => {
    m.admin = false;
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    expect(screen.queryByText("Nuevo miembro")).toBeNull();
    expect(screen.queryByText("Dar de baja")).toBeNull();
    expect(screen.queryByText("Reactivar")).toBeNull();
  });
});

describe("Staff → Equipo: acciones", () => {
  it("dar de baja: motivo, TOTP y dice cuántas sesiones cerró; recarga", async () => {
    m.baja.mockResolvedValue({ sesiones_revocadas: 2 });
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    fireEvent.click(within(fila("Ana")).getByText("Dar de baja"));
    const d = await dialogo();
    expect(within(d).getByText(/Cierra sus sesiones de Staff y borra su 2FA/)).toBeInTheDocument();
    expect(within(d).getByText("Sí, dar de baja")).toBeDisabled();
    motivo(d, "Terminó su contrato");
    fireEvent.click(within(d).getByText("Sí, dar de baja"));
    await waitFor(() => expect(m.baja).toHaveBeenCalledWith("ana", "Terminó su contrato"), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Baja hecha. Sesiones cerradas: 2");
    await waitFor(() => expect(m.equipo).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("subir a admin avisa que los demás admins reciben alerta", async () => {
    m.nivel.mockResolvedValue({});
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    fireEvent.click(within(fila("Ana")).getByText("Cambiar nivel"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar a Ana a Admin?")).toBeInTheDocument();
    expect(within(d).getByText("Los demás admins recibirán una alerta de seguridad.")).toBeInTheDocument();
    motivo(d, "Nueva encargada");
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.nivel).toHaveBeenCalledWith("ana", "admin", "Nueva encargada"), { timeout: 5000 });
  });

  it("'ultimo_admin' avisa con su texto y cierra el diálogo", async () => {
    m.equipo.mockResolvedValue({ ...EQUIPO, admins_activos: 1, miembros: [miembro("yo", "Laura"), miembro("adm", "Carla", { nivel: "admin" })] });
    m.nivel.mockRejectedValue(new ApiError(409, { codigo: "ultimo_admin" }));
    pinta();
    await screen.findByText("Carla", {}, { timeout: 5000 });
    fireEvent.click(within(fila("Carla")).getByText("Cambiar nivel"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar a Carla a Soporte?")).toBeInTheDocument();
    motivo(d, "Cambio de puesto");
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Siempre debe quedar al menos un admin"), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
  });

  it("reactivar deja elegir el nivel y lo manda", async () => {
    m.reactivar.mockResolvedValue({});
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    fireEvent.click(within(fila("Beto")).getByText("Reactivar"));
    const d = await dialogo();
    expect(within(d).queryByText(/alerta de seguridad/)).toBeNull();
    fireEvent.click(within(d).getByText("Admin"));
    expect(within(d).getByText(/alerta de seguridad/)).toBeInTheDocument();
    motivo(d, "Regresó al equipo");
    fireEvent.click(within(d).getByText("Sí, reactivar"));
    await waitFor(() => expect(m.reactivar).toHaveBeenCalledWith("beto", "admin", "Regresó al equipo"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Miembro reactivado");
  });

  it("reenviar invitación no pide motivo", async () => {
    m.reinvitar.mockResolvedValue({ invitacion_vence_en: "2026-12-10T18:00:00Z" });
    pinta();
    await screen.findByText("Laura (tú)", {}, { timeout: 5000 });
    fireEvent.click(within(fila("Ana")).getByText("Reenviar invitación"));
    const d = await dialogo();
    expect(within(d).queryByLabelText("Motivo")).toBeNull();
    fireEvent.click(within(d).getByText("Sí, reenviar"));
    await waitFor(() => expect(m.reinvitar).toHaveBeenCalledWith("ana"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith(expect.stringMatching(/^Invitación enviada; vence el /));
  });
});

describe("Staff → Equipo: nuevo miembro", () => {
  it("valida, manda solo los apellidos escritos y el nivel, con TOTP", async () => {
    m.alta.mockResolvedValue({ invitacion_vence_en: "2026-12-10T18:00:00Z" });
    pinta();
    fireEvent.click(await screen.findByText("Nuevo miembro", {}, { timeout: 5000 }));
    const d = await dialogo();
    const alta = within(d).getByText("Dar de alta");
    expect(alta).toBeDisabled();
    fireEvent.change(within(d).getByLabelText("Teléfono"), { target: { value: "33 9876 5432" } });
    fireEvent.change(within(d).getByLabelText("Nombre"), { target: { value: " Carla " } });
    fireEvent.change(within(d).getByLabelText("Correo"), { target: { value: "carla@x" } });
    expect(alta).toBeDisabled();
    fireEvent.change(within(d).getByLabelText("Correo"), { target: { value: " carla@x.mx " } });
    fireEvent.change(within(d).getByLabelText("Apellido paterno"), { target: { value: "   " } });
    fireEvent.click(within(d).getByText("Admin"));
    expect(within(d).getByText(/alerta de seguridad/)).toBeInTheDocument();
    fireEvent.click(alta);
    await waitFor(() => expect(m.alta).toHaveBeenCalledWith({ telefono: "+523398765432", nombre: "Carla", correo: "carla@x.mx", nivel: "admin" }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Le enviamos una invitación por correo");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
  });

  it("teléfono de alguien con otro nombre: avisa con su texto", async () => {
    m.alta.mockRejectedValue(new ApiError(409, { codigo: "nombre_no_coincide" }));
    pinta();
    fireEvent.click(await screen.findByText("Nuevo miembro", {}, { timeout: 5000 }));
    const d = await dialogo();
    fireEvent.change(within(d).getByLabelText("Teléfono"), { target: { value: "3398765432" } });
    fireEvent.change(within(d).getByLabelText("Nombre"), { target: { value: "Carla" } });
    fireEvent.change(within(d).getByLabelText("Correo"), { target: { value: "carla@x.mx" } });
    fireEvent.click(within(d).getByText("Dar de alta"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Ese teléfono es de alguien con otro nombre: verifica el número"), { timeout: 5000 });
  });
});
