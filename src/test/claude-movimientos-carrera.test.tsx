import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/negocio.movimientos";

// Si cambian los filtros mientras una consulta anterior sigue en camino, la respuesta vieja no debe pintar la lista.
const m = vi.hoisted(() => ({ historial: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}) }) }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</>, useConfigNegocio: () => ({ data: { modulos: ["monedero"], tarjetas: [] } }) }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), FilaMovimiento: ({ m: mov }: { m: { movimiento_id: string } }) => <li>{mov.movimiento_id}</li>, errorOperacion: vi.fn() }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/lib/api/dueno", () => ({ empleados: vi.fn(async () => []) }));
vi.mock("@/lib/api/operacion", async (o) => ({ ...await o<typeof import("@/lib/api/operacion")>(), consultarHistorial: m.historial, configAjustes: vi.fn(async () => ({})) }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Movimientos: respuesta vieja", () => {
  it("una consulta lenta con los filtros anteriores no reemplaza la de los filtros actuales", async () => {
    let soltarVieja: (() => void) | undefined;
    m.historial.mockImplementationOnce(() => new Promise((r) => { soltarVieja = () => r({ movimientos: [{ movimiento_id: "de-antes" }], siguiente: null }); }))
      .mockImplementationOnce(async () => ({ movimientos: [{ movimiento_id: "de-ahora" }], siguiente: null }));
    render(<QueryClientProvider client={new QueryClient()}><Pantalla /></QueryClientProvider>);
    await waitFor(() => expect(soltarVieja).toBeDefined(), { timeout: 5000 });
    const desde = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(desde, { target: { value: "2026-11-20" } });
    await screen.findByText("de-ahora", {}, { timeout: 5000 });
    await act(async () => { soltarVieja?.(); });
    expect(screen.queryByText("de-antes")).toBeNull();
    expect(screen.getByText("de-ahora")).toBeInTheDocument();
  });
});
