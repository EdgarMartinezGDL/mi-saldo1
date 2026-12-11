import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/negocio.referidos";

// "Recomienda y gana" del dueño: el premio da saldo o sellos a quien recomienda; el cuerpo que se guarda
// (centavos, sellos, tarjeta, tope), las validaciones = DTO (sellos 1–100, tope 1–100, montos > 0) y la lista.
const m = vi.hoisted(() => ({
  config: vi.fn(),
  guardar: vi.fn(),
  lista: vi.fn(),
  conTotp: vi.fn(),
  error: vi.fn(),
  asistente: vi.fn(),
  toastOk: vi.fn(),
  cfg: { modulos: ["monedero", "tarjetas_sellos"], tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", activa: true }, { tarjeta_digital_id: "t0", nombre: "Vieja", activa: false }] } as Record<string, unknown>,
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: vi.fn() } }));
vi.mock("@/components/negocio/comun", () => ({
  SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</>,
  ConConfig: ({ children }: { children: (c: unknown) => ReactNode }) => <>{children(m.cfg)}</>,
}));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => m.asistente }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), errorOperacion: m.error }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/lib/api/marketing", async (o) => ({ ...await o<typeof import("@/lib/api/marketing")>(), configReferidos: m.config, guardarConfigReferidos: m.guardar, listaReferidos: m.lista }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const pinta = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Pantalla /></QueryClientProvider>);
const APAGADO = { activo: false, disponible: true, vigencia_dias: 30, monto_minimo_centavos: null, premio_modulo: null, premio_monto_centavos: null, premio_sellos_cantidad: null, premio_tarjeta_id: null, tope_mensual: null };
const VACIA = { referidos: [], siguiente: null, totales: {} };
const persona = (nombre: string, sufijo: string, apellido: string | null = null) => ({ nombre, apellido_paterno: apellido, telefono_sufijo: sufijo });
const ref = (extra: Record<string, unknown> = {}) => ({ estado: "pendiente", referidor: persona("Ana", "1234", "Ruiz"), referido: persona("Beto", "5678"), fecha_registro: "2026-12-01T18:00:00Z", vence_en: "2026-12-31", ...extra });
const confirmar = async (boton: string) => fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText(boton));

beforeEach(() => {
  vi.clearAllMocks();
  m.cfg = { modulos: ["monedero", "tarjetas_sellos"], tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", activa: true }, { tarjeta_digital_id: "t0", nombre: "Vieja", activa: false }] };
  m.config.mockResolvedValue(APAGADO);
  m.lista.mockResolvedValue(VACIA);
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
  m.guardar.mockImplementation(async (b: Record<string, unknown>) => ({ ...APAGADO, ...b }));
});
afterEach(cleanup);

describe("Recomienda y gana: configuración", () => {
  it("apagado y sin datos: se lee 'Apagado', $0.00 y tope 10 por omisión", async () => {
    pinta();
    expect(await screen.findByText("Apagado", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("$0.00 de saldo")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  it("si la configuración no carga muestra el error", async () => {
    m.config.mockRejectedValue(new Error("Sin conexión"));
    pinta();
    expect(await screen.findByText("Sin conexión", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("no disponible: avisa por qué y no deja editar", async () => {
    m.config.mockResolvedValue({ ...APAGADO, disponible: false });
    pinta();
    expect(await screen.findByText("Para activarlo necesitas monedero o una tarjeta de sellos por monto", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText("Editar")).toBeNull();
  });

  it("B-18: compra mínima o premio con más de 2 decimales dicen por qué", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "200.505" } });
    expect(screen.getByText("Compra mínima: Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "200.50" } });
    fireEvent.change(screen.getByLabelText("Monto del premio en pesos"), { target: { value: "1.500" } });
    expect(screen.getByText("Premio: Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar")).toBeInTheDocument();
  });

  it("P2 (careo del 09-dic): compra mínima y premio aceptan la coma de miles", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "$1,500" } });
    fireEvent.change(screen.getByLabelText("Monto del premio en pesos"), { target: { value: "1,000.50" } });
    expect(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)")).toHaveValue("1,500");
    expect(screen.getByLabelText("Monto del premio en pesos")).toHaveValue("1,000.50");
    expect(screen.queryByText(/^Compra mínima: |^Premio: /)).toBeNull();
  });

  it("activar con premio en saldo: manda centavos y tope, con TOTP; avisa y actualiza el asistente", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "$200.50" } });
    expect(screen.getByText("Escribe el monto del premio.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Monto del premio en pesos"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Máximo de premios por persona al mes"), { target: { value: "3" } });
    expect(screen.getByText("El cliente nuevo tiene 30 días para hacer su primera compra.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Guardar"));
    const dialogo = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(dialogo).getByText("Compra mínima $200.50. Premio: $50.00 de saldo. Máximo 3 al mes.")).toBeInTheDocument();
    await confirmar("Sí, guardar");
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith({ activo: true, monto_minimo_centavos: 20_050, tope_mensual: 3, premio_modulo: "monedero", premio_monto_centavos: 5000 }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.asistente).toHaveBeenCalled();
    expect(m.toastOk).toHaveBeenCalledWith("Programa guardado", { description: undefined });
    expect(await screen.findByText("Activado", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("premio en sellos: solo tarjetas activas; manda cantidad entera y la tarjeta", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("tab", { name: "Sellos" }));
    const tarjeta = screen.getByLabelText("Tarjeta") as HTMLSelectElement;
    expect([...tarjeta.options].map((o) => o.textContent)).toEqual(["Café"]);
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Cantidad de sellos"), { target: { value: "2 sellos" } });
    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("Compra mínima $100.00. Premio: 2 sellos de Café. Máximo 10 al mes.", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar("Sí, guardar");
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith({ activo: true, monto_minimo_centavos: 10_000, tope_mensual: 10, premio_modulo: "tarjetas_sellos", premio_sellos_cantidad: 2, premio_tarjeta_id: "t1" }), { timeout: 5000 });
  });

  it.each([
    ["0", "Los sellos del premio van de 1 a 100."],
    ["101", "Los sellos del premio van de 1 a 100."],
  ])("sellos %s: no deja guardar", async (cantidad, aviso) => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("tab", { name: "Sellos" }));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Cantidad de sellos"), { target: { value: cantidad } });
    expect(screen.getByText(aviso)).toBeInTheDocument();
    expect(screen.getByText("Guardar").closest("button")).toBeDisabled();
  });

  it.each([["0"], ["101"], [""]])("tope '%s': no deja guardar", async (tope) => {
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Monto del premio en pesos"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Máximo de premios por persona al mes"), { target: { value: tope } });
    expect(screen.getByText("El máximo de premios al mes va de 1 a 100.")).toBeInTheDocument();
    expect(screen.getByText("Guardar").closest("button")).toBeDisabled();
  });

  it("sin monedero solo ofrece sellos; sin tarjetas activas solo saldo", async () => {
    m.cfg = { modulos: ["tarjetas_sellos"], tarjetas: [{ tarjeta_digital_id: "t1", nombre: "Café", activa: true }] };
    const { unmount } = pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    expect(screen.queryByRole("tab", { name: "Saldo" })).toBeNull();
    expect(screen.getByLabelText("Cantidad de sellos")).toBeInTheDocument();
    unmount();
    m.cfg = { modulos: ["monedero"], tarjetas: [] };
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    expect(screen.queryByRole("tab", { name: "Sellos" })).toBeNull();
    expect(screen.getByLabelText("Monto del premio en pesos")).toBeInTheDocument();
  });

  it("apagar un programa activo: avisa que las pendientes se respetan y lo dice al guardar", async () => {
    m.config.mockResolvedValue({ ...APAGADO, activo: true, monto_minimo_centavos: 20_000, premio_modulo: "monedero", premio_monto_centavos: 5000, tope_mensual: 5 });
    pinta();
    expect(await screen.findByText("$50.00 de saldo", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Editar"));
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByText("Las recomendaciones pendientes se respetan hasta que venzan")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("¿Apagar el programa?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar("Sí, apagar");
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith({ activo: false, monto_minimo_centavos: 20_000, tope_mensual: 5, premio_modulo: "monedero", premio_monto_centavos: 5000 }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Programa apagado", { description: "Las recomendaciones pendientes se respetan hasta que venzan" });
  });

  it("si el guardado falla, traduce el código y se queda editando", async () => {
    m.guardar.mockRejectedValue(new Error("422"));
    pinta();
    fireEvent.click(await screen.findByText("Editar", {}, { timeout: 5000 }));
    fireEvent.change(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Monto del premio en pesos"), { target: { value: "10" } });
    fireEvent.click(screen.getByText("Guardar"));
    await confirmar("Sí, apagar");
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.error.mock.calls[0]![2]).toMatchObject({ sin_configuracion: "Primero configura el cashback o la tarjeta del premio." });
    expect(m.toastOk).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Compra mínima del cliente nuevo (pesos)")).toBeInTheDocument();
  });
});

describe("Recomienda y gana: lista", () => {
  it("totales por estado, nombres con los últimos 4 dígitos y el vacío", async () => {
    m.lista.mockResolvedValue({ ...VACIA, totales: { pendiente: 2, cumplido: 1 } });
    pinta();
    expect(await screen.findByText("Aún no hay recomendaciones.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Pendientes: 2")).toBeInTheDocument();
    expect(screen.getByText("Cumplidos: 1")).toBeInTheDocument();
    expect(screen.getByText("Vencidos: 0")).toBeInTheDocument();
  });

  it("filas: quién recomendó a quién, compra, premio y el motivo cuando no hubo premio", async () => {
    m.lista.mockResolvedValue({ ...VACIA, referidos: [
      ref({ estado: "cumplido", compra_monto_centavos: 30_000, fecha_cumplimiento: "2026-12-02T18:00:00Z", premio_modulo: "monedero", premio_monto_centavos: 5000 }),
      ref({ estado: "cumplido_sin_premio", premio_modulo: "tarjetas_sellos", premio_sellos_cantidad: 1, premio_tarjeta: "Café", motivo_sin_premio: "tope_mensual" }),
      ref({ estado: "cumplido_sin_premio", motivo_sin_premio: null }),
    ] });
    pinta();
    expect((await screen.findAllByText("Ana Ruiz (…1234) recomendó a Beto (…5678)", {}, { timeout: 5000 })).length).toBe(3);
    expect(screen.getByText(/^Compra de \$300\.00 el/)).toBeInTheDocument();
    expect(screen.getByText("Premio: $50.00 de saldo")).toBeInTheDocument();
    expect(screen.getByText("Premio: 1 sello de Café")).toHaveClass("line-through");
    expect(screen.getByText("Llegó al máximo de premios del mes. Puedes compensarlo con un ajuste manual")).toBeInTheDocument();
    expect(screen.getByText("Sin premio. Puedes compensarlo con un ajuste manual")).toBeInTheDocument();
  });

  it("filtrar por estado consulta con ese estado; 'Cargar más' manda el cursor y agrega", async () => {
    m.lista.mockImplementation(async (p: Record<string, unknown>) => p["antes_id"]
      ? { ...VACIA, referidos: [ref({ referido: persona("Caro", "0002") })] }
      : { ...VACIA, referidos: [ref()], siguiente: p["estado"] ? { antes_de: "2026-12-01T00:00:00Z", antes_id: "x1" } : null });
    pinta();
    await screen.findByText(/recomendó a Beto/, {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ limite: 50 });
    fireEvent.change(screen.getByLabelText("Filtrar por estado"), { target: { value: "vencido" } });
    await waitFor(() => expect(m.lista).toHaveBeenLastCalledWith({ limite: 50, estado: "vencido" }), { timeout: 5000 });
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText(/recomendó a Caro/, {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ limite: 50, estado: "vencido", antes_de: "2026-12-01T00:00:00Z", antes_id: "x1" });
    expect(screen.getByText(/recomendó a Beto/)).toBeInTheDocument();
  });

  it("si la lista falla muestra el error", async () => {
    m.lista.mockRejectedValue(new Error("No se pudo cargar la lista"));
    pinta();
    expect(await screen.findByText("No se pudo cargar la lista", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
