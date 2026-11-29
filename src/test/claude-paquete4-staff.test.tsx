// Claude (2026-11-28, backend 0080, C-16): Staff → Registros QR pagina la lista de negocios.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PestanaSolicitudesQr } from "@/components/staff/solicitudes-qr";

const m = vi.hoisted(() => ({ negocios: vi.fn() }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => fn() }));
vi.mock("@/components/staff/comun", async (o) => ({ ...await o<typeof import("@/components/staff/comun")>(), useNivelStaff: () => ({ nivel: "admin", esAdmin: true }) }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), negociosSolicitudesQr: m.negocios }));

const negocio = (i: number) => ({ negocio_id: `n${i}`, nombre_comercial: `Negocio ${i}`, pendientes: 100 - i, alerta: false, mas_reciente: null, ultimo_aviso: null });
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe("C-16 Registros QR paginado", () => {
  it("con más de una página muestra 'Ver más' y agrega la siguiente sin repetir", async () => {
    m.negocios.mockImplementation(async (desde = 0) => desde === 0
      ? { tope: 200, total: 3, siguiente: 2, negocios: [negocio(1), negocio(2)] }
      : { tope: 200, total: 3, siguiente: null, negocios: [negocio(2), negocio(3)] });
    render(<PestanaSolicitudesQr />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver más (2 de 3)" }));
    await waitFor(() => expect(m.negocios).toHaveBeenLastCalledWith(2));
    expect(await screen.findByText("Negocio 3")).toBeInTheDocument();
    expect(screen.getAllByText("Negocio 2")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Ver más/ })).toBeNull();
  });

  it("con una sola página no hay 'Ver más'", async () => {
    m.negocios.mockResolvedValue({ tope: 200, total: 1, siguiente: null, negocios: [negocio(1)] });
    render(<PestanaSolicitudesQr />);
    expect(await screen.findByText("Negocio 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ver más/ })).toBeNull();
  });
});
