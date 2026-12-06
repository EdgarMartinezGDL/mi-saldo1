import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/negocio.reclamaciones";

// Cambiar de "Pendientes" a "Todas" con la consulta anterior en camino: la respuesta vieja no debe pintar la lista.
const m = vi.hoisted(() => ({ reclamaciones: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), useRecargarConteos: () => () => {}, errorOperacion: vi.fn() }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/lib/api/operacion", async (o) => ({ ...await o<typeof import("@/lib/api/operacion")>(), reclamaciones: m.reclamaciones }));

const rec = (folio: string) => ({ reclamacion_id: folio, folio, estado: "pendiente", modulo: "monedero", cantidad_reclamada: 1000, cantidad_aprobada: null, tarjeta: null,
  cliente: { nombre: "Juan", apellido_paterno: null }, fecha_compra: "2026-12-01", creado_por: null });
const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Reclamaciones: respuesta vieja al cambiar de pestaña", () => {
  it("la lista de 'Pendientes' que llega tarde no reemplaza la de 'Todas'", async () => {
    let soltarPendientes: (() => void) | undefined;
    m.reclamaciones.mockImplementation((f: { estado?: string }) => f.estado === "pendiente"
      ? new Promise((r) => { soltarPendientes = () => r({ reclamaciones: [rec("R-VIEJA")], siguiente: null }); })
      : Promise.resolve({ reclamaciones: [rec("R-NUEVA")], siguiente: null }));
    render(<Pantalla />);
    await vi.waitFor(() => expect(soltarPendientes).toBeDefined(), { timeout: 5000 });
    fireEvent.click(screen.getByText("Todas", { selector: "button" }));
    await screen.findByText("R-NUEVA", {}, { timeout: 5000 });
    await act(async () => { soltarPendientes?.(); });
    expect(screen.queryByText("R-VIEJA")).toBeNull();
    expect(screen.getByText("R-NUEVA")).toBeInTheDocument();
  });
});
