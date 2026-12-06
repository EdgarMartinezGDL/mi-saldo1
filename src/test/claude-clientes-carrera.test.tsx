import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/clientes";

// Si el dueño sigue escribiendo, la lista de una búsqueda anterior que llega tarde no debe reemplazar la actual.
const m = vi.hoisted(() => ({ consultar: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options, useSearch: () => ({}) }), useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/api/dueno", async (o) => ({ ...await o<typeof import("@/lib/api/dueno")>(), consultarClientes: m.consultar, dashboard: vi.fn(() => new Promise(() => {})), fichaCliente: vi.fn() }));
vi.mock("@/components/qr-registro", () => ({ useEnlaceRegistro: () => ({ nombre: null, enlace: null, conRegistro: false }) }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/negocio/cumpleanos-cliente", () => ({ CumpleanosCliente: () => null }));
vi.mock("@/components/negocio/ajuste-manual", () => ({ AjusteManual: () => null }));
vi.mock("@/components/copiar-enlace", () => ({ CopiarEnlace: () => null }));

const cliente = (nombre: string) => ({ negocio_cliente_id: nombre, nombre, apellido_paterno: null, apellido_materno: null, telefono: "+525500000001", cuenta_activada: true,
  cliente_desde: "2026-01-01T00:00:00Z", ultima_compra_en: null, saldo_centavos: 0, premios_por_canjear: 0 });
const resp = (nombre: string) => ({ total: 1, clientes: [cliente(nombre)], siguiente: null });
const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Clientes: búsqueda mientras se escribe", () => {
  it("la lista de 'Juan' que llega tarde no reemplaza la de 'Juana'", async () => {
    const pendientes: Record<string, () => void> = {};
    m.consultar.mockImplementation((f: { busqueda?: string }) => {
      const b = f.busqueda ?? "todos";
      if (b === "Juan") return new Promise((r) => { pendientes[b] = () => r(resp("Juan Viejo")); });
      return Promise.resolve(resp(b === "Juana" ? "Juana Nueva" : "Todos"));
    });
    render(<Pantalla />);
    await screen.findByText("Todos", {}, { timeout: 5000 });
    const buscar = screen.getByLabelText("Buscar cliente");
    fireEvent.change(buscar, { target: { value: "Juan" } });
    await vi.waitFor(() => expect(pendientes["Juan"]).toBeDefined(), { timeout: 5000 });
    fireEvent.change(buscar, { target: { value: "Juana" } });
    await screen.findByText("Juana Nueva", {}, { timeout: 5000 });
    await act(async () => { pendientes["Juan"]?.(); });
    expect(screen.queryByText("Juan Viejo")).toBeNull();
    expect(screen.getByText("Juana Nueva")).toBeInTheDocument();
  });
});
