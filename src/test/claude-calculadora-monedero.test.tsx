import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalculadoraMonedero } from "@/components/negocio/calculadora-monedero";
import { ApiError } from "@/lib/api/client";

const m = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), api: m.api }));

type Cuerpo = { factor_cashback?: string; montos_centavos?: number[] };
const sim = (factor: number, montos = [10000, 50000]) => ({ factor_cashback: factor, ejemplos: montos.map((c) => ({ monto_compra_centavos: c, monedero_centavos: Math.round(c * factor / 100) })) });
const cuerpos = () => m.api.mock.calls.map((c) => (c[1] as { body: Cuerpo }).body);

beforeEach(() => {
  vi.clearAllMocks();
  m.api.mockImplementation(async (_p: string, { body }: { body: Cuerpo }) => sim(Number(body.factor_cashback ?? 5), body.montos_centavos));
});
afterEach(cleanup);

describe("CalculadoraMonedero", () => {
  it("espera a que dejen de escribir y muestra la tabla del backend", async () => {
    render(<CalculadoraMonedero factor="5" />);
    expect(screen.getByText("Calculando…")).toBeInTheDocument();
    expect(m.api).not.toHaveBeenCalled();
    await screen.findByText("Si tu cliente compra…", {}, { timeout: 5000 });
    expect(m.api).toHaveBeenCalledWith("/api/negocio/monedero/simulacion", { method: "POST", body: { factor_cashback: "5" } });
    expect(screen.getByText("$25.00")).toBeInTheDocument();
  });
  it("sin porcentaje escrito pide la simulación con el factor guardado (cuerpo vacío)", async () => {
    render(<CalculadoraMonedero factor={null} />);
    await screen.findByText("Si tu cliente compra…", {}, { timeout: 5000 });
    expect(cuerpos()).toEqual([{}]);
  });
  it("'Otro monto' agrega su fila con una segunda consulta", async () => {
    render(<CalculadoraMonedero factor="10" />);
    await screen.findByText("Si tu cliente compra…", {}, { timeout: 5000 });
    // P2 (careo del 09-dic, Gemini Y-01): la coma de miles se queda; las letras no.
    fireEvent.change(screen.getByLabelText("Otro monto (opcional)"), { target: { value: "1,2a34.5" } });
    expect(screen.getByLabelText("Otro monto (opcional)")).toHaveValue("1,234.5");
    await screen.findByText("$1,234.50", {}, { timeout: 5000 });
    expect(cuerpos()).toContainEqual({ factor_cashback: "10", montos_centavos: [123450] });
    expect(screen.getByText("$123.45")).toBeInTheDocument();
  });

  it("B-18: 'Otro monto' con más de 2 decimales lo dice y no consulta", async () => {
    render(<CalculadoraMonedero factor="10" />);
    await screen.findByText("Si tu cliente compra…", {}, { timeout: 5000 });
    const consultas = m.api.mock.calls.length;
    // P5 (careo del 09-dic, Claude Y-09): comprobar de verdad que no consulta, sin esperar a ciegas.
    vi.useFakeTimers();
    try {
      fireEvent.change(screen.getByLabelText("Otro monto (opcional)"), { target: { value: "123.4567" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      expect(m.api).toHaveBeenCalledTimes(consultas);
      expect(screen.getByText("Máximo 2 decimales, por ejemplo 250.50")).toHaveAttribute("role", "status");
      fireEvent.change(screen.getByLabelText("Otro monto (opcional)"), { target: { value: "123.45" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      expect(m.api).toHaveBeenCalledTimes(consultas + 2);
    } finally {
      vi.useRealTimers();
    }
  });
  it("descarta la respuesta vieja si el porcentaje cambió mientras llegaba", async () => {
    let soltarViejo: (() => void) | undefined;
    m.api.mockImplementation((_p: string, { body }: { body: Cuerpo }) => body.factor_cashback === "5"
      ? new Promise((r) => { soltarViejo = () => r(sim(5, [99900])); })
      : Promise.resolve(sim(Number(body.factor_cashback), [10000])));
    const vista = render(<CalculadoraMonedero factor="5" />);
    await waitFor(() => expect(soltarViejo).toBeDefined(), { timeout: 5000 });
    vista.rerender(<CalculadoraMonedero factor="8" />);
    await screen.findByText("$8.00", {}, { timeout: 5000 });
    await act(async () => { soltarViejo?.(); });
    expect(screen.queryByText("$999.00")).toBeNull();
    expect(screen.getByText("$8.00")).toBeInTheDocument();
  });
  it("sin configuración pide escribir un porcentaje; otro error, aviso genérico", async () => {
    m.api.mockRejectedValue(new ApiError(422, { codigo: "sin_configuracion" }));
    render(<CalculadoraMonedero factor={null} />);
    await screen.findByText("Escribe un porcentaje para ver ejemplos.", {}, { timeout: 5000 });
    cleanup();
    m.api.mockRejectedValue(new ApiError(500, {}));
    render(<CalculadoraMonedero factor="5" />);
    await screen.findByText("No pudimos calcular los ejemplos.", {}, { timeout: 5000 });
  });
});
