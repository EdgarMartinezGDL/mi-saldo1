import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AjusteManual } from "@/components/negocio/ajuste-manual";
import { ApiError } from "@/lib/api/client";
import type { FichaCliente } from "@/lib/api/dueno";

const m = vi.hoisted(() => ({ monedero: vi.fn(), sellos: vi.fn(), errorOperacion: vi.fn(), onHecho: vi.fn() }));
vi.mock("@/lib/api/operacion", async (o) => ({ ...await o<typeof import("@/lib/api/operacion")>(), ajusteMonedero: m.monedero, ajusteSellos: m.sellos }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), errorOperacion: m.errorOperacion }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));

const ficha = (extra: Partial<FichaCliente> = {}) => ({
  cliente: { nombre: "Juan", apellido_paterno: "Pérez", apellido_materno: null, telefono: "+525500000003" },
  monedero: { saldo_centavos: 5000, fecha_vencimiento: null, acumula: true },
  tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", activa: true }, { tarjeta_digital_id: "t2", nombre: "Vieja", activa: false }],
  ...extra,
}) as unknown as FichaCliente;
const ok = (extra = {}) => ({ resultado: "ok", duplicado: false, ajuste_id: "a", solicitado: 0, aplicado: 0, topado: false, ...extra });

function montar(f = ficha()) {
  render(<AjusteManual ficha={f} telefono="5500000003" abierto onAbierto={vi.fn()} onHecho={m.onHecho} />);
}
// Búsquedas por texto: getByRole recorre todo el panel de Radix y con la máquina cargada tarda segundos (ver claude-u03).
const boton = (texto: string) => screen.getByText(texto, { selector: "button, button *" }).closest("button") as HTMLButtonElement;
const elegir = (texto: string) => fireEvent.click(boton(texto));
const cantidad = (v: string) => fireEvent.change(screen.getByPlaceholderText(/Cantidad en pesos|Sellos \(1 a 1000\)/), { target: { value: v } });
const motivo = (v: string) => fireEvent.change(document.querySelector("textarea") as HTMLTextAreaElement, { target: { value: v } });
const continuar = () => boton("Continuar");
async function confirmar() {
  fireEvent.click(continuar());
  fireEvent.click((await screen.findByText("Sí, ajustar")).closest("button") as HTMLButtonElement);
}
function llenarSaldo(signo: "Sumar" | "Restar", monto: string, m_ = "Error en la caja") {
  elegir("Saldo"); elegir(signo); cantidad(monto); motivo(m_);
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("AjusteManual", () => {
  it("solo ofrece saldo y tarjetas activas; sin nada que ajustar lo dice", () => {
    montar();
    expect(boton("Saldo")).toBeInTheDocument();
    expect(boton("Café")).toBeInTheDocument();
    expect(screen.queryByText("Vieja")).toBeNull();
    cleanup();
    montar(ficha({ monedero: null, tarjetas: [] } as unknown as Partial<FichaCliente>));
    expect(screen.getByText("Este cliente no tiene saldo ni tarjetas activas para ajustar.")).toBeInTheDocument();
  });
  it("no deja continuar sin signo, con monto 0 o motivo de menos de 5 letras", () => {
    montar(); elegir("Saldo"); cantidad("10"); motivo("Error");
    expect(continuar()).toBeDisabled();
    elegir("Restar"); expect(continuar()).toBeEnabled();
    cantidad("0"); expect(continuar()).toBeDisabled();
    cantidad("10"); motivo("  Err  "); expect(continuar()).toBeDisabled();
  });
  it("B-18: con más de 2 decimales dice por qué no deja continuar; al corregir, el aviso se va", () => {
    montar(); llenarSaldo("Sumar", "1.999");
    expect(continuar()).toBeDisabled();
    expect(screen.getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(screen.getByPlaceholderText("Cantidad en pesos")).toHaveAttribute("aria-describedby", screen.getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar").id);
    cantidad("1,500");
    expect(screen.queryByText(/^Máximo 2 decimales/)).toBeNull();
    expect(continuar()).toBeEnabled();
  });
  it("restar saldo manda centavos negativos, confirma con el texto exacto y muestra el saldo nuevo", async () => {
    m.monedero.mockResolvedValue(ok({ aplicado: -1250, saldo_centavos: 3750 }));
    montar(); llenarSaldo("Restar", "12.50", "  Cobro doble en caja  ");
    fireEvent.click(continuar());
    expect(await screen.findByText("¿Restar $12.50 del saldo de Juan Pérez?")).toBeInTheDocument();
    fireEvent.click(boton("Sí, ajustar"));
    await screen.findByText("Saldo nuevo: $37.50");
    expect(m.monedero).toHaveBeenCalledWith(expect.objectContaining({ telefono: "5500000003", monto_centavos: -1250, motivo: "Cobro doble en caja" }));
    expect(m.onHecho).toHaveBeenCalledOnce();
  });
  it("sellos: de 1 a 1000, solo dígitos, y avisa si el backend topó el ajuste", async () => {
    m.sellos.mockResolvedValue(ok({ aplicado: 3, topado: true, aviso: "Se topó al máximo de la tarjeta.", tarjeta: { sellos_actuales: 10, sellos_requeridos: 10, fecha_vencimiento: null } }));
    montar(); elegir("Café"); elegir("Sumar");
    cantidad("12a345"); expect(screen.getByPlaceholderText("Sellos (1 a 1000)")).toHaveValue("1234");
    motivo("Promoción del día"); expect(continuar()).toBeDisabled();
    cantidad("5"); await confirmar();
    await screen.findByText("Listo: +3 sellos");
    expect(screen.getByText("Se topó al máximo de la tarjeta.")).toBeInTheDocument();
    expect(m.sellos).toHaveBeenCalledWith(expect.objectContaining({ tarjeta_digital_id: "t1", cantidad: 5 }));
  });
  it("reintento con los mismos datos usa la misma llave; si cambian los datos, una nueva", async () => {
    m.monedero.mockRejectedValue(new ApiError(0, { codigo: "sin_conexion" }));
    montar(); llenarSaldo("Sumar", "10");
    await confirmar(); await waitFor(() => expect(m.errorOperacion).toHaveBeenCalledTimes(1));
    await confirmar(); await waitFor(() => expect(m.errorOperacion).toHaveBeenCalledTimes(2));
    cantidad("11"); await confirmar(); await waitFor(() => expect(m.errorOperacion).toHaveBeenCalledTimes(3));
    const llaves = m.monedero.mock.calls.map((c) => c[0].idempotency_key);
    expect(llaves[0]).toBe(llaves[1]);
    expect(llaves[2]).not.toBe(llaves[1]);
  });
  it("tras un rechazo definitivo (4xx) usa llave nueva; si se canceló el TOTP, conserva la misma", async () => {
    m.monedero.mockRejectedValueOnce(new ApiError(403, { codigo: "totp_cancelado" }))
      .mockRejectedValueOnce(new ApiError(422, { codigo: "saldo_insuficiente" }))
      .mockResolvedValueOnce(ok({ aplicado: -1000, saldo_centavos: 0 }));
    montar(); llenarSaldo("Restar", "10");
    for (let i = 1; i <= 2; i++) { await confirmar(); await waitFor(() => expect(m.errorOperacion).toHaveBeenCalledTimes(i)); }
    await confirmar(); await screen.findByText("Saldo nuevo: $0.00");
    const llaves = m.monedero.mock.calls.map((c) => c[0].idempotency_key);
    expect(llaves[1]).toBe(llaves[0]);
    expect(llaves[2]).not.toBe(llaves[1]);
    expect(m.errorOperacion).toHaveBeenCalledWith(expect.any(ApiError), "monedero");
  });
});
