import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/negocio.solicitudes";

// Negocio → Solicitudes de alta (el teléfono es de alguien con otro nombre y el titular debe confirmar):
// pestañas, estado de cada una y cancelar una pendiente con motivo; si ya se resolvió, recarga.
const m = vi.hoisted(() => ({ lista: vi.fn(), cancelar: vi.fn(), error: vi.fn(), conteos: vi.fn(), toastOk: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: vi.fn() } }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({ ...await o<typeof import("@/components/negocio/operacion-ui")>(), errorOperacion: m.error, useRecargarConteos: () => m.conteos }));
vi.mock("@/lib/api/operacion", async (o) => ({ ...await o<typeof import("@/lib/api/operacion")>(), validacionesAlta: m.lista, cancelarValidacion: m.cancelar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const pinta = () => render(<QueryClientProvider client={new QueryClient()}><Pantalla /></QueryClientProvider>);
const val = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  validacion_id: id, tipo: "cliente", estado: "pendiente", resultado: null, telefono: "+523312345678",
  nombre_capturado: { nombre, apellido_paterno: "Ruiz", apellido_materno: null }, capturado_por: { persona_id: "c1", nombre: "Lupita" },
  creado_en: "2026-12-05T18:00:00Z", expira_en: "2026-12-07T18:00:00Z", resuelto_en: null, motivo_cancelacion: null, ...extra,
});
const fila = (nombre: string) => screen.getByText(nombre).closest("li") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  m.lista.mockResolvedValue({ validaciones: [val("v1", "Ana")] });
  m.cancelar.mockResolvedValue({});
});
afterEach(cleanup);

describe("Solicitudes de alta", () => {
  it("'Pendientes' filtra; la fila dice teléfono, tipo, quién capturó y cuándo vence", async () => {
    pinta();
    await screen.findByText("Ana Ruiz", {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ estado: "pendiente", limite: 50 });
    expect(within(fila("Ana Ruiz")).getByText("33 1234 5678 · Cliente · Capturó: Lupita")).toBeInTheDocument();
    expect(within(fila("Ana Ruiz")).getByText(/ · Vence /)).toBeInTheDocument();
  });

  it("'Todas' muestra rechazadas y canceladas con su motivo, sin botón de cancelar", async () => {
    m.lista.mockImplementation(async (p: { estado?: string }) => (p.estado ? { validaciones: [] } : { validaciones: [
      val("v2", "Beto", { estado: "rechazada", tipo: "empleado" }),
      val("v3", "Caro", { estado: "cancelada", motivo_cancelacion: "Me equivoqué de número" }),
    ] }));
    pinta();
    await screen.findByText("No hay solicitudes pendientes.", {}, { timeout: 5000 });
    fireEvent.click(screen.getByText("Todas"));
    await screen.findByText("Beto Ruiz", {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ limite: 50 });
    // Propuesta D (2026-12-06): el token del tema, no un rojo fijo con poco contraste.
    expect(within(fila("Beto Ruiz")).getByText("El titular dijo que no es él")).toHaveClass("text-destructive");
    expect(within(fila("Beto Ruiz")).getByText(/· Empleado ·/)).toBeInTheDocument();
    expect(within(fila("Caro Ruiz")).getByText("Motivo: Me equivoqué de número")).toBeInTheDocument();
    expect(screen.queryByText("Cancelar solicitud")).toBeNull();
  });

  it("cancelar pide motivo de 5+, confirma con nombre y teléfono, recarga y actualiza conteos", async () => {
    pinta();
    fireEvent.click(await screen.findByText("Cancelar solicitud", {}, { timeout: 5000 }));
    const enviar = within(fila("Ana Ruiz")).getByText("Cancelar solicitud", { selector: "button" });
    fireEvent.change(within(fila("Ana Ruiz")).getByRole("textbox"), { target: { value: "abc" } });
    expect(enviar).toBeDisabled();
    fireEvent.change(within(fila("Ana Ruiz")).getByRole("textbox"), { target: { value: "  Me equivoqué de número  " } });
    fireEvent.click(enviar);
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(d).getByText("Ana Ruiz · 33 1234 5678")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, cancelar"));
    await waitFor(() => expect(m.cancelar).toHaveBeenCalledWith("v1", "Me equivoqué de número"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Solicitud cancelada");
    expect(m.conteos).toHaveBeenCalled();
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("'ya_resuelta' (el titular respondió antes): avisa y recarga", async () => {
    m.cancelar.mockRejectedValue(new ApiError(409, { codigo: "ya_resuelta" }));
    pinta();
    fireEvent.click(await screen.findByText("Cancelar solicitud", {}, { timeout: 5000 }));
    fireEvent.change(within(fila("Ana Ruiz")).getByRole("textbox"), { target: { value: "Me equivoqué de número" } });
    fireEvent.click(within(fila("Ana Ruiz")).getByText("Cancelar solicitud", { selector: "button" }));
    fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Sí, cancelar"));
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.toastOk).not.toHaveBeenCalled();
  });

  it("si la lista falla avisa y muestra el vacío", async () => {
    m.lista.mockRejectedValue(new Error("red"));
    pinta();
    await screen.findByText("No hay solicitudes pendientes.", {}, { timeout: 5000 });
    expect(m.error).toHaveBeenCalled();
  });
});
