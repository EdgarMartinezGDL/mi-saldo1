import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DetalleNegocio, lineaAviso } from "@/components/staff/detalle-negocio";
import { ApiError } from "@/lib/api/client";

// Staff → detalle del negocio: registrar un pago de membresía (dinero, con TOTP) y extender la prueba.
// Lo delicado: qué se manda, que un error de red no se reintente a ciegas y que solo el admin vea las acciones.
const m = vi.hoisted(() => ({
  detalle: vi.fn(),
  pago: vi.fn(),
  prueba: vi.fn(),
  conTotp: vi.fn(),
  verAuditoria: vi.fn(),
  toastOk: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  admin: true,
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError, info: m.toastInfo } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/staff/comun", () => ({ useNivelStaff: () => ({ esAdmin: m.admin }), useStaffNav: () => ({ verAuditoria: m.verAuditoria }) }));
vi.mock("@/components/staff/portafolios", () => ({ AvisoPrueba: () => null }));
vi.mock("@/components/staff/plan-negocio", () => ({ BloqueDueno: () => null, PlanNegocio: () => null }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), detalleNegocioStaff: m.detalle, registrarPagoMembresia: m.pago, extenderPrueba: m.prueba }));

const ESTADOS = { prueba: { l: "Prueba", c: "" }, activa: { l: "Activa", c: "" }, gracia: { l: "Gracia", c: "" }, vencida: { l: "Vencida", c: "" }, suspendida: { l: "Suspendida", c: "" } };
const detalle = (extra: Record<string, unknown> = {}, membresia: Record<string, unknown> = {}) => ({
  negocio_id: "n1", nombre_comercial: "Café Luna", activo: true, membresia_pagada: false, modulos: [], movimientos: [],
  membresia: { estado: "prueba", fecha_inicio: "2026-11-01", fecha_vencimiento: "2026-12-31", dias_para_vencer: 25, bloqueo_desde: "2027-01-03", aviso_pago_pendiente: false, ...membresia },
  ...extra,
});
const cb = { onCerrar: vi.fn(), onCambio: vi.fn() };
const pinta = (id: string | null = "n1") => render(<DetalleNegocio negocioId={id} estados={ESTADOS} {...cb} />);
const hoja = () => screen.getByRole("dialog");
const abierto = async () => screen.findByText("Café Luna", {}, { timeout: 5000 });
const llenarPago = (monto: string, ref: string) => {
  fireEvent.change(screen.getByLabelText("Monto recibido"), { target: { value: monto } });
  fireEvent.change(screen.getByLabelText("Referencia del pago"), { target: { value: ref } });
};
const botonPago = () => within(hoja()).getByText("Registrar pago", { selector: "button" });
const confirmarPago = async () => {
  fireEvent.click(botonPago());
  const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
  return d;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.admin = true;
  m.detalle.mockResolvedValue(detalle());
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
  m.pago.mockResolvedValue({ fecha_vencimiento: "2027-01-31" });
  m.prueba.mockResolvedValue({ fecha_vencimiento: "2027-01-07" });
});
afterEach(cleanup);

describe("lineaAviso", () => {
  it("nada sin aviso; vencida dice 'bloqueada desde'; si no, cuándo se bloquea", () => {
    expect(lineaAviso({ estado: "gracia", aviso_pago_pendiente: false, bloqueo_desde: "2026-12-10" })).toBeNull();
    expect(lineaAviso({ estado: "vencida", aviso_pago_pendiente: true, bloqueo_desde: "2026-12-10" })).toMatch(/^Caja bloqueada desde el 10/);
    expect(lineaAviso({ estado: "gracia", aviso_pago_pendiente: true, bloqueo_desde: "2026-12-10" })).toMatch(/^Pago pendiente · la caja se bloquea el 10/);
  });
});

describe("Staff → detalle: carga", () => {
  it("cerrado no consulta; abierto muestra vigencia, últimos 5 movimientos y quién los hizo", async () => {
    const { rerender } = pinta(null);
    expect(m.detalle).not.toHaveBeenCalled();
    const mov = (i: number) => ({ tipo: "extension_manual", meses_agregados: i === 0 ? 1 : 3, dias_agregados: null, monto_centavos: 29_900, referencia_pago: `SPEI ${i}`, fecha_vencimiento_anterior: "2026-11-01", fecha_vencimiento_nueva: "2026-12-01", staff: i === 0 ? null : "Laura", creado_en: `2026-11-0${i + 1}T12:00:00Z` });
    m.detalle.mockResolvedValue(detalle({ movimientos: [0, 1, 2, 3, 4, 5].map(mov) }));
    rerender(<DetalleNegocio negocioId="n1" estados={ESTADOS} {...cb} />);
    await abierto();
    expect(m.detalle).toHaveBeenCalledWith("n1");
    expect(within(hoja()).getByText(/^Vigente del 1 nov/)).toBeInTheDocument();
    expect(within(hoja()).getByText("Pago · 1 mes · $299.00 · SPEI 0")).toBeInTheDocument();
    expect(within(hoja()).queryByText(/SPEI 5/)).toBeNull();
    expect(within(hoja()).getAllByText(/ · — · /)).toHaveLength(1);
  });

  it("vencido: dice cuándo venció y que los meses cuentan desde hoy; suspendido lo advierte", async () => {
    m.detalle.mockResolvedValue(detalle({ activo: false }, { estado: "vencida", dias_para_vencer: -3, aviso_pago_pendiente: true }));
    pinta();
    await abierto();
    expect(within(hoja()).getByText(/^Venció el 31 dic/)).toBeInTheDocument();
    expect(within(hoja()).getByText(/^Caja bloqueada desde el/)).toBeInTheDocument();
    expect(within(hoja()).getByText("Ya venció: los meses se cuentan desde hoy.")).toBeInTheDocument();
    expect(within(hoja()).getByText(/^Negocio suspendido/)).toBeInTheDocument();
  });

  it("negocio que ya no existe: avisa, cierra y refresca la lista", async () => {
    m.detalle.mockRejectedValue(new ApiError(404, { codigo: "no_encontrado" }));
    pinta();
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Este negocio ya no existe."), { timeout: 5000 });
    expect(cb.onCerrar).toHaveBeenCalled();
    expect(cb.onCambio).toHaveBeenCalled();
  });

  it("soporte (no admin): no ve registrar pago, extender prueba ni la auditoría", async () => {
    m.admin = false;
    pinta();
    await abierto();
    expect(within(hoja()).queryByText("Registrar pago")).toBeNull();
    expect(within(hoja()).queryByText("Extender prueba")).toBeNull();
    expect(within(hoja()).queryByText("Ver en la auditoría")).toBeNull();
  });

  it("'Ver en la auditoría' cierra y abre la auditoría filtrada por el negocio", async () => {
    pinta();
    await abierto();
    fireEvent.click(within(hoja()).getByText("Ver en la auditoría"));
    expect(cb.onCerrar).toHaveBeenCalled();
    expect(m.verAuditoria).toHaveBeenCalledWith({ negocio_id: "n1", etiqueta: "Café Luna" });
  });
});

describe("Staff → registrar pago", () => {
  it("B-18: '1.500' (¿mil quinientos?) se explica junto al campo y no deja registrar", async () => {
    pinta();
    await abierto();
    llenarPago("1.500", "SPEI 1");
    expect(within(hoja()).getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(botonPago()).toBeDisabled();
    llenarPago("1,500", "SPEI 1");
    expect(within(hoja()).queryByText(/^Máximo 2 decimales/)).toBeNull();
    expect(botonPago()).toBeEnabled();
  });

  it("manda meses, centavos y referencia con TOTP; la confirmación lo dice todo; luego recarga y limpia", async () => {
    pinta();
    await abierto();
    fireEvent.click(within(hoja()).getByText("3"));
    llenarPago("$897.00", "SPEI 0123456789");
    const d = await confirmarPago();
    expect(within(d).getByText("Café Luna: 3 meses por $897.00. Referencia: SPEI 0123456789. El dueño recibirá un aviso por WhatsApp.")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, registrar"));
    await waitFor(() => expect(m.pago).toHaveBeenCalledWith("n1", { meses: 3, monto_centavos: 89_700, referencia_pago: "SPEI 0123456789", idempotency_key: expect.any(String) }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledWith("Pago registrado", { description: expect.stringMatching(/^Café Luna vence el 31 ene/) }), { timeout: 5000 });
    expect(m.detalle).toHaveBeenCalledTimes(2);
    expect(cb.onCambio).toHaveBeenCalled();
    expect((screen.getByLabelText("Monto recibido") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Meses") as HTMLInputElement).value).toBe("1");
  });

  it.each([
    ["meses 0", "0", "100", "SPEI 1"],
    ["meses 25", "25", "100", "SPEI 1"],
    ["sin monto", "1", "", "SPEI 1"],
    ["referencia corta", "1", "100", "ab"],
    ["referencia con espacio al final", "1", "100", "SPEI 1 "],
  ])("%s: no deja registrar", async (_n, meses, monto, ref) => {
    pinta();
    await abierto();
    fireEvent.change(screen.getByLabelText("Meses"), { target: { value: meses } });
    llenarPago(monto, ref);
    expect(botonPago()).toBeDisabled();
  });

  it("error de red: no sabe si se registró, lo dice y recarga para revisar el historial (no reintenta)", async () => {
    m.pago.mockRejectedValue(new TypeError("Failed to fetch"));
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("No sabemos si el pago se registró. Revisa el historial antes de volver a intentarlo"), { timeout: 5000 });
    expect(m.pago).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(m.detalle).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.toastOk).not.toHaveBeenCalled();
  });

  it("reintento tras error de red: misma llave (no suma dos veces); otro pago u otros datos: llave nueva", async () => {
    // Careo del comité (2026-12-09, Claude X-01): el backend devuelve el mismo resultado para la misma llave.
    m.pago.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalled(), { timeout: 5000 });
    await waitFor(() => expect(m.detalle).toHaveBeenCalledTimes(2), { timeout: 5000 });
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledTimes(1), { timeout: 5000 });
    const llave = (i: number) => (m.pago.mock.calls[i]?.[1] as { idempotency_key: string }).idempotency_key;
    expect(llave(0)).toMatch(/^[A-Za-z0-9:_.-]{8,100}$/);
    expect(llave(1)).toBe(llave(0));

    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(llave(2)).not.toBe(llave(0));

    m.pago.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    llenarPago("299", "SPEI 2");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledTimes(2), { timeout: 5000 });
    llenarPago("300", "SPEI 2");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledTimes(3), { timeout: 5000 });
    expect(llave(4)).not.toBe(llave(3));
  });

  it("P3 (careo del 09-dic): si el backend dice 'repetida', avisa que no se aplicó otra vez; el siguiente pago lleva llave nueva", async () => {
    m.pago.mockResolvedValueOnce({ fecha_vencimiento: "2027-01-31", repetida: true });
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastInfo).toHaveBeenCalledWith("Este pago ya estaba registrado; no se aplicó otra vez", { description: expect.stringMatching(/^Café Luna vence el 31 ene/) }), { timeout: 5000 });
    expect(m.toastOk).not.toHaveBeenCalled();
    await waitFor(() => expect(m.detalle).toHaveBeenCalledTimes(2), { timeout: 5000 });
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledTimes(1), { timeout: 5000 });
    const llave = (i: number) => (m.pago.mock.calls[i]?.[1] as { idempotency_key: string }).idempotency_key;
    expect(llave(1)).not.toBe(llave(0));
  });

  it("P3: 'idempotency_conflicto' tiene texto propio", async () => {
    m.pago.mockRejectedValueOnce(new ApiError(409, { codigo: "idempotency_conflicto" }));
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Ese pago ya se registró con otros datos. Revisa el historial antes de registrar otro."), { timeout: 5000 });
  });

  it("TOTP cancelado: no dice nada ni recarga", async () => {
    m.conTotp.mockRejectedValue(new ApiError(403, { codigo: "totp_cancelado" }));
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(botonPago()).not.toBeDisabled(), { timeout: 5000 });
    expect(m.toastError).not.toHaveBeenCalled();
    expect(m.detalle).toHaveBeenCalledTimes(1);
  });

  it("códigos del backend con texto propio; 'no_encontrado' cierra", async () => {
    m.pago.mockRejectedValueOnce(new ApiError(400, { codigo: "monto_invalido" }));
    pinta();
    await abierto();
    llenarPago("299", "SPEI 1");
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Revisa el monto."), { timeout: 5000 });
    m.pago.mockRejectedValueOnce(new ApiError(404, { codigo: "no_encontrado" }));
    await waitFor(() => expect(botonPago()).not.toBeDisabled(), { timeout: 5000 });
    fireEvent.click(within(await confirmarPago()).getByText("Sí, registrar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Este negocio ya no existe."), { timeout: 5000 });
    expect(cb.onCerrar).toHaveBeenCalled();
  });
});

describe("Staff → extender prueba", () => {
  it("solo si no ha pagado y está activo", async () => {
    m.detalle.mockResolvedValue(detalle({ membresia_pagada: true }));
    const { unmount } = pinta();
    await abierto();
    expect(within(hoja()).queryByText("Extender prueba", { selector: "h3" })).toBeNull();
    unmount();
    m.detalle.mockResolvedValue(detalle({ activo: false }));
    pinta();
    await abierto();
    expect(within(hoja()).queryByText("Extender prueba", { selector: "h3" })).toBeNull();
  });

  it("manda los días con TOTP y dice la nueva fecha", async () => {
    pinta();
    await abierto();
    fireEvent.click(within(hoja()).getByText("15"));
    fireEvent.click(within(hoja()).getByText("Extender prueba", { selector: "button" }));
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(d).getByText("¿Extender la prueba 15 días a Café Luna?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, extender"));
    await waitFor(() => expect(m.prueba).toHaveBeenCalledWith("n1", 15), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledWith("Prueba extendida", { description: expect.stringMatching(/^Ahora vence el 7 ene/) }), { timeout: 5000 });
  });

  it("91 días no se permite", async () => {
    pinta();
    await abierto();
    fireEvent.change(screen.getByLabelText("Días extra"), { target: { value: "91" } });
    expect(within(hoja()).getByText("Extender prueba", { selector: "button" })).toBeDisabled();
  });

  it("'ya_pago' avisa y esconde el bloque de prueba", async () => {
    m.prueba.mockRejectedValue(new ApiError(409, { codigo: "ya_pago" }));
    pinta();
    await abierto();
    fireEvent.click(within(hoja()).getByText("Extender prueba", { selector: "button" }));
    await act(async () => { fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Sí, extender")); });
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Este negocio ya pagó alguna vez: registra un pago en lugar de extender la prueba."), { timeout: 5000 });
    expect(within(hoja()).queryByText("Extender prueba", { selector: "h3" })).toBeNull();
  });
});
