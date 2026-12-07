import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/negocio.monedero";

// Cashback del dueño: el porcentaje se guarda como factor en texto ("5" % → "0.05") y la vigencia en días
// (meses × 30; vacío = no vence). Fuera de 0–100 % no se manda. El factor guardado se muestra como porcentaje.
const m = vi.hoisted(() => ({ guardar: vi.fn(), asistente: vi.fn(), error: vi.fn(), toastOk: vi.fn(), toastError: vi.fn(), cfg: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/components/negocio/comun", async (o) => ({
  ...await o<typeof import("@/components/negocio/comun")>(),
  SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</>,
  ConConfig: ({ children }: { children: (c: unknown) => ReactNode }) => <>{children(m.cfg)}</>,
  mostrarError: m.error,
}));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => m.asistente }));
vi.mock("@/components/negocio/calculadora-monedero", () => ({ CalculadoraMonedero: ({ factor }: { factor: string | null }) => <p>calculadora {factor ?? "sin factor"}</p> }));
vi.mock("@/components/negocio/tarjetas-sellos", () => ({ TarjetasSellos: () => null }));
vi.mock("@/lib/api/dueno", async (o) => ({ ...await o<typeof import("@/lib/api/dueno")>(), actualizarMonedero: m.guardar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const pinta = () => render(<QueryClientProvider client={new QueryClient()}><Pantalla /></QueryClientProvider>);
const escribe = (etiqueta: RegExp, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

beforeEach(() => {
  vi.clearAllMocks();
  m.cfg = { modulos: ["monedero"], monedero: { factor_cashback: 0.05, vigencia_dias: 90 } };
  m.guardar.mockResolvedValue({ advertencias: [] });
});
afterEach(cleanup);

describe("Cashback del dueño", () => {
  it("muestra el factor guardado como porcentaje y la vigencia en meses; la calculadora usa ese factor", () => {
    pinta();
    expect(screen.getByText("5%")).toBeInTheDocument();
    expect(screen.getByText("3 meses")).toBeInTheDocument();
    expect(screen.getByText("calculadora 0.05")).toBeInTheDocument();
  });

  it("factores con decimales se muestran sin ruido de redondeo", () => {
    m.cfg = { modulos: ["monedero"], monedero: { factor_cashback: 0.033333, vigencia_dias: null } };
    pinta();
    expect(screen.getByText("3.333%")).toBeInTheDocument();
    expect(screen.getByText("No vence")).toBeInTheDocument();
  });

  it("guarda el porcentaje como factor y los meses como días; avisa las sugerencias del servidor", async () => {
    m.guardar.mockResolvedValue({ advertencias: ["Un cashback alto reduce tu margen."] });
    pinta();
    fireEvent.click(screen.getByText("Editar"));
    escribe(/Porcentaje de cashback/, "12.5%");
    expect(screen.getByText("calculadora 0.125")).toBeInTheDocument();
    escribe(/Vigencia del saldo/, "6 meses");
    fireEvent.click(screen.getByText("Guardar cashback"));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith({ factor_cashback: "0.125", vigencia_dias: 180 }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Cashback guardado");
    expect(m.asistente).toHaveBeenCalled();
    expect(await screen.findByText("Sugerencia: Un cashback alto reduce tu margen.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("12.5%")).toBeInTheDocument();
  });

  it("vigencia vacía = no vence (null)", async () => {
    pinta();
    fireEvent.click(screen.getByText("Editar"));
    escribe(/Vigencia del saldo/, "");
    fireEvent.click(screen.getByText("Guardar cashback"));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith({ factor_cashback: "0.05", vigencia_dias: null }), { timeout: 5000 });
  });

  it.each([["0"], ["100.5"], ["5.5.5"]])("porcentaje %j: avisa y no manda nada", async (pct) => {
    pinta();
    fireEvent.click(screen.getByText("Editar"));
    escribe(/Porcentaje de cashback/, pct);
    fireEvent.click(screen.getByText("Guardar cashback"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Escribe un porcentaje de cashback entre 0 y 100."));
    expect(m.guardar).not.toHaveBeenCalled();
  });

  it("si el servidor rechaza el factor lo explica y sigue editando", async () => {
    m.guardar.mockRejectedValue(new Error("400"));
    pinta();
    fireEvent.click(screen.getByText("Editar"));
    escribe(/Porcentaje de cashback/, "7");
    fireEvent.click(screen.getByText("Guardar cashback"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith(expect.any(Error), { factor_invalido: "El porcentaje de cashback no es válido." }), { timeout: 5000 });
    expect(screen.getByLabelText(/Porcentaje de cashback/)).toBeInTheDocument();
  });

  it("sin el módulo lo dice", () => {
    m.cfg = { modulos: ["tarjetas_sellos"], monedero: null };
    pinta();
    expect(screen.getByText("Tu negocio no tiene activado el monedero.")).toBeInTheDocument();
  });
});
