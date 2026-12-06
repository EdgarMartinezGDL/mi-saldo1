import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NuevoNegocio } from "@/components/staff/nuevo-negocio";
import { ApiError } from "@/lib/api/client";

// Staff → alta de negocio: el cuerpo que se manda, la llave de idempotencia (misma al reintentar, nueva al
// reabrir o si el backend dice que choca), la confirmación de titular y la falta de lugares en WhatsApp.
const m = vi.hoisted(() => ({ alta: vi.fn(), portafolios: vi.fn(), conTotp: vi.fn(), toastError: vi.fn(), llaves: 0 }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), nuevaLlave: () => `k${++m.llaves}` }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), altaNegocio: m.alta, portafolios: m.portafolios }));

const cb = { onAbierto: vi.fn(), onCreado: vi.fn(), onIrWhatsapp: vi.fn() };
const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const vista = (abierto: boolean) => <NuevoNegocio abierto={abierto} {...cb} />;
const pinta = (abierto = true) => { const c = qc(); const r = render(<QueryClientProvider client={c}>{vista(abierto)}</QueryClientProvider>); return { ...r, re: (a: boolean) => r.rerender(<QueryClientProvider client={c}>{vista(a)}</QueryClientProvider>) }; };
const escribe = (etiqueta: string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
const llenar = () => {
  escribe("Teléfono", "33 1234 5678");
  escribe("Nombre", "  Yolanda ");
  escribe("Apellido paterno", "Ruiz");
  escribe("Correo", " yola@correo.mx ");
  escribe("Nombre comercial", "Café Luna");
};
const crear = () => screen.getByText("Crear negocio").closest("button")!;
const RESP = { repetido: false, negocio_id: "n1", persona_id: "p1", persona_nueva: true, cuenta_activada: false, invitacion_vence_en: "2026-12-09T18:00:00Z", membresia: { estado: "prueba", fecha_vencimiento: "2027-01-05" }, whatsapp: { numero_whatsapp: "+523311112222" } };

beforeEach(() => {
  vi.clearAllMocks();
  m.llaves = 0;
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
  m.portafolios.mockResolvedValue({ portafolios: [
    { portafolio_id: "pf-1", numero_whatsapp: "+523300000001", estado: "activo", libres: 3 },
    { portafolio_id: "pf-lleno", numero_whatsapp: "+523300000002", estado: "activo", libres: 0 },
    { portafolio_id: "pf-pausa", numero_whatsapp: "+523300000003", estado: "pausado", libres: 9 },
  ] });
  m.alta.mockResolvedValue(RESP);
});
afterEach(cleanup);

describe("Staff → nuevo negocio", () => {
  it("cerrado no consulta portafolios; abierto solo ofrece los activos con lugares", async () => {
    const { re } = pinta(false);
    expect(m.portafolios).not.toHaveBeenCalled();
    re(true);
    await screen.findByText(/^pf-1 · 33 0000 0001 · 3 libres/, {}, { timeout: 5000 });
    const opciones = [...(screen.getByLabelText("Portafolio de WhatsApp") as HTMLSelectElement).options].map((o) => o.value);
    expect(opciones).toEqual(["", "pf-1"]);
  });

  it("manda el cuerpo completo, recortado, con TOTP y llave de idempotencia; muestra el resultado", async () => {
    pinta();
    llenar();
    escribe("Lada", "+1");
    await screen.findByText(/^pf-1 · /, {}, { timeout: 5000 });
    fireEvent.change(screen.getByLabelText("Portafolio de WhatsApp"), { target: { value: "pf-1" } });
    await waitFor(() => expect(crear()).not.toBeDisabled());
    fireEvent.click(crear());
    await waitFor(() => expect(m.alta).toHaveBeenCalledWith({
      telefono: "+13312345678", nombre: "Yolanda", apellido_paterno: "Ruiz", apellido_materno: null, correo: "yola@correo.mx",
      nombre_comercial: "Café Luna", giro: null, moneda: "MXN", zona_horaria: "America/Mexico_City", modulos: ["monedero", "tarjetas_sellos"],
      limite_tarjetas_activas: 1, dias_prueba: 30, portafolio_id: "pf-1", titular_confirmado: false, idempotency_key: "alta-k1",
    }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(cb.onCreado).toHaveBeenCalled();
    expect(await screen.findByText(/^Negocio creado\. Prueba hasta el 5 ene.* WhatsApp: 33 1111 2222\.$/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/^Le enviamos una invitación por WhatsApp/)).toBeInTheDocument();
  });

  it("si la persona ya tenía cuenta y la alta era repetida, lo dice", async () => {
    m.alta.mockResolvedValue({ ...RESP, repetido: true, invitacion_vence_en: null, whatsapp: null });
    pinta();
    llenar();
    fireEvent.click(crear());
    expect(await screen.findByText("Esta alta ya se había registrado.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("La persona ya tenía cuenta: le avisamos de su negocio nuevo")).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp: sin número\.$/)).toBeInTheDocument();
  });

  it.each([
    ["teléfono de 9 dígitos", () => escribe("Teléfono", "331234567")],
    ["correo sin dominio", () => escribe("Correo", "yola@correo")],
    ["sin nombre comercial", () => escribe("Nombre comercial", "   ")],
    ["límite 0", () => escribe("Límite de tarjetas (1–50)", "0")],
    ["límite 51", () => escribe("Límite de tarjetas (1–50)", "51")],
    ["91 días de prueba", () => escribe("Días de prueba (1–90)", "91")],
    ["lada vacía", () => escribe("Lada", "")],
  ])("%s: no deja crear", async (_n, romper) => {
    pinta();
    llenar();
    expect(crear()).not.toBeDisabled();
    romper();
    expect(crear()).toBeDisabled();
  });

  it("sin módulos avisa y no deja crear", async () => {
    pinta();
    llenar();
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    expect(screen.getByText("Elige al menos uno.")).toBeInTheDocument();
    expect(crear()).toBeDisabled();
  });

  it("reintentar después de un error usa la misma llave; reabrir genera otra", async () => {
    m.alta.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(RESP);
    const { re } = pinta();
    llenar();
    fireEvent.click(crear());
    await waitFor(() => expect(m.toastError).toHaveBeenCalled(), { timeout: 5000 });
    await waitFor(() => expect(crear()).not.toBeDisabled());
    fireEvent.click(crear());
    await screen.findByText(/^Negocio creado/, {}, { timeout: 5000 });
    expect(m.alta.mock.calls.map((c) => c[0].idempotency_key)).toEqual(["alta-k1", "alta-k1"]);
    re(false);
    re(true);
    await waitFor(() => expect(screen.queryByText(/^Negocio creado/)).toBeNull());
    fireEvent.click(crear());
    await waitFor(() => expect(m.alta).toHaveBeenCalledTimes(3), { timeout: 5000 });
    expect(m.alta.mock.calls[2]![0].idempotency_key).toBe("alta-k2");
  });

  it("'idempotency_conflicto' avisa y la siguiente vez usa otra llave", async () => {
    m.alta.mockRejectedValueOnce(new ApiError(409, { codigo: "idempotency_conflicto" }));
    pinta();
    llenar();
    fireEvent.click(crear());
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Esa alta ya se hizo con otros datos. Revisa la lista de negocios"), { timeout: 5000 });
    await waitFor(() => expect(crear()).not.toBeDisabled());
    fireEvent.click(crear());
    await waitFor(() => expect(m.alta).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.alta.mock.calls[1]![0].idempotency_key).toBe("alta-k2");
  });

  it("teléfono con otro nombre: pregunta si es del dueño y reenvía con titular_confirmado y la misma llave", async () => {
    m.alta.mockRejectedValueOnce(new ApiError(409, { codigo: "nombre_no_coincide" }));
    pinta();
    llenar();
    fireEvent.click(crear());
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(d).getByText("¿El teléfono es del dueño?")).toBeInTheDocument();
    expect(m.toastError).not.toHaveBeenCalled();
    fireEvent.click(within(d).getByText("Sí, es suyo"));
    await waitFor(() => expect(m.alta).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.alta.mock.calls[1]![0]).toMatchObject({ titular_confirmado: true, idempotency_key: "alta-k1" });
    expect(await screen.findByText(/^Negocio creado/, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("sin lugares en WhatsApp: avisa con un botón que lleva a WhatsApp", async () => {
    m.alta.mockRejectedValue(new ApiError(409, { codigo: "sin_capacidad_whatsapp" }));
    pinta();
    llenar();
    fireEvent.click(crear());
    await waitFor(() => expect(m.toastError).toHaveBeenCalled(), { timeout: 5000 });
    const [texto, opciones] = m.toastError.mock.calls[0]!;
    expect(texto).toBe("No hay lugares en WhatsApp: da de alta o activa un portafolio");
    opciones.action.onClick();
    expect(cb.onIrWhatsapp).toHaveBeenCalled();
    expect(cb.onCreado).not.toHaveBeenCalled();
  });

  it("TOTP cancelado: no avisa nada", async () => {
    m.conTotp.mockRejectedValue(new ApiError(403, { codigo: "totp_cancelado" }));
    pinta();
    llenar();
    fireEvent.click(crear());
    await waitFor(() => expect(crear()).not.toBeDisabled(), { timeout: 5000 });
    expect(m.toastError).not.toHaveBeenCalled();
    expect(m.alta).not.toHaveBeenCalled();
  });
});
