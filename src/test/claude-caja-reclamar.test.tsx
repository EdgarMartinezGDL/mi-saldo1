import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CajaProvider, type CajaCtx } from "@/components/caja/caja-contexto";
import { PasoReclamar } from "@/components/caja/paso-reclamar";
import type { ClienteCaja } from "@/lib/api/caja";

// "Compra no registrada" desde la Caja: fechas en la zona del negocio (igual que el backend) y lo que se manda.
const m = vi.hoisted(() => ({ documentar: vi.fn(), hecho: vi.fn() }));
vi.mock("@/components/caja/caja-extra", async (o) => ({ ...await o<typeof import("@/components/caja/caja-extra")>(), documentarReclamacion: m.documentar }));

const ficha = { cliente: { persona_id: "p", nombre: "Diego", apellido_paterno: null, cuenta_activada: true, requiere_codigo_acumulacion: false, puede_canjear: true },
  monedero: { saldo_centavos: 0, fecha_vencimiento: null, acumula: true },
  tarjetas: [{ tarjeta_digital_id: "11111111-1111-4111-8111-111111111111", nombre: "Café", activa: true }, { tarjeta_digital_id: "x", nombre: "Vieja", activa: false }] } as unknown as ClienteCaja;
const ctx = (modulos: string[]) => ({ config: { modulos }, moneda: "MXN", zona: "America/Mexico_City", rol: "empleado", ejecutar: (fn: () => unknown) => fn(), recargarConfig: () => {} }) as unknown as CajaCtx;
const montar = (modulos = ["monedero", "tarjetas_sellos"]) =>
  render(<CajaProvider valor={ctx(modulos)}><PasoReclamar telefono="5512345678" ficha={ficha} onVolver={() => {}} onHecho={m.hecho} /></CajaProvider>);
const boton = (texto: string | RegExp) => screen.getByText(texto, { selector: "button, button *" }).closest("button") as HTMLButtonElement;
const cambiar = (id: string, valor: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value: valor } });

beforeEach(() => {
  vi.clearAllMocks();
  // 5-dic a las 23:30 en México = 6-dic 05:30 UTC: "hoy" es el 5 en el negocio.
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-06T05:30:00Z"));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Caja: compra no registrada", () => {
  it("la fecha va de hace 30 días a hoy, en la zona del negocio (no UTC)", () => {
    montar();
    const fecha = document.getElementById("rec-fecha") as HTMLInputElement;
    expect(fecha.value).toBe("2026-12-05");
    expect(fecha.max).toBe("2026-12-05");
    expect(fecha.min).toBe("2026-11-05");
  });
  it("solo ofrece saldo si el negocio lo tiene y tarjetas activas", () => {
    montar(["tarjetas_sellos"]);
    expect(screen.queryByText("Saldo", { selector: "button" })).toBeNull();
    expect(boton("Café")).toBeInTheDocument();
    expect(screen.queryByText("Vieja")).toBeNull();
  });
  it("exige cantidad, fecha en rango y descripción de 10+ letras", () => {
    montar();
    cambiar("rec-cant", "35.5"); cambiar("rec-desc", "Faltó");
    expect(boton(/^Reportar/)).toBeDisabled();
    cambiar("rec-desc", "Pagó 35.50 y no se registró");
    expect(boton(/^Reportar/)).toBeEnabled();
    cambiar("rec-fecha", "2026-11-04"); expect(boton(/^Reportar/)).toBeDisabled();
    cambiar("rec-fecha", "2026-12-06"); expect(boton(/^Reportar/)).toBeDisabled();
    cambiar("rec-fecha", "2026-11-05"); expect(boton(/^Reportar/)).toBeEnabled();
  });
  it("sellos: manda la tarjeta, la cantidad, el ticket recortado y una llave", async () => {
    m.documentar.mockResolvedValue({ reclamacion: { folio: "R-0042" } });
    montar();
    fireEvent.click(boton("Café"));
    cambiar("rec-cant", "3"); cambiar("rec-desc", "  Compró 3 cafés sin sellos  "); cambiar("rec-ticket", "  T-77 ");
    fireEvent.click(boton(/^Reportar/));
    expect(await screen.findByText("¿Reportar 3 sellos sin registrar?")).toBeInTheDocument();
    fireEvent.click(boton("Sí, reportar"));
    await waitFor(() => expect(m.hecho).toHaveBeenCalledWith({ titulo: "Reclamación R-0042 registrada", lineas: ["El negocio la revisará y te avisará por WhatsApp."] }), { timeout: 5000 });
    expect(m.documentar).toHaveBeenCalledWith({
      telefono: "+525512345678", modulo: "tarjetas_sellos", tarjeta_digital_id: "11111111-1111-4111-8111-111111111111", cantidad_reclamada: 3,
      fecha_compra: "2026-12-05", descripcion: "Compró 3 cafés sin sellos", referencia_ticket: "T-77", idempotency_key: expect.any(String),
    });
  });
});
