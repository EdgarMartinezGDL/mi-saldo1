import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/corte";

// "Mi jornada" del cajero: totales, signo de cada movimiento, hora en la zona del negocio y "Cargar más".
const m = vi.hoisted(() => ({ jornada: vi.fn(), rol: "empleado" }));
vi.mock("@/components/caja/caja-extra", async (o) => ({ ...await o<typeof import("@/components/caja/caja-extra")>(), miJornada: m.jornada }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }), Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a> }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ sesion: { contexto: { rol: m.rol } } }) }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));

const mov = (id: string, extra: object) => ({ movimiento_id: id, fecha: "2026-12-05T20:05:00Z", modulo: "monedero", tipo: "acumulacion", monto_centavos: 500, monto_compra_centavos: 10000, cantidad: null, tarjeta: null,
  cliente: { nombre: "Juan", apellido_paterno: "Pérez", telefono: "+525500000003" }, ...extra });
const pagina1 = {
  jornada: { fecha: "2026-12-05", zona_horaria: "America/Tijuana" },
  totales: { monedero: { ventas_centavos: 25000, cashback_centavos: 1250, canjes: 1, canjes_centavos: 3000 }, tarjetas: { sellos_otorgados: 4, premios_canjeados: 1 } },
  movimientos: [mov("a", {}), mov("b", { tipo: "canje", monto_centavos: -3000 }), mov("c", { modulo: "tarjetas_sellos", cantidad: 1, tarjeta: { nombre: "Café" } })],
  siguiente: { antes_de: "2026-12-05T19:00:00Z", antes_id: "c" },
};
const Corte = (Route as unknown as { options: { component: ComponentType } }).options.component;
const montar = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Corte /></QueryClientProvider>);
beforeEach(() => { vi.clearAllMocks(); m.rol = "empleado"; });
afterEach(cleanup);

describe("Mi jornada", () => {
  it("muestra los totales y cada movimiento con su signo y la hora del negocio", async () => {
    m.jornada.mockResolvedValue({ ...pagina1, siguiente: null });
    montar();
    await screen.findByText("$250.00", {}, { timeout: 5000 });
    expect(screen.getByText("$12.50")).toBeInTheDocument();
    expect(screen.getByText("Canjes (1)")).toBeInTheDocument();
    expect(screen.getByText("+$5.00")).toBeInTheDocument();
    expect(screen.getByText("−$30.00")).toBeInTheDocument();
    expect(screen.getByText("+1 sello")).toBeInTheDocument();
    // 20:05 UTC en Tijuana (UTC-8) = 12:05 p. m.
    expect(screen.getAllByText(/12:05/).length).toBe(3);
    expect(screen.getByText(/Café/)).toBeInTheDocument();
  });
  it("'Cargar más' pide con el cursor y agrega al final", async () => {
    m.jornada.mockResolvedValueOnce(pagina1).mockResolvedValueOnce({ ...pagina1, movimientos: [mov("d", { monto_centavos: 700 })], siguiente: null });
    montar();
    await screen.findByText("+$5.00", {}, { timeout: 5000 });
    const mas = await screen.findByText(/Cargar más|Ver más/, { selector: "button" }, { timeout: 5000 });
    fireEvent.click(mas);
    await screen.findByText("+$7.00", {}, { timeout: 5000 });
    expect(m.jornada).toHaveBeenLastCalledWith({ antes_de: "2026-12-05T19:00:00Z", antes_id: "c" });
    expect(screen.queryByText(/Cargar más|Ver más/, { selector: "button" })).toBeNull();
  });
  it("sin movimientos lo dice; con error ofrece reintentar", async () => {
    m.jornada.mockRejectedValueOnce(new ApiError(0, { codigo: "sin_conexion" })).mockResolvedValueOnce({ ...pagina1, movimientos: [], siguiente: null });
    montar();
    fireEvent.click(await screen.findByText("Intentar de nuevo", {}, { timeout: 5000 }));
    await screen.findByText("Aún no tienes movimientos en esta jornada.", {}, { timeout: 5000 });
  });
  it("el dueño no consulta: lo manda al Panel", async () => {
    m.rol = "dueno";
    montar();
    expect(screen.getByText("Ir al Panel").closest("a")).toHaveAttribute("href", "/panel");
    await waitFor(() => expect(m.jornada).not.toHaveBeenCalled());
  });
});
