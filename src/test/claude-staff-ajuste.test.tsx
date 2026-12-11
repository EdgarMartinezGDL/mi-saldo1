import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AjusteStaff } from "@/components/staff/ajuste-staff";
import { ApiError } from "@/lib/api/client";

// Staff → Ajustar saldo o sellos de un cliente (dinero): signo y unidades del cuerpo, llave de idempotencia
// (la misma al reintentar tras un error de red, nueva tras un 4xx o con otros datos), límites y el resultado.
const m = vi.hoisted(() => ({ cliente: vi.fn(), monedero: vi.fn(), sellos: vi.fn(), conTotp: vi.fn(), toastError: vi.fn(), llaves: 0 }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), nuevaLlave: () => `k${++m.llaves}` }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), clienteStaff: m.cliente, ajusteStaffMonedero: m.monedero, ajusteStaffSellos: m.sellos }));

const DATOS = {
  activo: true, negocio: { negocio_id: "n1", nombre_comercial: "Café Luna", membresia: "activa" },
  cliente: { persona_id: "p1", nombre: "Juan", apellido_paterno: "Pérez", telefono: "+523312345678" },
  monedero: { saldo_centavos: 12_550, fecha_vencimiento: "2027-03-01" },
  tarjetas: [
    { cliente_tarjeta_id: "ct1", tarjeta_digital_id: "t1", tarjeta: "Café", estado: "completa", sellos_actuales: 10, sellos_requeridos: 10, fecha_vencimiento: null },
    { cliente_tarjeta_id: "ct2", tarjeta_digital_id: "t1", tarjeta: "Café (abierta)", estado: "abierta", sellos_actuales: 3, sellos_requeridos: 10, fecha_vencimiento: null },
  ],
  ajustes_recientes: [{ ajuste_id: "a1", modulo: "monedero", solicitado: -5000, aplicado: -5000, origen: "dueno", motivo: "Devolución", referencia_soporte: null, creado_en: "2026-12-01T18:00:00Z" }],
};
const pinta = () => render(<AjusteStaff negocioId="n1" personaId="p1" onCerrar={vi.fn()} />);
const hoja = () => within(screen.getByRole("dialog"));
const llenar = async (objetivo: string, signo: "Sumar" | "Restar", cantidad: string, motivo: string, ref = "") => {
  fireEvent.click(await screen.findByRole("button", { name: objetivo }, { timeout: 5000 }));
  fireEvent.click(hoja().getByText(signo));
  fireEvent.change(hoja().getByPlaceholderText(objetivo === "Saldo" ? "Cantidad en pesos" : "Sellos (1 a 1000)"), { target: { value: cantidad } });
  fireEvent.change(hoja().getByRole("textbox", { name: /3\. Motivo/ }), { target: { value: motivo } });
  if (ref) fireEvent.change(hoja().getByLabelText("Referencia de soporte (opcional)"), { target: { value: ref } });
};
const continuar = async () => {
  fireEvent.click(hoja().getByText("Continuar"));
  return screen.findByRole("alertdialog", {}, { timeout: 5000 });
};

beforeEach(() => {
  vi.clearAllMocks();
  m.llaves = 0;
  m.cliente.mockResolvedValue(DATOS);
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("Staff → Ajustar", () => {
  it("B-18: un monto con más de 2 decimales se explica junto al campo y no deja continuar", async () => {
    pinta();
    await llenar("Saldo", "Sumar", "250.505", "Error de captura");
    expect(hoja().getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(hoja().getByText("Continuar").closest("button")).toBeDisabled();
  });

  it("muestra saldo, tarjetas y ajustes recientes; una tarjeta repetida se ofrece una vez (la abierta)", async () => {
    pinta();
    expect(await screen.findByText("Juan Pérez en Café Luna. El dueño siempre recibe un aviso.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(hoja().getByText(/^Saldo:/).textContent).toMatch(/^Saldo: \$125\.50 · vence el 1 mar/);
    expect(hoja().getByText(/premio listo/)).toBeInTheDocument();
    expect(hoja().getByText("Dueño · -$50.00")).toBeInTheDocument();
    expect(hoja().getByRole("button", { name: "Café (abierta)" })).toBeInTheDocument();
    expect(hoja().queryByRole("button", { name: "Café" })).toBeNull();
  });

  it("restar saldo: centavos negativos, motivo recortado, referencia vacía = null; TOTP; muestra el saldo nuevo", async () => {
    m.monedero.mockResolvedValue({ aplicado: -2550, saldo_centavos: 10_000, duplicado: false, referencia_soporte: null });
    pinta();
    await llenar("Saldo", "Restar", "25.50", "  Cobro duplicado en caja  ");
    const d = await continuar();
    expect(within(d).getByText("¿Restar $25.50 del saldo de Juan Pérez?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, ajustar"));
    await waitFor(() => expect(m.monedero).toHaveBeenCalledWith("n1", { persona_id: "p1", motivo: "Cobro duplicado en caja", referencia_soporte: null, idempotency_key: "k1", monto_centavos: -2550 }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Listo: -$25.50", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(hoja().getByText("Saldo nuevo: $100.00")).toBeInTheDocument();
    expect(m.cliente).toHaveBeenCalledTimes(2);
  });

  it("sumar sellos: a la tarjeta elegida, con referencia; avisa si se topó", async () => {
    m.sellos.mockResolvedValue({ aplicado: 2, duplicado: false, topado: true, aviso: "Solo cabían 2 sellos.", tarjeta: { sellos_actuales: 5, sellos_requeridos: 10 }, referencia_soporte: "WA-9" });
    pinta();
    await llenar("Café (abierta)", "Sumar", "3", "Compra no registrada", "WA-9");
    const d = await continuar();
    expect(within(d).getByText("¿Sumar 3 sellos a Café (abierta) de Juan Pérez?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, ajustar"));
    await waitFor(() => expect(m.sellos).toHaveBeenCalledWith("n1", { persona_id: "p1", motivo: "Compra no registrada", referencia_soporte: "WA-9", idempotency_key: "k1", tarjeta_digital_id: "t1", cantidad: 3 }), { timeout: 5000 });
    expect(await screen.findByText("Listo: +2 sellos", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(hoja().getByText("Solo cabían 2 sellos.")).toBeInTheDocument();
    expect(hoja().getByText("Café (abierta): 5/10")).toBeInTheDocument();
    expect(hoja().getByText("Referencia: WA-9")).toBeInTheDocument();
  });

  it.each([["0"], ["1001"]])("sellos %s o motivo corto: no deja continuar", async (cant) => {
    pinta();
    await llenar("Café (abierta)", "Sumar", cant, "Compra no registrada");
    expect(hoja().getByText("Continuar").closest("button")).toBeDisabled();
    fireEvent.change(hoja().getByPlaceholderText("Sellos (1 a 1000)"), { target: { value: "5" } });
    expect(hoja().getByText("Continuar").closest("button")).not.toBeDisabled();
    fireEvent.change(hoja().getByRole("textbox", { name: /3\. Motivo/ }), { target: { value: " abc " } });
    expect(hoja().getByText("Continuar").closest("button")).toBeDisabled();
  });

  it("error de red: el reintento usa la MISMA llave; tras un 4xx la siguiente es nueva", async () => {
    m.monedero.mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new ApiError(409, { codigo: "conflicto_de_interes" }))
      .mockResolvedValueOnce({ aplicado: 1000, saldo_centavos: 13_550, duplicado: true, referencia_soporte: null });
    pinta();
    await llenar("Saldo", "Sumar", "10", "Compensación por error");
    for (let i = 0; i < 3; i++) {
      fireEvent.click(within(await continuar()).getByText("Sí, ajustar"));
      await waitFor(() => expect(m.monedero).toHaveBeenCalledTimes(i + 1), { timeout: 5000 });
      if (i < 2) await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
    }
    expect(m.monedero.mock.calls.map((c) => c[1].idempotency_key)).toEqual(["k1", "k1", "k2"]);
    expect(m.toastError).toHaveBeenCalledWith("Eres dueño o empleado de ese negocio: que lo haga otro miembro de Staff");
    expect(await screen.findByText("Este ajuste ya estaba aplicado.", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("cambiar la cantidad después de un error de red usa otra llave", async () => {
    m.monedero.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ aplicado: 2000, duplicado: false, referencia_soporte: null });
    pinta();
    await llenar("Saldo", "Sumar", "10", "Compensación por error");
    fireEvent.click(within(await continuar()).getByText("Sí, ajustar"));
    await waitFor(() => expect(m.monedero).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
    fireEvent.change(hoja().getByPlaceholderText("Cantidad en pesos"), { target: { value: "20" } });
    fireEvent.click(within(await continuar()).getByText("Sí, ajustar"));
    await waitFor(() => expect(m.monedero).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.monedero.mock.calls.map((c) => [c[1].idempotency_key, c[1].monto_centavos])).toEqual([["k1", 1000], ["k2", 2000]]);
  });

  it("sin saldo ni tarjetas lo dice", async () => {
    m.cliente.mockResolvedValue({ ...DATOS, monedero: null, tarjetas: [], ajustes_recientes: [] });
    pinta();
    expect(await screen.findByText("Este cliente no tiene saldo ni tarjetas para ajustar.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(hoja().getByText("Sin ajustes.")).toBeInTheDocument();
  });
});
