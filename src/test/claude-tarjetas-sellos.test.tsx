import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TarjetasSellos } from "@/components/negocio/tarjetas-sellos";
import { ApiError } from "@/lib/api/client";
import type { ConfiguracionNegocio } from "@/lib/api/caja";

// Negocio → Tarjetas de sellos: límites del formulario (iguales al DTO del backend), lo que se manda y el límite del plan.
const m = vi.hoisted(() => ({ crear: vi.fn(), editar: vi.fn(), activar: vi.fn(), actualizar: vi.fn(), errorOperacion: vi.fn() }));
vi.mock("@/lib/api/marketing", async (o) => ({ ...await o<typeof import("@/lib/api/marketing")>(), crearTarjeta: m.crear, editarTarjeta: m.editar, activarTarjeta: m.activar }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), errorOperacion: m.errorOperacion }));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => () => {} }));
vi.mock("@/components/negocio/comun", () => ({ useConfigNegocio: () => ({ actualizar: m.actualizar }) }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const tarjeta = (extra = {}) => ({ tarjeta_digital_id: "t1", nombre: "Café", tipo_sello: "por_transaccion", sellos_requeridos: 10, valor_por_sello_centavos: null, premio_texto: "1 café", vigencia_dias: 180, activa: true, ...extra });
const cfg = (extra: { tarjetas?: unknown[]; limite?: number; retiro?: boolean } = {}) => ({
  negocio: { limite_tarjetas_activas: extra.limite ?? 3 }, modulos: ["tarjetas_sellos"], modulos_en_retiro: extra.retiro ? ["tarjetas_sellos"] : [], tarjetas: extra.tarjetas ?? [],
}) as unknown as ConfiguracionNegocio;
const boton = (texto: string | RegExp) => screen.getByText(texto, { selector: "button, button *" }).closest("button") as HTMLButtonElement;
const escribir = (id: string, v: string) => fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value: v } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Tarjetas de sellos", () => {
  it("en el límite del plan no deja crear; en retiro ni siquiera ofrece crear", () => {
    render(<TarjetasSellos cfg={cfg({ tarjetas: [tarjeta()], limite: 1 })} />);
    expect(screen.getByText("Activas: 1 de 1")).toBeInTheDocument();
    expect(boton(/Nueva tarjeta/)).toBeDisabled();
    cleanup();
    render(<TarjetasSellos cfg={cfg({ retiro: true })} />);
    expect(screen.queryByText(/Nueva tarjeta/)).toBeNull();
  });
  it("valida como el backend: sellos 1–100, vigencia 1–120 meses, por monto exige el monto", async () => {
    render(<TarjetasSellos cfg={cfg()} />);
    fireEvent.click(boton(/Nueva tarjeta/));
    await screen.findByText("Crear tarjeta", {}, { timeout: 5000 });
    escribir("t-nombre", "Café"); escribir("t-premio", "1 café");
    escribir("t-sellos", "0"); expect(screen.getByText("Los sellos para el premio van de 1 a 100.")).toBeInTheDocument();
    escribir("t-sellos", "101"); expect(screen.getByText("Los sellos para el premio van de 1 a 100.")).toBeInTheDocument();
    escribir("t-sellos", "10"); escribir("t-meses", "121");
    expect(screen.getByText("La vigencia va de 1 a 120 meses (vacío = no vence).")).toBeInTheDocument();
    escribir("t-meses", "");
    fireEvent.click(boton("Uno por cada $…"));
    expect(screen.getByText("Escribe cada cuánto dinero se da un sello (mayor que $0).")).toBeInTheDocument();
    expect(boton("Crear tarjeta")).toBeDisabled();
    escribir("t-monto", "150");
    expect(boton("Crear tarjeta")).toBeEnabled();
  });

  it("B-18: el monto por sello con más de 2 decimales se explica junto al campo", async () => {
    render(<TarjetasSellos cfg={cfg()} />);
    fireEvent.click(boton(/Nueva tarjeta/));
    await screen.findByText("Crear tarjeta", {}, { timeout: 5000 });
    escribir("t-nombre", "Café"); escribir("t-premio", "1 café"); escribir("t-sellos", "10");
    fireEvent.click(boton("Uno por cada $…"));
    escribir("t-monto", "99.999");
    expect(screen.getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(boton("Crear tarjeta")).toBeDisabled();
  });

  it("P2 (careo del 09-dic, Gemini Y-01): el monto por sello acepta la coma de miles que pide el aviso", async () => {
    render(<TarjetasSellos cfg={cfg()} />);
    fireEvent.click(boton(/Nueva tarjeta/));
    await screen.findByText("Crear tarjeta", {}, { timeout: 5000 });
    escribir("t-nombre", "Café"); escribir("t-premio", "1 café"); escribir("t-sellos", "10");
    fireEvent.click(boton("Uno por cada $…"));
    escribir("t-monto", "$1,500.50");
    expect(document.getElementById("t-monto")).toHaveValue("1,500.50");
    expect(boton("Crear tarjeta")).toBeEnabled();
  });
  it("crear manda meses × 30 días y el tipo; la confirmación resume la regla", async () => {
    m.crear.mockResolvedValue(tarjeta({ tarjeta_digital_id: "t9", nombre: "Corte" }));
    render(<TarjetasSellos cfg={cfg()} />);
    fireEvent.click(boton(/Nueva tarjeta/));
    await screen.findByText("Crear tarjeta", {}, { timeout: 5000 });
    escribir("t-nombre", "  Corte "); escribir("t-premio", "1 corte gratis"); escribir("t-sellos", "5"); escribir("t-meses", "6");
    fireEvent.click(boton("Crear tarjeta"));
    await screen.findByText("Corte: 5 sellos → 1 corte gratis. 1 sello por visita. Vence a los 6 meses.", {}, { timeout: 5000 });
    fireEvent.click(boton("Sí, crear"));
    await waitFor(() => expect(m.crear).toHaveBeenCalledWith({ nombre: "Corte", sellos_requeridos: 5, valor_por_sello_centavos: null, premio_texto: "1 corte gratis", vigencia_dias: 180, tipo_sello: "por_transaccion" }), { timeout: 5000 });
    expect(m.actualizar).toHaveBeenCalledOnce();
  });
  it("editar carga la vigencia en meses, no deja cambiar el tipo y no manda tipo_sello", async () => {
    m.editar.mockResolvedValue(tarjeta({ premio_texto: "2 cafés" }));
    render(<TarjetasSellos cfg={cfg({ tarjetas: [tarjeta()] })} />);
    fireEvent.click(boton("Editar"));
    await screen.findByText("Guardar cambios", {}, { timeout: 5000 });
    expect(document.getElementById("t-meses")).toHaveValue("6");
    expect(boton("Uno por cada $…")).toBeDisabled();
    escribir("t-premio", "2 cafés");
    fireEvent.click(boton("Guardar cambios"));
    fireEvent.click(await screen.findByText("Sí, guardar", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.editar).toHaveBeenCalledWith("t1", { nombre: "Café", sellos_requeridos: 10, valor_por_sello_centavos: null, premio_texto: "2 cafés", vigencia_dias: 180 }), { timeout: 5000 });
  });
  it("límite de tarjetas del plan al crear: avisa con el número del plan", async () => {
    m.crear.mockRejectedValue(new ApiError(409, { codigo: "limite_tarjetas" }));
    render(<TarjetasSellos cfg={cfg({ limite: 2 })} />);
    fireEvent.click(boton(/Nueva tarjeta/));
    await screen.findByText("Crear tarjeta", {}, { timeout: 5000 });
    escribir("t-nombre", "Corte"); escribir("t-premio", "1 corte"); escribir("t-sellos", "5");
    fireEvent.click(boton("Crear tarjeta"));
    fireEvent.click(await screen.findByText("Sí, crear", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.errorOperacion).toHaveBeenCalledWith(expect.any(ApiError), undefined,
      expect.objectContaining({ limite_tarjetas: expect.stringContaining("límite de 2 tarjetas activas") })), { timeout: 5000 });
    expect(m.actualizar).not.toHaveBeenCalled();
  });
});
