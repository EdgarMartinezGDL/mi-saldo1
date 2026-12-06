import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CajaProvider, type CajaCtx } from "@/components/caja/caja-contexto";
import { PasoCanjear } from "@/components/caja/paso-operacion";
import { ApiError } from "@/lib/api/client";
import type { ClienteCaja } from "@/lib/api/caja";

// Envío del canje en la Caja (saldo y premio): qué se manda, la llave de idempotencia y qué pasa si falla.
const m = vi.hoisted(() => ({ canjeSaldo: vi.fn(), canjePremio: vi.fn(), avisar: vi.fn(), hecho: vi.fn() }));
vi.mock("@/lib/api/caja", async (o) => ({ ...await o<typeof import("@/lib/api/caja")>(), canjearMonedero: m.canjeSaldo, canjearPremio: m.canjePremio }));
vi.mock("@/components/caja/caja-contexto", async (o) => ({ ...await o<typeof import("@/components/caja/caja-contexto")>(), avisarError: m.avisar }));

const mediaOriginal = window.matchMedia;
const cliente = { persona_id: "diego", nombre: "Diego", apellido_paterno: "Luna", cuenta_activada: true, requiere_codigo_acumulacion: false, puede_canjear: true, correo: { estado: "confirmado", enmascarado: null } };
const conSaldo = { cliente, monedero: { saldo_centavos: 5000, fecha_vencimiento: null, acumula: true } } as unknown as ClienteCaja;
const conPremio = { cliente, monedero: { saldo_centavos: 0, fecha_vencimiento: null, acumula: true },
  tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", premio_texto: "Café gratis", premio_por_canjear: "Café americano", completas_por_canjear: 2, activa: true }] } as unknown as ClienteCaja;
const ctx = { moneda: "MXN", zona: "America/Mexico_City", rol: "empleado", ejecutar: (fn: () => unknown) => fn(), recargarConfig: () => {} } as unknown as CajaCtx;

function montar(ficha: ClienteCaja) {
  render(<CajaProvider valor={ctx}><PasoCanjear telefono="5512345678" ficha={ficha} onVolver={() => {}} onHecho={m.hecho} /></CajaProvider>);
}
const tecla = (key: string) => fireEvent.keyDown(window, { key });
const escribir = (v: string) => { for (const k of v) tecla(k); };
const boton = (texto: string) => screen.getByText(texto, { selector: "button, button *" }).closest("button") as HTMLButtonElement;
/** Sin mouse: monto (si aplica) → Enter → PIN de 4 → Enter abre la confirmación → "Sí, canjear". */
async function canjear(monto: string | null, pin = "4821") {
  if (monto !== null) { const campo = screen.getByLabelText("Saldo a usar"); fireEvent.change(campo, { target: { value: monto } }); campo.focus(); fireEvent.keyDown(campo, { key: "Enter" }); }
  escribir(pin); tecla("Enter");
  // Claude (2026-12-06): la confirmación puede tardar en montarse con la máquina cargada (fallaba 1 de cada 3).
  fireEvent.click((await screen.findByText("Sí, canjear", { selector: "button, button *" }, { timeout: 10000 })).closest("button") as HTMLButtonElement);
  await waitFor(() => expect(screen.queryByText("Sí, canjear")).toBeNull(), { timeout: 10000 });
}

beforeEach(() => { vi.clearAllMocks(); window.matchMedia = vi.fn((q: string) => ({ ...mediaOriginal(q), matches: false })); });
afterEach(() => { cleanup(); window.matchMedia = mediaOriginal; });

describe("Caja: canjear saldo", () => {
  it("manda teléfono E.164, PIN de canje y centavos; muestra lo canjeado y el saldo restante", async () => {
    m.canjeSaldo.mockResolvedValue({ monto_canjeado_centavos: 2050, saldo_centavos: 2950 });
    montar(conSaldo); await canjear("20.50");
    await waitFor(() => expect(m.hecho).toHaveBeenCalledWith({ titulo: "Canjeó $20.50", lineas: ["Saldo restante: $29.50", "Descuenta ese monto del cobro."] }), { timeout: 5000 });
    expect(m.canjeSaldo).toHaveBeenCalledWith(expect.objectContaining({ telefono: "+525512345678", codigo_canje: "4821", monto_centavos: 2050, idempotency_key: expect.any(String) }));
  });
  it("no deja pasar de lo que tiene; 'Todo' pone el saldo completo", () => {
    montar(conSaldo);
    fireEvent.change(screen.getByLabelText("Saldo a usar"), { target: { value: "50.01" } });
    expect(screen.getByText("Solo tiene $50.00.")).toBeInTheDocument();
    escribir("4821");
    expect(boton("Canjear")).toBeDisabled();
    fireEvent.click(boton("Todo"));
    expect(screen.getByLabelText("Saldo a usar")).toHaveValue("50.00");
  });
  it("sin red reintenta con la misma llave; con datos distintos, otra", async () => {
    m.canjeSaldo.mockRejectedValue(new ApiError(0, { codigo: "sin_conexion" }));
    montar(conSaldo);
    await canjear("10"); await waitFor(() => expect(m.avisar).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(screen.getByLabelText("Saldo a usar")).toHaveValue("10");
    await canjear(null); await waitFor(() => expect(m.avisar).toHaveBeenCalledTimes(2), { timeout: 5000 });
    await canjear("11"); await waitFor(() => expect(m.avisar).toHaveBeenCalledTimes(3), { timeout: 5000 });
    const llaves = m.canjeSaldo.mock.calls.map((c) => c[0].idempotency_key);
    expect(llaves[1]).toBe(llaves[0]);
    expect(llaves[2]).not.toBe(llaves[1]);
  });
  it("saldo insuficiente (otra caja lo usó): ajusta el monto a lo disponible y borra el PIN", async () => {
    m.canjeSaldo.mockRejectedValue(new ApiError(422, { codigo: "saldo_insuficiente", saldo_centavos: 1200 }));
    montar(conSaldo); await canjear("40");
    await waitFor(() => expect(m.avisar).toHaveBeenCalledWith(expect.any(ApiError), "MXN"), { timeout: 5000 });
    expect(screen.getByLabelText("Saldo a usar")).toHaveValue("12.00");
    expect(m.hecho).not.toHaveBeenCalled();
    expect(boton("Canjear")).toBeDisabled(); // el PIN se borró: hay que pedirlo otra vez
  });
});

describe("Caja: canjear premio", () => {
  it("manda la tarjeta y el PIN; muestra qué entregar y cuántos quedan", async () => {
    m.canjePremio.mockResolvedValue({ premio_texto: "Café americano", tarjetas_completas_restantes: 1 });
    montar(conPremio);
    expect(screen.getByText("Café americano", { selector: "span" })).toBeInTheDocument();
    await canjear(null, "9137");
    await waitFor(() => expect(m.hecho).toHaveBeenCalledWith({ titulo: "Entregar: Café americano", lineas: ["Premios restantes de esta tarjeta: 1"] }), { timeout: 5000 });
    expect(m.canjePremio).toHaveBeenCalledWith(expect.objectContaining({ telefono: "+525512345678", codigo_canje: "9137", tarjeta_digital_id: "t1" }));
    expect(m.canjeSaldo).not.toHaveBeenCalled();
  });
});
