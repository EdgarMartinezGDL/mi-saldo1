import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AjusteStaff } from "@/components/staff/ajuste-staff";

// Staff cierra el ajuste del negocio A y abre el del B: si los datos de A llegan tarde, no deben mostrarse en el de B.
const m = vi.hoisted(() => ({ cliente: vi.fn() }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), clienteStaff: m.cliente }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));

const datos = (negocio: string, saldo: number) => ({ activo: true, negocio: { negocio_id: negocio, nombre_comercial: `Negocio ${negocio}`, membresia: "activa" },
  cliente: { persona_id: "p", nombre: "Juan", apellido_paterno: null, telefono: "+525500000003" }, monedero: { saldo_centavos: saldo, fecha_vencimiento: null }, tarjetas: [], ajustes_recientes: [] });
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("AjusteStaff: datos del negocio que ya no está abierto", () => {
  it("los datos de A que llegan tarde no aparecen en el ajuste de B", async () => {
    let soltarA: (() => void) | undefined;
    m.cliente.mockImplementation((negocio: string) => negocio === "A"
      ? new Promise((r) => { soltarA = () => r(datos("A", 99900)); })
      : Promise.resolve(datos("B", 1000)));
    const vista = render(<AjusteStaff negocioId="A" personaId="p" onCerrar={vi.fn()} />);
    await waitFor(() => expect(soltarA).toBeDefined(), { timeout: 5000 });
    vista.rerender(<AjusteStaff negocioId={null} personaId="p" onCerrar={vi.fn()} />);
    vista.rerender(<AjusteStaff negocioId="B" personaId="p" onCerrar={vi.fn()} />);
    await screen.findByText(/\$10\.00/, {}, { timeout: 5000 });
    await act(async () => { soltarA?.(); });
    expect(screen.queryByText(/\$999\.00/)).toBeNull();
    expect(screen.getByText(/\$10\.00/)).toBeInTheDocument();
  });
});
