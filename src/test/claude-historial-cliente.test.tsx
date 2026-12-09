import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Movimiento } from "@/lib/api/cliente";
import { Route } from "@/routes/historial";

// Historial del cliente (hueco de cobertura del 2026-12-08): cómo lee cada movimiento de su dinero y sellos,
// el filtro (una respuesta vieja no pinta), "Cargar más" y el error.
const m = vi.hoisted(() => ({ movimientos: vi.fn(), toastError: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/api/cliente", () => ({ movimientos: m.movimientos }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ conectado: true, sesion: { contexto: { rol: "cliente", negocio_id: "negocio" } } }) }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));
vi.mock("@/lib/use-recarga-visible", () => ({ useRecargaVisible: () => {} }));

const mov = (id: string, campos: Partial<Movimiento>): Movimiento =>
  ({ movimiento_id: id, fecha: "2026-12-01T18:00:00Z", modulo: "monedero", tipo: "acumulacion", ...campos }) as Movimiento;
const Pagina = (Route as unknown as { options: { component: ComponentType } }).options.component;
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Historial del cliente: textos", () => {
  it.each([
    [{ monto_centavos: 1500, monto_compra_centavos: 15_000 }, "Ganaste $15.00 (compra de $150.00)"],
    [{ monto_centavos: 1500 }, "Ganaste $15.00"],
    [{ modulo: "tarjetas_sellos", cantidad: 2, tarjeta: "Café" }, "+2 sellos en Café"],
    [{ modulo: "tarjetas_sellos", cantidad: 1 }, "+1 sello en tu tarjeta"],
    [{ modulo: "tarjetas_sellos", cantidad: 0, monto_compra_centavos: 2000 }, "Compra registrada: suma hacia tu siguiente sello"],
    [{ tipo: "canje", monto_centavos: -5000 }, "Usaste $50.00"],
    [{ tipo: "canje", modulo: "tarjetas_sellos", tarjeta: "Café" }, "Canjeaste un premio de Café"],
    [{ tipo: "canje", modulo: "tarjetas_sellos" }, "Canjeaste un premio"],
    [{ tipo: "ajuste_manual", monto_centavos: 1000, motivo: "Compra no registrada" }, "Ajuste del negocio: Compra no registrada"],
    [{ tipo: "referido", monto_centavos: 2000 }, "Premio por recomendar a alguien"],
  ] satisfies [Partial<Movimiento>, string][])("movimiento %#: %s", async (campos, esperado) => {
    m.movimientos.mockResolvedValue({ movimientos: [mov("a", campos)], siguiente: null });
    render(<Pagina />);
    expect(await screen.findByText(esperado, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe("Historial del cliente: carga", () => {
  it("al cambiar a 'Saldo' pide solo monedero y la respuesta vieja de 'Todo' no pinta", async () => {
    let soltarTodo: (() => void) | undefined;
    m.movimientos.mockImplementation((p: { modulo?: string }) => p.modulo === "monedero"
      ? Promise.resolve({ movimientos: [mov("n", { monto_centavos: 700 })], siguiente: null })
      : new Promise((r) => { soltarTodo = () => r({ movimientos: [mov("v", { tipo: "referido" })], siguiente: null }); }));
    render(<Pagina />);
    await vi.waitFor(() => expect(soltarTodo).toBeDefined(), { timeout: 5000 });
    fireEvent.click(screen.getByText("Saldo", { selector: "button" }));
    await screen.findByText("Ganaste $7.00", {}, { timeout: 5000 });
    expect(m.movimientos).toHaveBeenLastCalledWith({ modulo: "monedero", cursor: null });
    await act(async () => { soltarTodo?.(); });
    expect(screen.queryByText("Premio por recomendar a alguien")).toBeNull();
  });

  it("'Cargar más' manda el cursor y agrega al final", async () => {
    const cursor = { antes_de: "2026-12-01T18:00:00Z", antes_id: "a" };
    m.movimientos
      .mockResolvedValueOnce({ movimientos: [mov("a", { monto_centavos: 100 })], siguiente: cursor })
      .mockResolvedValueOnce({ movimientos: [mov("b", { monto_centavos: 200 })], siguiente: null });
    render(<Pagina />);
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText("Ganaste $2.00", {}, { timeout: 5000 });
    expect(screen.getByText("Ganaste $1.00")).toBeInTheDocument();
    expect(m.movimientos).toHaveBeenLastCalledWith({ modulo: undefined, cursor });
    expect(screen.queryByText("Cargar más")).toBeNull();
  });

  it("si falla, avisa", async () => {
    m.movimientos.mockRejectedValue(new Error("red"));
    render(<Pagina />);
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("No se pudo cargar el historial."), { timeout: 5000 });
  });
});
