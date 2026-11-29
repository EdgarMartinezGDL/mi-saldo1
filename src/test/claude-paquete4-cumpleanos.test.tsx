// Claude (2026-11-28, backend 0080, D-8): con 2FA activo, anular una entrega y configurar el beneficio piden el código.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { FranjaCumpleanos } from "@/components/caja/franja-cumpleanos";
import { BeneficioCumpleanos } from "@/components/negocio/beneficio-cumpleanos";
import type { CumpleanosCaja } from "@/lib/api/cumpleanos";

const m = vi.hoisted(() => ({ api: vi.fn(), toast: vi.fn(), info: vi.fn(), refrescar: vi.fn() }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), api: m.api }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ estado: "autenticado", sesion: { contexto: { rol: "dueno", nombre_comercial: "Tortas Leah" } } }) }));
vi.mock("sonner", () => ({ toast: { success: m.toast, error: m.toast, info: m.info } }));
vi.mock("@/components/caja/caja-contexto", async (o) => ({
  ...await o<typeof import("@/components/caja/caja-contexto")>(), useCaja: () => ({ ejecutar: (fn: () => unknown) => fn(), moneda: "MXN" }), avisarError: m.toast,
}));

const clients: QueryClient[] = [];
function montar(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); clients.push(client);
  return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
}
const totp = new ApiError(403, { codigo: "totp_requerido", message: "Escribe el código de tu app de verificación" });
const entregado: CumpleanosCaja = { negocio_cliente_id: "nc-1", cumpleanos_dia: 14, cumpleanos_mes: 3, estado: "entregado", beneficio: "Un café gratis",
  entrega_id: "e-1", entregado_en: "2026-11-20T16:32:00Z", entregado_por: "Luis", anulable_hoy: true };
beforeEach(() => { vi.resetAllMocks(); m.refrescar.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); clients.splice(0).forEach((c) => c.clear()); });

describe("D-8 código de 2FA", () => {
  it("anular: al pedirlo el servidor aparece el campo y se reintenta con el código", async () => {
    m.api.mockRejectedValueOnce(totp).mockResolvedValueOnce({ anulada: true });
    montar(<FranjaCumpleanos cumple={entregado} nombre="Nora" onRefrescar={m.refrescar} />);
    fireEvent.click(screen.getByRole("button", { name: "Anular: no se entregó" }));
    fireEvent.change(await screen.findByLabelText("Motivo"), { target: { value: "No vino" } });
    fireEvent.click(screen.getByRole("button", { name: "Anular entrega" }));
    const campo = await screen.findByLabelText("Código de tu app de verificación");
    expect(m.info).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Anular entrega" })).toBeDisabled();
    fireEvent.change(campo, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Anular entrega" }));
    await waitFor(() => expect(m.api).toHaveBeenLastCalledWith("/api/cumpleanos/entregas/e-1/anulacion", { method: "POST", body: { motivo: "No vino", codigo: "123456" } }));
    await waitFor(() => expect(m.refrescar).toHaveBeenCalled());
  });

  it("configurar: pide el código y lo manda al guardar", async () => {
    m.api.mockImplementation(async (path: string, init?: { method?: string; body?: { codigo?: string } }) => {
      if (!init) return { activo: false, beneficio: null, vigencia: "semana", version: 0 };
      if (!init.body?.codigo) throw totp;
      return { activo: true, beneficio: "Un café gratis", vigencia: "semana", version: 1 };
    });
    montar(<BeneficioCumpleanos />);
    fireEvent.change(await screen.findByLabelText("¿Qué le das?"), { target: { value: "Un café gratis" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    const campo = await screen.findByLabelText("Código de tu app de verificación");
    expect(screen.getByRole("alert")).toHaveTextContent("Escribe el código de 6 dígitos");
    fireEvent.change(campo, { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(m.api).toHaveBeenLastCalledWith("/api/cumpleanos/configuracion",
      { method: "PUT", body: { activo: false, beneficio: "Un café gratis", vigencia: "semana", codigo: "654321" } }));
    await waitFor(() => expect(screen.queryByLabelText("Código de tu app de verificación")).toBeNull());
  });
});
