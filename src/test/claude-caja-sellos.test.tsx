import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CajaProvider, type CajaCtx } from "@/components/caja/caja-contexto";
import { PasoAcumular } from "@/components/caja/paso-operacion";
import { ApiError } from "@/lib/api/client";
import type { ClienteCaja, ConfiguracionNegocio } from "@/lib/api/caja";

// Caja → acumular sellos (huecos de cobertura del 2026-12-08): qué se manda por cantidad y por monto, el PIN de
// acumulación, el comprobante de una tarjeta completada y el módulo en retiro (recarga la configuración).
const m = vi.hoisted(() => ({ sellos: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/api/caja", async (o) => ({ ...await o<typeof import("@/lib/api/caja")>(), acumularSellos: m.sellos }));
vi.mock("sonner", () => ({ toast: { error: m.error, success: vi.fn(), info: vi.fn() } }));

const mediaOriginal = window.matchMedia;
type Tarjeta = NonNullable<ClienteCaja["tarjetas"]>[number];
const tarjeta = (extra: Partial<Tarjeta> = {}): Tarjeta => ({
  tarjeta_digital_id: "t1", nombre: "Café", tipo_sello: "por_transaccion", premio_texto: "Café gratis", premio_por_canjear: null, activa: true, acumula: true,
  sellos_actuales: 3, sellos_requeridos: 10, remanente_centavos: 0, completas_por_canjear: 0, fecha_vencimiento: null, ...extra,
} as Tarjeta);
const ficha = (t: Tarjeta, codigo = false): ClienteCaja => ({
  cliente: { persona_id: "ana", nombre: "Ana", apellido_paterno: null, cuenta_activada: true, requiere_codigo_acumulacion: codigo, puede_canjear: true, correo: { estado: "confirmado", enmascarado: null } },
  tarjetas: [t],
});
const cfg = (tipo: string): ConfiguracionNegocio => ({
  negocio: { negocio_id: "n", nombre_comercial: "Café Luna", logo_url: null, moneda: "MXN", pin_pos_configurado: true, membresia_estado: "activa" },
  modulos: ["tarjetas_sellos"], modulos_en_retiro: [], monedero: null,
  tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", tipo_sello: tipo, sellos_requeridos: 10, valor_por_sello_centavos: tipo === "por_monto" ? 5000 : null, premio_texto: "Café gratis", vigencia_dias: null, activa: true, creado_en: "2026-01-01" }],
} as unknown as ConfiguracionNegocio);
const recargarConfig = vi.fn();
function montar(t: Tarjeta, { codigo = false, hecho = vi.fn<(c: Parameters<Parameters<typeof PasoAcumular>[0]["onHecho"]>[0]) => void>() }: { codigo?: boolean; hecho?: ReturnType<typeof vi.fn<(c: Parameters<Parameters<typeof PasoAcumular>[0]["onHecho"]>[0]) => void>> } = {}) {
  const ctx: CajaCtx = { config: cfg(t.tipo_sello), moneda: "MXN", zona: "America/Mexico_City", rol: "empleado", ejecutar: (fn) => fn(), recargarConfig };
  const envolver = (children: ReactNode) => <CajaProvider valor={ctx}>{children}</CajaProvider>;
  render(envolver(<PasoAcumular telefono="5512345678" ficha={ficha(t, codigo)} onVolver={vi.fn()} onHecho={hecho} />));
  return hecho;
}
const acumular = async () => {
  fireEvent.click(screen.getByRole("button", { name: /Acumular/ }));
  const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
  fireEvent.click(within(d).getByText("Sí, acumular"));
};
const resultado = (extra: Record<string, unknown> = {}) => ({
  resultado: "ok", duplicado: false, sellos_agregados: 1, tarjetas_completadas: [], cliente_sin_app_activada: false,
  tarjeta: { sellos_actuales: 4, sellos_requeridos: 10, remanente_centavos: 0, fecha_vencimiento: null }, ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  window.matchMedia = vi.fn((q: string) => ({ ...mediaOriginal(q), matches: true }));
  m.sellos.mockResolvedValue(resultado());
});
afterEach(() => { cleanup(); window.matchMedia = mediaOriginal; });

describe("Caja → acumular sellos", () => {
  it("por cantidad: manda la cantidad elegida (sin monto) con llave de idempotencia y el comprobante dice cuántos", async () => {
    m.sellos.mockResolvedValue(resultado({ sellos_agregados: 3, tarjeta: { sellos_actuales: 6, sellos_requeridos: 10, remanente_centavos: 0, fecha_vencimiento: null } }));
    const hecho = montar(tarjeta());
    fireEvent.click(screen.getByLabelText("Un sello más"));
    fireEvent.click(screen.getByLabelText("Un sello más"));
    expect(screen.getByText("3")).toBeInTheDocument();
    await acumular();
    await waitFor(() => expect(m.sellos).toHaveBeenCalledTimes(1), { timeout: 5000 });
    const body = m.sellos.mock.calls[0]?.[0];
    expect(body).toMatchObject({ telefono: "+525512345678", tarjeta_digital_id: "t1", cantidad: 3 });
    expect(body).not.toHaveProperty("monto_compra_centavos");
    expect(body).not.toHaveProperty("codigo_acumulacion");
    expect(typeof body.idempotency_key).toBe("string");
    await waitFor(() => expect(hecho).toHaveBeenCalled(), { timeout: 5000 });
    expect(hecho.mock.calls[0]?.[0]).toMatchObject({ titulo: "+3 sellos", lineas: ["Café: 6/10"] });
  });

  it("'Un sello menos' nunca baja de 1", () => {
    montar(tarjeta());
    fireEvent.click(screen.getByLabelText("Un sello menos"));
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("por monto: manda el monto en centavos (sin cantidad); el campo corta a 2 decimales", async () => {
    montar(tarjeta({ tipo_sello: "por_monto" }));
    expect(screen.getByRole("button", { name: /Acumular/ })).toBeDisabled();
    const total = screen.getByLabelText("Total de la compra");
    fireEvent.change(total, { target: { value: "150.509" } });
    expect(total).toHaveValue("150.50");
    await acumular();
    await waitFor(() => expect(m.sellos).toHaveBeenCalledTimes(1), { timeout: 5000 });
    const body = m.sellos.mock.calls[0]?.[0];
    expect(body).toMatchObject({ tarjeta_digital_id: "t1", monto_compra_centavos: 15_050 });
    expect(body).not.toHaveProperty("cantidad");
  });

  it("tarjeta completada: el comprobante dice el premio", async () => {
    m.sellos.mockResolvedValue(resultado({ tarjetas_completadas: [{ cliente_tarjeta_id: "c1", premio_texto: "Café gratis" }] }));
    const hecho = montar(tarjeta({ sellos_actuales: 9 }));
    await acumular();
    await waitFor(() => expect(hecho).toHaveBeenCalled(), { timeout: 5000 });
    expect(hecho.mock.calls[0]?.[0].titulo).toBe("¡Completó su tarjeta! Ganó: Café gratis");
  });

  it("con PIN de acumulación: no deja acumular sin los 4 dígitos y los manda", async () => {
    montar(tarjeta(), { codigo: true });
    expect(screen.getByRole("button", { name: /Acumular/ })).toBeDisabled();
    for (const key of "4821") fireEvent.keyDown(window, { key });
    await waitFor(() => expect(screen.getByRole("button", { name: /Acumular/ })).toBeEnabled(), { timeout: 5000 });
    await acumular();
    await waitFor(() => expect(m.sellos).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(m.sellos.mock.calls[0]?.[0]).toMatchObject({ codigo_acumulacion: "4821", cantidad: 1 });
  });

  it("módulo en retiro: recarga la configuración, avisa y no da comprobante", async () => {
    m.sellos.mockRejectedValue(new ApiError(409, { codigo: "modulo_en_retiro" }));
    const hecho = montar(tarjeta());
    await acumular();
    await waitFor(() => expect(recargarConfig).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(m.error).toHaveBeenCalled();
    expect(hecho).not.toHaveBeenCalled();
  });

  it("otro error no recarga la configuración", async () => {
    m.sellos.mockRejectedValue(new ApiError(422, { codigo: "codigo_incorrecto" }));
    montar(tarjeta());
    await acumular();
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    expect(recargarConfig).not.toHaveBeenCalled();
  });
});
