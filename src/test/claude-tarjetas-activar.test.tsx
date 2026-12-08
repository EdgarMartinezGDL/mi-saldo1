import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TarjetasSellos } from "@/components/negocio/tarjetas-sellos";
import { ApiError } from "@/lib/api/client";
import type { ConfiguracionNegocio, TarjetaConfig } from "@/lib/api/caja";

// Tarjetas de sellos (complemento): activar y desactivar con confirmación y TOTP, cómo se
// actualiza la lista (activas primero), errores propios y cómo se describe cada tarjeta.
const m = vi.hoisted(() => ({ activar: vi.fn(), editar: vi.fn(), actualizar: vi.fn(), invalidar: vi.fn(), ok: vi.fn(), errorToast: vi.fn(), conTotp: vi.fn() }));
vi.mock("@/lib/api/marketing", async (o) => ({ ...await o<typeof import("@/lib/api/marketing")>(), activarTarjeta: m.activar, editarTarjeta: m.editar, crearTarjeta: vi.fn() }));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => m.invalidar }));
vi.mock("@/components/negocio/comun", () => ({ useConfigNegocio: () => ({ actualizar: m.actualizar }) }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => unknown) => { m.conTotp(); return fn(); } }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/lib/use-desplazar", () => ({ useDesplazarAlAbrir: () => ({ current: null }) }));
vi.mock("sonner", () => ({ toast: { success: m.ok, error: m.errorToast } }));

const tarjeta = (extra: Partial<TarjetaConfig> = {}) => ({
  tarjeta_digital_id: "t1", nombre: "Café", tipo_sello: "por_transaccion", sellos_requeridos: 10, valor_por_sello_centavos: null,
  premio_texto: "1 café", vigencia_dias: 180, activa: true, ...extra,
}) as TarjetaConfig;
const cfg = (tarjetas: TarjetaConfig[], extra: { limite?: number; retiro?: boolean; sinModulo?: boolean } = {}) => ({
  negocio: { limite_tarjetas_activas: extra.limite ?? 3 }, modulos: extra.sinModulo ? [] : ["tarjetas_sellos"],
  modulos_en_retiro: extra.retiro ? ["tarjetas_sellos"] : [], tarjetas,
}) as unknown as ConfiguracionNegocio;
const ficha = (nombre: string) => within(screen.getByText(nombre, { selector: "p" }).closest("li") as HTMLElement);
/** Applies the updater passed to actualizar() to a config and returns the resulting list. */
const lista = (antes: TarjetaConfig[]) => (m.actualizar.mock.calls.at(-1)![0] as (c: { tarjetas: TarjetaConfig[] }) => { tarjetas: TarjetaConfig[] })({ tarjetas: antes }).tarjetas;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Tarjetas de sellos: activar y desactivar", () => {
  it("describe cada tarjeta: regla, meta, premio y vigencia", () => {
    render(<TarjetasSellos cfg={cfg([
      tarjeta(),
      tarjeta({ tarjeta_digital_id: "t2", nombre: "Cortes", tipo_sello: "por_monto", valor_por_sello_centavos: 15000, sellos_requeridos: 5, premio_texto: "1 corte", vigencia_dias: 30, activa: false }),
      tarjeta({ tarjeta_digital_id: "t3", nombre: "Pan", vigencia_dias: null }),
    ])} />);
    expect(ficha("Café").getByText("1 sello por visita")).toBeInTheDocument();
    expect(ficha("Café").getByText("Vence a los 6 meses")).toBeInTheDocument();
    expect(ficha("Cortes").getByText("1 sello cada $150.00")).toBeInTheDocument();
    expect(ficha("Cortes").getByText("5 sellos → 1 corte")).toBeInTheDocument();
    expect(ficha("Cortes").getByText("Vence a los 1 mes")).toBeInTheDocument();
    expect(ficha("Cortes").getByText("Desactivada")).toBeInTheDocument();
    expect(ficha("Pan").getByText("No vence")).toBeInTheDocument();
    expect(screen.getByText("Activas: 2 de 3")).toBeInTheDocument();
  });
  it("desactivar: confirma, pide TOTP, actualiza la lista y avisa", async () => {
    m.activar.mockResolvedValue({});
    render(<TarjetasSellos cfg={cfg([tarjeta(), tarjeta({ tarjeta_digital_id: "t2", nombre: "Pan" })])} />);
    fireEvent.click(ficha("Café").getByText("Desactivar"));
    const d = within(await screen.findByRole("alertdialog"));
    expect(d.getByText("¿Desactivar Café?")).toBeInTheDocument();
    expect(d.getByText(/Tus clientes conservan y pueden canjear sus premios/)).toBeInTheDocument();
    fireEvent.click(d.getByText("Sí, desactivar"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Tarjeta desactivada"));
    expect(m.activar).toHaveBeenCalledWith("t1", false);
    expect(m.conTotp).toHaveBeenCalled();
    expect(m.invalidar).toHaveBeenCalled();
    const nueva = lista([tarjeta(), tarjeta({ tarjeta_digital_id: "t2", nombre: "Pan" })]);
    expect(nueva.map((t) => [t.nombre, t.activa])).toEqual([["Pan", true], ["Café", false]]);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
  it("activar una desactivada: confirma y la manda como activa", async () => {
    m.activar.mockResolvedValue({});
    render(<TarjetasSellos cfg={cfg([tarjeta({ activa: false })])} />);
    fireEvent.click(ficha("Café").getByText("Activar"));
    const d = within(await screen.findByRole("alertdialog"));
    expect(d.getByText("¿Activar Café?")).toBeInTheDocument();
    fireEvent.click(d.getByText("Sí, activar"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Tarjeta activada"));
    expect(m.activar).toHaveBeenCalledWith("t1", true);
    expect(lista([tarjeta({ activa: false })])[0]!.activa).toBe(true);
  });
  it("límite del plan al activar: mensaje con el número del plan y cierra la confirmación", async () => {
    m.activar.mockRejectedValue(new ApiError(422, { codigo: "limite_tarjetas" }));
    render(<TarjetasSellos cfg={cfg([tarjeta({ activa: false })], { limite: 2 })} />);
    fireEvent.click(ficha("Café").getByText("Activar"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Sí, activar"));
    await waitFor(() => expect(m.errorToast).toHaveBeenCalledWith("Llegaste al límite de 2 tarjetas activas de tu plan: desactiva una o pide más a soporte de Mi Saldo Vip"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.actualizar).not.toHaveBeenCalled();
  });
  it("módulo en retiro: se puede desactivar pero no activar", () => {
    render(<TarjetasSellos cfg={cfg([tarjeta(), tarjeta({ tarjeta_digital_id: "t2", nombre: "Pan", activa: false })], { retiro: true })} />);
    expect(screen.getByText(/Ya no se dan sellos nuevos/)).toBeInTheDocument();
    expect(ficha("Café").getByText("Desactivar")).toBeInTheDocument();
    expect(ficha("Pan").queryByText("Activar")).toBeNull();
  });
  it("sin el módulo lo dice y no muestra tarjetas", () => {
    render(<TarjetasSellos cfg={cfg([tarjeta()], { sinModulo: true })} />);
    expect(screen.getByText("Tu negocio no tiene activadas las tarjetas de sellos.")).toBeInTheDocument();
    expect(screen.queryByText("Café")).toBeNull();
  });
  it("editar con nombre duplicado: mensaje propio y el formulario sigue abierto", async () => {
    m.editar.mockRejectedValue(new ApiError(409, { codigo: "nombre_duplicado" }));
    render(<TarjetasSellos cfg={cfg([tarjeta()])} />);
    fireEvent.click(ficha("Café").getByText("Editar"));
    expect(await screen.findByText("Editar Café")).toBeInTheDocument();
    expect(screen.getByText(/conservan su meta y su premio/)).toBeInTheDocument();
    fireEvent.change(document.getElementById("t-nombre") as HTMLInputElement, { target: { value: "Pan" } });
    fireEvent.click(screen.getByText("Guardar cambios"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Sí, guardar"));
    await waitFor(() => expect(m.errorToast).toHaveBeenCalledWith("Ya tienes una tarjeta activa con ese nombre"));
    expect(screen.getByText("Editar Café")).toBeInTheDocument();
    expect(m.actualizar).not.toHaveBeenCalled();
  });
  it("editar guardado: reemplaza la tarjeta en su lugar y cierra", async () => {
    m.editar.mockImplementation(async (_id, b) => ({ ...tarjeta(), ...b }));
    render(<TarjetasSellos cfg={cfg([tarjeta()])} />);
    fireEvent.click(ficha("Café").getByText("Editar"));
    await screen.findByText("Editar Café");
    fireEvent.change(document.getElementById("t-premio") as HTMLInputElement, { target: { value: "2 cafés" } });
    fireEvent.click(screen.getByText("Guardar cambios"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Sí, guardar"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Tarjeta guardada"));
    const nueva = lista([tarjeta()]);
    expect(nueva).toHaveLength(1);
    expect(nueva[0]!.premio_texto).toBe("2 cafés");
    await waitFor(() => expect(screen.queryByText("Editar Café")).toBeNull());
  });
});
