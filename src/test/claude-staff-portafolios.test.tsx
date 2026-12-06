import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PestanaWhatsapp } from "@/components/staff/portafolios";
import { ApiError } from "@/lib/api/client";

// Staff → WhatsApp: estados del portafolio (preparando → activo solo confirmando plantillas; retirar solo vacío),
// capacidad 1–500, migrar negocios, alta de portafolio y aviso de prueba.
const m = vi.hoisted(() => ({
  lista: vi.fn(), crear: vi.fn(), estado: vi.fn(), capacidad: vi.fn(), migrar: vi.fn(), aviso: vi.fn(),
  toastOk: vi.fn(), toastError: vi.fn(), admin: true,
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/staff/comun", async (o) => ({ ...await o<typeof import("@/components/staff/comun")>(), useNivelStaff: () => ({ esAdmin: m.admin, nivel: m.admin ? "admin" : "soporte" }) }));
vi.mock("@/lib/api/staff", async (o) => ({
  ...await o<typeof import("@/lib/api/staff")>(),
  portafolios: m.lista, crearPortafolio: m.crear, estadoPortafolio: m.estado, capacidadPortafolio: m.capacidad, migrarPortafolio: m.migrar, avisoPrueba: m.aviso,
}));

const pf = (id: string, estado: string, extra: Record<string, unknown> = {}) => ({
  portafolio_id: id, numero_whatsapp: "+523300000001", estado, capacidad: 50, asignados: 0, libres: 50, plantillas_confirmadas_en: null, nota: null, creado_en: "2026-11-01T00:00:00Z", ...extra,
});
const pinta = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PestanaWhatsapp /></QueryClientProvider>);
const tarjeta = (id: string) => screen.getByText(id, { selector: "p.font-mono" }).closest("li") as HTMLElement;
const dialogo = () => screen.findByRole("alertdialog", {}, { timeout: 5000 });
const motivo = (d: HTMLElement, t: string) => fireEvent.change(within(d).getByLabelText("Motivo"), { target: { value: t } });

beforeEach(() => {
  vi.clearAllMocks();
  m.admin = true;
  m.lista.mockResolvedValue({ lugares_libres: 45, alerta_capacidad: false, negocios_sin_whatsapp: 0, portafolios: [
    pf("PF-NUEVO", "preparando"),
    pf("PF-1", "activo", { asignados: 5, libres: 45, plantillas_confirmadas_en: "2026-11-02T18:00:00Z", nota: "Número principal" }),
    pf("PF-VACIO", "pausado"),
    pf("PF-VIEJO", "retirado"),
  ] });
});
afterEach(cleanup);

describe("Staff → WhatsApp: lista", () => {
  it("ocupación, plantillas, nota y transiciones permitidas por estado", async () => {
    pinta();
    await screen.findByText("45 lugares libres · 0 negocios sin número", {}, { timeout: 5000 });
    expect(within(tarjeta("PF-1")).getByText("5 de 50")).toBeInTheDocument();
    expect(within(tarjeta("PF-1")).getByText(/^Plantillas confirmadas el/)).toBeInTheDocument();
    expect(within(tarjeta("PF-1")).getByText("Número principal")).toBeInTheDocument();
    // Activo con negocios: se pausa o se migra, pero no se retira.
    expect(within(tarjeta("PF-1")).getByText("Pausar")).toBeInTheDocument();
    expect(within(tarjeta("PF-1")).queryByText("Retirar")).toBeNull();
    expect(within(tarjeta("PF-1")).getByText("Migrar sus negocios")).toBeInTheDocument();
    expect(within(tarjeta("PF-NUEVO")).getByText("Activar")).toBeInTheDocument();
    expect(within(tarjeta("PF-NUEVO")).getByText("Plantillas sin confirmar")).toBeInTheDocument();
    expect(within(tarjeta("PF-VACIO")).getByText("Retirar")).toBeInTheDocument();
    expect(within(tarjeta("PF-VIEJO")).queryByRole("button")).toBeNull();
  });

  it("soporte solo mira; si no cargan, lo dice", async () => {
    m.admin = false;
    const { unmount } = pinta();
    await screen.findByText("PF-1", {}, { timeout: 5000 });
    expect(screen.queryByText("Nuevo portafolio")).toBeNull();
    expect(screen.queryByText("Pausar")).toBeNull();
    expect(screen.getByText("Enviarme un aviso de prueba")).toBeInTheDocument();
    unmount();
    m.lista.mockRejectedValue(new Error("red"));
    pinta();
    expect(await screen.findByText("No se pudieron cargar los portafolios.", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe("Staff → WhatsApp: estados", () => {
  it("activar uno en preparación exige confirmar las plantillas y lo manda", async () => {
    m.estado.mockResolvedValue({});
    pinta();
    await screen.findByText("PF-NUEVO", {}, { timeout: 5000 });
    fireEvent.click(within(tarjeta("PF-NUEVO")).getByText("Activar"));
    const d = await dialogo();
    motivo(d, "Plantillas aprobadas hoy");
    const si = within(d).getByText("Sí, activar");
    expect(si).toBeDisabled();
    fireEvent.click(within(d).getByRole("checkbox"));
    expect(si).not.toBeDisabled();
    fireEvent.click(si);
    await waitFor(() => expect(m.estado).toHaveBeenCalledWith("PF-NUEVO", { estado: "activo", plantillas_confirmadas: true, motivo: "Plantillas aprobadas hoy" }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("PF-NUEVO: activo");
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("pausar no pide plantillas y manda plantillas_confirmadas=false", async () => {
    m.estado.mockResolvedValue({});
    pinta();
    await screen.findByText("PF-1", {}, { timeout: 5000 });
    fireEvent.click(within(tarjeta("PF-1")).getByText("Pausar"));
    const d = await dialogo();
    expect(within(d).queryByRole("checkbox")).toBeNull();
    motivo(d, "Meta lo marcó en revisión");
    fireEvent.click(within(d).getByText("Sí, pausar"));
    await waitFor(() => expect(m.estado).toHaveBeenCalledWith("PF-1", { estado: "pausado", plantillas_confirmadas: false, motivo: "Meta lo marcó en revisión" }), { timeout: 5000 });
  });

  it("'plantillas_sin_confirmar' del backend se explica y cierra el diálogo", async () => {
    m.estado.mockRejectedValue(new ApiError(409, { codigo: "plantillas_sin_confirmar" }));
    pinta();
    await screen.findByText("PF-VACIO", {}, { timeout: 5000 });
    fireEvent.click(within(tarjeta("PF-VACIO")).getByText("Activar"));
    const d = await dialogo();
    motivo(d, "Regresa a servicio");
    fireEvent.click(within(d).getByText("Sí, activar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Confirma que las 20 plantillas están aprobadas antes de activarlo."), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
  });

  it("migrar dice cuántos negocios movió y a dónde", async () => {
    m.migrar.mockResolvedValue({ movidos: 5, reparto: { "PF-2": 3, "PF-3": 2 } });
    pinta();
    await screen.findByText("PF-1", {}, { timeout: 5000 });
    fireEvent.click(within(tarjeta("PF-1")).getByText("Migrar sus negocios"));
    const d = await dialogo();
    motivo(d, "Número bloqueado por Meta");
    fireEvent.click(within(d).getByText("Sí, migrar"));
    await waitFor(() => expect(m.migrar).toHaveBeenCalledWith("PF-1", "Número bloqueado por Meta"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("5 negocios movidos", { description: "PF-2: 3 · PF-3: 2" });
  });
});

describe("Staff → WhatsApp: capacidad", () => {
  it("1–500; la confirmación dice de cuánto a cuánto", async () => {
    m.capacidad.mockResolvedValue({});
    pinta();
    await screen.findByText("PF-1", {}, { timeout: 5000 });
    fireEvent.click(within(tarjeta("PF-1")).getByText("Editar"));
    const input = within(tarjeta("PF-1")).getByLabelText("Capacidad (1–500)");
    fireEvent.change(input, { target: { value: "0" } });
    expect(within(tarjeta("PF-1")).getByText("Guardar").closest("button")).toBeDisabled();
    fireEvent.change(input, { target: { value: "5000" } });
    expect((input as HTMLInputElement).value).toBe("500");
    fireEvent.change(input, { target: { value: "80" } });
    fireEvent.click(within(tarjeta("PF-1")).getByText("Guardar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar la capacidad de PF-1 de 50 a 80?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.capacidad).toHaveBeenCalledWith("PF-1", 80), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Capacidad actualizada");
  });
});

describe("Staff → WhatsApp: nuevo portafolio y aviso de prueba", () => {
  it("valida el identificador y el número; manda nota vacía como null", async () => {
    m.crear.mockResolvedValue(pf("PF-003", "preparando"));
    pinta();
    fireEvent.click(await screen.findByText("Nuevo portafolio", {}, { timeout: 5000 }));
    const crear = screen.getByText("Crear portafolio").closest("button")!;
    fireEvent.change(screen.getByLabelText("Identificador (tal como está en Meta)"), { target: { value: "PF 003" } });
    fireEvent.change(screen.getByLabelText("Número de WhatsApp"), { target: { value: "33 0000 0003" } });
    expect(crear).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Identificador (tal como está en Meta)"), { target: { value: " PF-003 " } });
    fireEvent.change(screen.getByLabelText("Nota (opcional)"), { target: { value: "   " } });
    expect(crear).not.toBeDisabled();
    fireEvent.click(crear);
    const d = await dialogo();
    expect(within(d).getByText("¿Crear el portafolio PF-003 con el número 33 0000 0003 y capacidad 50?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, crear"));
    await waitFor(() => expect(m.crear).toHaveBeenCalledWith({ portafolio_id: "PF-003", numero_whatsapp: "+523300000003", capacidad: 50, nota: null }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Portafolio PF-003 creado: queda en preparación");
  });

  it("aviso de prueba: dice cuántos avisos se encolaron", async () => {
    m.aviso.mockResolvedValue({ encoladas: [{ id: "1", canal: "whatsapp" }, { id: "2", canal: "correo" }] });
    pinta();
    fireEvent.click(await screen.findByText("Enviarme un aviso de prueba", {}, { timeout: 5000 }));
    const d = await dialogo();
    expect(within(d).getByText(/desde el número de la plataforma/)).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, enviar"));
    await waitFor(() => expect(m.aviso).toHaveBeenCalledWith(null), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Te enviamos 2 avisos de prueba");
  });
});
