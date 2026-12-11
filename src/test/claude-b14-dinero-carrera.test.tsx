import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DetalleNegocio } from "@/components/staff/detalle-negocio";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/negocio.reclamaciones";

// B-14, careo del comité (2026-12-07, aprobado): en las dos pantallas que mueven dinero, la respuesta de un detalle
// anterior que llega tarde no debe pintarse encima del que está abierto (el pago o el abono irían a otro registro).
const m = vi.hoisted(() => ({
  detalleNegocio: vi.fn(),
  pago: vi.fn(),
  lista: vi.fn(),
  detalleRec: vi.fn(),
  aprobar: vi.fn(),
  error: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: m.toastError } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/staff/comun", () => ({ useNivelStaff: () => ({ esAdmin: true }), useStaffNav: () => ({ verAuditoria: vi.fn() }) }));
vi.mock("@/components/staff/portafolios", () => ({ AvisoPrueba: () => null }));
vi.mock("@/components/staff/plan-negocio", () => ({ BloqueDueno: () => null, PlanNegocio: () => null }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), detalleNegocioStaff: m.detalleNegocio, registrarPagoMembresia: m.pago }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({
  ...await o<typeof import("@/components/negocio/operacion-ui")>(),
  useRecargarConteos: () => () => {},
  errorOperacion: m.error,
}));
vi.mock("@/lib/api/operacion", async (o) => ({
  ...await o<typeof import("@/lib/api/operacion")>(),
  reclamaciones: m.lista,
  reclamacion: m.detalleRec,
  aprobarReclamacion: m.aprobar,
}));

/** Promesa que se resuelve (o falla) cuando la prueba lo decide. */
function diferida<T>() {
  let resolver!: (v: T) => void;
  let fallar!: (e: unknown) => void;
  const promesa = new Promise<T>((res, rej) => { resolver = res; fallar = rej; });
  return { promesa, resolver, fallar };
}

const ESTADOS = { prueba: { l: "Prueba", c: "" }, activa: { l: "Activa", c: "" }, gracia: { l: "Gracia", c: "" }, vencida: { l: "Vencida", c: "" }, suspendida: { l: "Suspendida", c: "" } };
const negocio = (id: string, nombre: string) => ({
  negocio_id: id, nombre_comercial: nombre, activo: true, membresia_pagada: false, modulos: [], movimientos: [],
  membresia: { estado: "prueba", fecha_inicio: "2026-11-01", fecha_vencimiento: "2026-12-31", dias_para_vencer: 25, bloqueo_desde: "2027-01-03", aviso_pago_pendiente: false },
});
const cb = { onCerrar: vi.fn(), onCambio: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  m.pago.mockResolvedValue({ fecha_vencimiento: "2027-01-31" });
  m.aprobar.mockResolvedValue({});
});
afterEach(cleanup);

describe("B-14: Staff → registrar pago con una respuesta vieja en camino", () => {
  it("el detalle del negocio anterior que llega tarde no reemplaza al abierto y el pago va al abierto", async () => {
    const viejo = diferida<ReturnType<typeof negocio>>();
    m.detalleNegocio.mockImplementation((id: string) => (id === "n1" ? viejo.promesa : Promise.resolve(negocio("n2", "Café Sol"))));
    const { rerender } = render(<DetalleNegocio negocioId="n1" estados={ESTADOS} {...cb} />);
    rerender(<DetalleNegocio negocioId="n2" estados={ESTADOS} {...cb} />);
    await screen.findByText("Café Sol", {}, { timeout: 5000 });
    await act(async () => { viejo.resolver(negocio("n1", "Café Luna")); });
    expect(screen.queryByText("Café Luna")).toBeNull();

    const hoja = screen.getByRole("dialog");
    fireEvent.change(screen.getByLabelText("Monto recibido"), { target: { value: "299" } });
    fireEvent.change(screen.getByLabelText("Referencia del pago"), { target: { value: "SPEI 123" } });
    fireEvent.click(within(hoja).getByText("Registrar pago", { selector: "button" }));
    const conf = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(conf).toHaveTextContent("Café Sol");
    fireEvent.click(within(conf).getByText("Sí, registrar"));
    await vi.waitFor(() => expect(m.pago).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(m.pago).toHaveBeenCalledWith("n2", { meses: 1, monto_centavos: 29_900, referencia_pago: "SPEI 123", idempotency_key: expect.any(String) });
  });

  it("el error tardío del negocio anterior no cierra el que está abierto", async () => {
    const viejo = diferida<never>();
    m.detalleNegocio.mockImplementation((id: string) => (id === "n1" ? viejo.promesa : Promise.resolve(negocio("n2", "Café Sol"))));
    const { rerender } = render(<DetalleNegocio negocioId="n1" estados={ESTADOS} {...cb} />);
    rerender(<DetalleNegocio negocioId="n2" estados={ESTADOS} {...cb} />);
    await screen.findByText("Café Sol", {}, { timeout: 5000 });
    await act(async () => { viejo.fallar(new ApiError(404, { codigo: "no_encontrado" })); });
    expect(cb.onCerrar).not.toHaveBeenCalled();
    expect(m.toastError).not.toHaveBeenCalled();
    expect(screen.getByText("Café Sol")).toBeInTheDocument();
  });

  it("al salir de la pantalla con el detalle en camino, su error ya no avisa ni cierra (careo 2026-12-09)", async () => {
    const viejo = diferida<never>();
    m.detalleNegocio.mockReturnValue(viejo.promesa);
    const { unmount } = render(<DetalleNegocio negocioId="n1" estados={ESTADOS} {...cb} />);
    unmount();
    await act(async () => { viejo.fallar(new ApiError(404, { codigo: "no_encontrado" })); });
    expect(m.toastError).not.toHaveBeenCalled();
    expect(cb.onCerrar).not.toHaveBeenCalled();
    expect(cb.onCambio).not.toHaveBeenCalled();
  });
});

type Rec = Record<string, unknown>;
const rec = (id: string, folio: string, nombre: string): Rec => ({
  reclamacion_id: id, folio, estado: "pendiente", modulo: "monedero", cantidad_reclamada: 25_050, cantidad_aprobada: null, tarjeta: null,
  cliente: { nombre, apellido_paterno: null }, fecha_compra: "2026-12-01", creado_en: "2026-12-02T18:00:00Z", creado_por: null,
  descripcion: "Pagó y no se registró", referencia_ticket: null, resuelto_por: null, resuelto_en: null, resolucion_nota: null,
});
const Reclamaciones = (Route as unknown as { options: { component: ComponentType } }).options.component;

describe("B-14: aprobar reclamación con una respuesta vieja en camino", () => {
  it("el detalle anterior que llega tarde no reemplaza al abierto y el abono va al abierto", async () => {
    const a = rec("rA", "R-000A", "Ana");
    const b = rec("rB", "R-000B", "Beto");
    const viejo = diferida<Rec>();
    m.lista.mockResolvedValue({ reclamaciones: [a, b], siguiente: null });
    m.detalleRec.mockImplementation((id: string) => (id === "rA" ? viejo.promesa : Promise.resolve({ reclamacion: b, historial: { movimientos: [], siguiente: null } })));
    render(<QueryClientProvider client={new QueryClient()}><Reclamaciones /></QueryClientProvider>);
    fireEvent.click(await screen.findByText("R-000A", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByText("R-000B"));
    await screen.findByText("Reclamación R-000B", {}, { timeout: 5000 });
    await act(async () => { viejo.resolver({ reclamacion: a, historial: { movimientos: [], siguiente: null } }); });
    expect(screen.queryByText("Reclamación R-000A")).toBeNull();

    const hoja = screen.getByRole("dialog");
    fireEvent.click(within(hoja).getByText("Aprobar"));
    fireEvent.click(within(hoja).getByText("Aprobar"));
    const conf = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(conf).toHaveTextContent("Beto");
    fireEvent.click(within(conf).getByText("Sí, continuar"));
    await vi.waitFor(() => expect(m.aprobar).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(m.aprobar).toHaveBeenCalledWith("rB", {});
  });

  it("la confirmación abierta de una reclamación no queda abierta al cambiar a otra (careo 2026-12-09)", async () => {
    const a = rec("rA", "R-000A", "Ana");
    const b = rec("rB", "R-000B", "Beto");
    m.lista.mockResolvedValue({ reclamaciones: [a, b], siguiente: null });
    m.detalleRec.mockImplementation((id: string) => Promise.resolve({ reclamacion: id === "rA" ? a : b, historial: { movimientos: [], siguiente: null } }));
    render(<QueryClientProvider client={new QueryClient()}><Reclamaciones /></QueryClientProvider>);
    fireEvent.click(await screen.findByText("R-000A", {}, { timeout: 5000 }));
    await screen.findByText("Reclamación R-000A", {}, { timeout: 5000 });
    const hoja = screen.getByRole("dialog");
    fireEvent.click(within(hoja).getByText("Aprobar"));
    fireEvent.click(within(hoja).getByText("Aprobar"));
    expect(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).toHaveTextContent("Ana");

    fireEvent.click(screen.getByText("R-000B"));
    await screen.findByText("Reclamación R-000B", {}, { timeout: 5000 });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(m.aprobar).not.toHaveBeenCalled();
  });

  it("B-18: aprobar con una cantidad de más de 2 decimales lo explica y no deja aprobar", async () => {
    const a = rec("rA", "R-000A", "Ana");
    m.lista.mockResolvedValue({ reclamaciones: [a], siguiente: null });
    m.detalleRec.mockResolvedValue({ reclamacion: a, historial: { movimientos: [], siguiente: null } });
    render(<QueryClientProvider client={new QueryClient()}><Reclamaciones /></QueryClientProvider>);
    fireEvent.click(await screen.findByText("R-000A", {}, { timeout: 5000 }));
    await screen.findByText("Reclamación R-000A", {}, { timeout: 5000 });
    const hoja = screen.getByRole("dialog");
    fireEvent.click(within(hoja).getByText("Aprobar"));
    fireEvent.change(within(hoja).getByLabelText("Cantidad a abonar (pesos)"), { target: { value: "250.505" } });
    expect(within(hoja).getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(within(hoja).getByText("Aprobar", { selector: "button" })).toBeDisabled();
  });
});
