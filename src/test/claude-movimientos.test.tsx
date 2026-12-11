import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/negocio.movimientos";

// Movimientos del dueño: filtros que llegan al backend, validaciones que no consultan, paginación,
// exportación a Excel (conteo, tope de 20,000 y descarga con TOTP) y límites de ajustes manuales.
const m = vi.hoisted(() => ({
  historial: vi.fn(),
  conteo: vi.fn(),
  descargar: vi.fn(),
  config: vi.fn(),
  guardarConfig: vi.fn(),
  guardarArchivo: vi.fn(),
  conTotp: vi.fn(),
  error: vi.fn(),
  toastError: vi.fn(),
  toastOk: vi.fn(),
  cfg: { modulos: ["monedero"], tarjetas: [] } as { modulos: string[]; tarjetas: { tarjeta_digital_id: string; nombre: string; activa?: boolean }[] },
  busqueda: {} as { telefono?: string },
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options, useSearch: () => m.busqueda }) }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: m.toastOk } }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</>, useConfigNegocio: () => ({ data: m.cfg }) }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), FilaMovimiento: ({ m: mov }: { m: { movimiento_id: string } }) => <li>{mov.movimiento_id}</li>, errorOperacion: m.error }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), guardarArchivo: m.guardarArchivo }));
vi.mock("@/lib/api/dueno", () => ({ empleados: vi.fn(async () => [{ persona_id: "p-ana", nombre: "Ana", apellido_paterno: "Ruiz" }]) }));
vi.mock("@/lib/api/operacion", async (o) => ({
  ...await o<typeof import("@/lib/api/operacion")>(),
  consultarHistorial: m.historial,
  conteoExportacion: m.conteo,
  descargarExportacion: m.descargar,
  configAjustes: m.config,
  guardarConfigAjustes: m.guardarConfig,
}));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
const pinta = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Pantalla /></QueryClientProvider>);
const ultimaConsulta = () => m.historial.mock.calls.at(-1)?.[0] as Record<string, unknown>;
const fechas = () => document.querySelectorAll<HTMLInputElement>('input[type="date"]');
const etiqueta = (texto: string) => Array.from(document.querySelectorAll("label")).find((l) => l.firstChild?.textContent?.trim() === texto) ?? null;
const select = (texto: string) => etiqueta(texto)!.querySelector("select") as HTMLSelectElement;
const SIN_LIMITES = { tope_diario_centavos: null, tope_diario_sellos: null, umbral_alerta_centavos: null, umbral_alerta_sellos: null };

beforeEach(() => {
  vi.clearAllMocks();
  m.cfg = { modulos: ["monedero"], tarjetas: [] };
  m.busqueda = {};
  m.historial.mockResolvedValue({ movimientos: [], siguiente: null });
  m.config.mockResolvedValue(SIN_LIMITES);
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("Movimientos: filtros", () => {
  it("al abrir consulta solo hoy, con límite de 50, y muestra el vacío", async () => {
    pinta();
    await screen.findByText("No hay movimientos con estos filtros.", {}, { timeout: 5000 });
    expect(m.historial).toHaveBeenCalledTimes(1);
    expect(ultimaConsulta()).toEqual({ desde: hoy, hasta: hoy, limite: 50 });
  });

  it("el teléfono de la URL se queda con los últimos 10 dígitos y viaja en E.164", async () => {
    m.busqueda = { telefono: "+52 33-1234-5678" };
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    expect(ultimaConsulta()["telefono"]).toBe("+523312345678");
  });

  it("tipo, cajero, módulo y tarjeta llegan a la consulta; la tarjeta desactivada se marca", async () => {
    m.cfg = { modulos: ["monedero", "tarjetas_sellos"], tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café" }, { tarjeta_digital_id: "t2", nombre: "Pan", activa: false }] };
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(screen.getByText("Pan (desactivada)")).toBeInTheDocument();
    await screen.findByText("Ana Ruiz", {}, { timeout: 5000 });
    fireEvent.change(select("Tipo"), { target: { value: "canje" } });
    fireEvent.change(select("Módulo"), { target: { value: "tarjetas_sellos" } });
    fireEvent.change(select("Tarjeta"), { target: { value: "t1" } });
    fireEvent.change(select("Cajero"), { target: { value: "p-ana" } });
    await waitFor(() => expect(ultimaConsulta()).toEqual({ desde: hoy, hasta: hoy, tipo: "canje", modulo: "tarjetas_sellos", tarjeta_digital_id: "t1", operador_persona_id: "p-ana", limite: 50 }), { timeout: 5000 });
  });

  it("sin los dos módulos no ofrece el filtro de módulo ni el de tarjeta", async () => {
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    expect(etiqueta("Módulo")).toBeNull();
    expect(etiqueta("Tarjeta")).toBeNull();
    expect(etiqueta("Cajero")).not.toBeNull();
  });

  it("rango invertido o de más de 92 días: avisa, no consulta y no deja exportar", async () => {
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalledTimes(1), { timeout: 5000 });
    fireEvent.change(fechas()[0]!, { target: { value: "2099-01-01" } });
    expect(await screen.findByText("La fecha inicial debe ser antes de la final.")).toBeInTheDocument();
    expect(screen.getByText(/Exportar a Excel/).closest("button")).toBeDisabled();
    fireEvent.change(fechas()[0]!, { target: { value: "2020-01-01" } });
    expect(await screen.findByText("El rango máximo es de 92 días.")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 500));
    expect(m.historial).toHaveBeenCalledTimes(1);
  });

  it("borrar una fecha vuelve a hoy (no deja el campo vacío)", async () => {
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.change(fechas()[1]!, { target: { value: "" } });
    expect(fechas()[1]!.value).toBe(hoy);
  });

  it("teléfono incompleto: avisa y no consulta; con 10 dígitos consulta con +52", async () => {
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalledTimes(1), { timeout: 5000 });
    const tel = screen.getByPlaceholderText("10 dígitos");
    fireEvent.change(tel, { target: { value: "33 12" } });
    expect(await screen.findByText("Escribe los 10 dígitos del teléfono.")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 500));
    expect(m.historial).toHaveBeenCalledTimes(1);
    fireEvent.change(tel, { target: { value: "(33) 1234-5678 99" } });
    expect((tel as HTMLInputElement).value).toBe("3312345678");
    await waitFor(() => expect(ultimaConsulta()["telefono"]).toBe("+523312345678"), { timeout: 5000 });
  });
});

describe("Movimientos: lista", () => {
  it("'Cargar más' manda el cursor y agrega al final; sin más páginas el botón desaparece", async () => {
    m.historial
      .mockResolvedValueOnce({ movimientos: [{ movimiento_id: "m1" }], siguiente: { antes_de: "2026-12-01T10:00:00Z", antes_id: "m1" } })
      .mockResolvedValueOnce({ movimientos: [{ movimiento_id: "m2" }], siguiente: null });
    pinta();
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText("m2", {}, { timeout: 5000 });
    expect(ultimaConsulta()).toEqual({ desde: hoy, hasta: hoy, limite: 50, antes_de: "2026-12-01T10:00:00Z", antes_id: "m1" });
    expect(screen.getByText("m1")).toBeInTheDocument();
    expect(screen.queryByText("Cargar más")).toBeNull();
  });

  it("si falla la primera consulta avisa y deja la lista vacía; si falla 'Cargar más' conserva lo que había", async () => {
    m.historial.mockRejectedValueOnce(new Error("red"));
    const { unmount } = pinta();
    await screen.findByText("No hay movimientos con estos filtros.", {}, { timeout: 5000 });
    expect(m.error).toHaveBeenCalledTimes(1);
    unmount();

    m.historial
      .mockResolvedValueOnce({ movimientos: [{ movimiento_id: "m1" }], siguiente: { antes_de: "x", antes_id: "m1" } })
      .mockRejectedValueOnce(new Error("red"));
    pinta();
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.error).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(screen.getByText("m1")).toBeInTheDocument();
  });
});

describe("Movimientos: exportar a Excel", () => {
  it("más de 20,000 movimientos: avisa y no pregunta", async () => {
    m.conteo.mockResolvedValue({ conteo: 25_000, excede_limite: true });
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.click(screen.getByText(/Exportar a Excel/));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Son más de 20,000 movimientos: reduce el rango"));
    expect(screen.queryByText(/¿Descargar/)).toBeNull();
  });

  it("pregunta con el conteo y descarga con TOTP usando los mismos filtros", async () => {
    m.conteo.mockResolvedValue({ conteo: 12, excede_limite: false });
    const archivo = { blob: new Blob(["x"]), nombre: "movimientos.xlsx" };
    m.descargar.mockResolvedValue(archivo);
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.change(select("Tipo"), { target: { value: "acumulacion" } });
    fireEvent.click(screen.getByText(/Exportar a Excel/));
    const dialogo = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(dialogo).getByText("¿Descargar 12 movimientos?")).toBeInTheDocument();
    expect(m.conteo).toHaveBeenCalledWith({ desde: hoy, hasta: hoy, tipo: "acumulacion" });
    fireEvent.click(within(dialogo).getByText("Descargar"));
    await waitFor(() => expect(m.guardarArchivo).toHaveBeenCalledWith(archivo), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.descargar).toHaveBeenCalledWith({ desde: hoy, hasta: hoy, tipo: "acumulacion" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
  });

  it("si la descarga falla (p. ej. TOTP cancelado) no guarda nada y avisa", async () => {
    m.conteo.mockResolvedValue({ conteo: 3, excede_limite: false });
    m.conTotp.mockRejectedValue(new Error("cancelado"));
    pinta();
    await waitFor(() => expect(m.historial).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.click(screen.getByText(/Exportar a Excel/));
    fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Descargar"));
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.guardarArchivo).not.toHaveBeenCalled();
  });
});

describe("Movimientos: límites de ajustes manuales", () => {
  it("muestra los guardados: pesos con 2 decimales, sellos tal cual y 'Sin límite'", async () => {
    m.config.mockResolvedValue({ tope_diario_centavos: 150_000, tope_diario_sellos: 20, umbral_alerta_centavos: null, umbral_alerta_sellos: null });
    pinta();
    expect(await screen.findByText("$1500.00", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getAllByText("Sin límite")).toHaveLength(2);
  });

  it("si no cargan avisa", async () => {
    m.config.mockRejectedValue(new Error("red"));
    pinta();
    expect(await screen.findByText("No se pudieron cargar los límites.", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("guardar manda centavos y sellos enteros, con TOTP, y vuelve a leer", async () => {
    m.config.mockResolvedValueOnce(SIN_LIMITES).mockResolvedValue({ ...SIN_LIMITES, tope_diario_centavos: 50_050 });
    m.guardarConfig.mockResolvedValue({});
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    const interruptores = screen.getAllByRole("switch");
    fireEvent.click(interruptores[0]!);
    fireEvent.click(interruptores[1]!);
    const guardar = screen.getByText("Guardar límites").closest("button")!;
    expect(guardar).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("$0.00"), { target: { value: "$500.5" } });
    fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: "15 sellos" } });
    expect(guardar).not.toBeDisabled();
    fireEvent.click(guardar);
    fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Sí, guardar"));
    await waitFor(() => expect(m.guardarConfig).toHaveBeenCalledWith({ ...SIN_LIMITES, tope_diario_centavos: 50_050, tope_diario_sellos: 15 }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalled();
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledWith("Límites guardados"), { timeout: 5000 });
    expect(m.config).toHaveBeenCalledTimes(2);
  });

  it("B-18: un límite en pesos con más de 2 decimales lo explica y no deja guardar", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getAllByRole("switch")[0]!);
    fireEvent.change(screen.getByPlaceholderText("$0.00"), { target: { value: "500.505" } });
    // Por texto: con la máquina cargada, el "Cargando…" de la lista (también role="status") puede seguir en pantalla.
    expect(screen.getByText("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toHaveAttribute("role", "status");
    expect(screen.getByText("Guardar límites").closest("button")).toBeDisabled();
  });

  it("un límite en 0 no se puede guardar", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getAllByRole("switch")[1]!);
    fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: "0" } });
    expect(screen.getByText("Guardar límites").closest("button")).toBeDisabled();
  });

  it("si el guardado falla no sale de edición ni dice 'guardados'", async () => {
    m.guardarConfig.mockRejectedValue(new Error("422"));
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getAllByRole("switch")[1]!);
    fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar límites"));
    await act(async () => { fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Sí, guardar")); });
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.toastOk).not.toHaveBeenCalled();
    expect(screen.getByText("Guardar límites")).toBeInTheDocument();
  });
});
