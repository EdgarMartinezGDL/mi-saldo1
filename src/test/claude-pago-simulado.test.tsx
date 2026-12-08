import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { PagoMembresia } from "@/lib/api/pagos";
import { Route as SimuladoRoute } from "@/routes/pago-simulado.$id";

// Simulador de pago (solo local/pruebas): nunca se ofrece para un pago real, tarjeta aprobada
// o rechazada, ficha de OXXO y pago en tienda; siempre avisa que ningún cobro es real.
const m = vi.hoisted(() => ({ consultar: vi.fn(), pagar: vi.fn(), oxxo: vi.fn(), navigate: vi.fn() }));
vi.mock("@/lib/api/pagos", async (o) => ({ ...await o<typeof import("@/lib/api/pagos")>(), pagoSimulado: m.consultar, pagarSimulado: m.pagar, pagarOxxoSimulado: m.oxxo }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useParams: () => ({ id: "pago-1" }) }),
  useNavigate: () => m.navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</> }));

const Pagina = (SimuladoRoute as unknown as { options: { component: ComponentType } }).options.component;
const pago = (x: Partial<PagoMembresia> = {}) => ({
  id: "pago-1", proveedor: "mercadopago", metodo: "tarjeta", meses: 1, monto_centavos: 29900, moneda: "MXN", estado: "creado",
  detalle_estado: null, url_pago: null, datos_pago: {}, simulado: true, prueba: false, ...x,
}) as PagoMembresia;
const respuesta = (x: Partial<PagoMembresia> = {}, simulador = true) => ({ pago: pago(x), membresia: { estado: "activa", fecha_vencimiento: "2027-01-15" }, simulador });
const resultado = (oxxo?: object) => ({ pago_simulado: { id: "s1", estado: "pendiente", detalle: null, datos: { oxxo } } });

let qc: QueryClient;
const abrir = () => render(<QueryClientProvider client={qc}><Pagina /></QueryClientProvider>);
const boton = (t: string | RegExp) => screen.getByText(t, { selector: "button" }) as HTMLButtonElement;

beforeEach(() => { vi.clearAllMocks(); qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }); });
afterEach(() => { cleanup(); qc.clear(); });

describe("Pago simulado", () => {
  it("siempre muestra el aviso de que ningún cobro es real", async () => {
    m.consultar.mockResolvedValue(respuesta());
    abrir();
    expect(screen.getByText("PAGO SIMULADO — ningún cobro es real")).toBeInTheDocument();
    expect(await screen.findByText("$299.00 MXN")).toBeInTheDocument();
  });
  it.each([
    ["un pago real (simulado: false)", respuesta({ simulado: false })],
    ["el servidor sin simulador", respuesta({}, false)],
  ])("no se ofrece para %s", async (_caso, r) => {
    m.consultar.mockResolvedValue(r);
    abrir();
    expect(await screen.findByText("Esta página de prueba no está disponible.")).toBeInTheDocument();
    expect(screen.queryByText(/^Pagar /)).toBeNull();
    expect(screen.queryByText("Simular tarjeta rechazada")).toBeNull();
  });
  it("404 (fuera de local o pago de otro negocio): no disponible", async () => {
    m.consultar.mockRejectedValue(new ApiError(404, { codigo: "no_encontrado" }));
    abrir();
    expect(await screen.findByText("Esta página de prueba no está disponible.")).toBeInTheDocument();
  });
  it("tarjeta aprobada: paga y regresa al estado del pago", async () => {
    m.consultar.mockResolvedValue(respuesta());
    m.pagar.mockResolvedValue(resultado());
    abrir();
    fireEvent.click(await screen.findByText("Pagar $299.00", { selector: "button" }));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/membresia/pago/$id", params: { id: "pago-1" } }));
    expect(m.pagar).toHaveBeenCalledWith("pago-1", "aprobado");
  });
  it("tarjeta rechazada: manda rechazado y regresa", async () => {
    m.consultar.mockResolvedValue(respuesta());
    m.pagar.mockResolvedValue(resultado());
    abrir();
    fireEvent.click(await screen.findByText("Simular tarjeta rechazada", { selector: "button" }));
    await waitFor(() => expect(m.navigate).toHaveBeenCalled());
    expect(m.pagar).toHaveBeenCalledWith("pago-1", "rechazado");
  });
  it("OXXO: genera la ficha, la muestra y simula el pago en tienda", async () => {
    m.consultar.mockResolvedValue(respuesta({ metodo: "oxxo" }));
    m.pagar.mockResolvedValue(resultado({ referencia: "9300 0000 1111" }));
    m.oxxo.mockResolvedValue(resultado());
    abrir();
    expect(await screen.findByText("Efectivo en OXXO")).toBeInTheDocument();
    fireEvent.click(boton("Generar ficha de pago"));
    expect(await screen.findByText("9300 0000 1111")).toBeInTheDocument();
    expect(m.pagar).toHaveBeenCalledWith("pago-1", undefined);
    expect(m.navigate).not.toHaveBeenCalled();
    fireEvent.click(boton("Simular pago en la tienda"));
    await waitFor(() => expect(m.oxxo).toHaveBeenCalledWith("pago-1"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalled());
  });
  it("OXXO pendiente: 'Pagaré después' regresa sin pagar", async () => {
    m.consultar.mockResolvedValue(respuesta({ metodo: "oxxo", estado: "pendiente", datos_pago: { oxxo: { referencia: "REF-1" } } }));
    abrir();
    fireEvent.click(await screen.findByText("Pagaré después", { selector: "button" }));
    expect(m.navigate).toHaveBeenCalled();
    expect(m.oxxo).not.toHaveBeenCalled();
  });
  it("error al pagar: lo explica y ofrece ver el pago", async () => {
    m.consultar.mockResolvedValue(respuesta());
    m.pagar.mockRejectedValue(new ApiError(429, { codigo: "demasiadas_solicitudes" }));
    abrir();
    fireEvent.click(await screen.findByText("Pagar $299.00", { selector: "button" }));
    expect(await screen.findByText("Espera un momento antes de volver a consultar")).toBeInTheDocument();
    expect(screen.getByText("Ver mi pago").closest("a")).toHaveAttribute("href", "/membresia/pago/$id");
    expect(m.navigate).not.toHaveBeenCalled();
  });
});
