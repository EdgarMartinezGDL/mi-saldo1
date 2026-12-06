import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/eliminar-cuenta";

const m = vi.hoisted(() => ({ vista: vi.fn(), eliminar: vi.fn(), setSesion: vi.fn(), navigate: vi.fn(), toastError: vi.fn() }));
vi.mock("@/lib/api/recuperacion", () => ({ vistaEliminacion: m.vista, eliminarCuenta: m.eliminar }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), setSesion: m.setSesion }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }), useNavigate: () => m.navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));

const vista = {
  puede_eliminarse: true, otros_roles: [],
  negocios: [{ negocio: { negocio_id: "n1", nombre_comercial: "Tortas Leah" }, saldo_centavos: 12550,
    tarjetas: [{ tarjeta: "Café", sellos_en_curso: 1, premios_por_canjear: 2 }], reclamaciones_pendientes: 1, referidos_pendientes: 0 }],
};
let qc: QueryClient;
beforeEach(() => { vi.clearAllMocks(); m.vista.mockResolvedValue(vista); qc = new QueryClient(); });
afterEach(() => { cleanup(); qc.clear(); });

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const montar = () => render(<QueryClientProvider client={qc}><Pantalla /></QueryClientProvider>);
const pin = (v: string) => fireEvent.change(screen.getByPlaceholderText("PIN de acceso (6 dígitos)"), { target: { value: v } });
const botonEliminar = () => screen.getByText("Sí, eliminar mi cuenta y perder todo").closest("button") as HTMLButtonElement;
async function eliminar(valor = "582739") {
  pin(valor); fireEvent.click(botonEliminar());
  fireEvent.click((await screen.findByText("Sí, eliminar")).closest("button") as HTMLButtonElement);
}

describe("Eliminar mi cuenta", () => {
  it("antes de pedir el PIN enseña lo que se pierde en cada negocio", async () => {
    montar();
    await screen.findByText("Tortas Leah");
    expect(screen.getByText("Saldo: $125.50")).toBeInTheDocument();
    expect(screen.getByText("Café: 1 sello en curso y 2 premios por canjear")).toBeInTheDocument();
    expect(screen.getByText("1 reclamación pendiente")).toBeInTheDocument();
    expect(screen.queryByText(/recomendaci/)).toBeNull();
    expect(botonEliminar()).toBeDisabled();
    pin("582"); expect(botonEliminar()).toBeDisabled();
    pin("5827"); expect(botonEliminar()).toBeEnabled();
  });
  it("con otros roles no ofrece eliminar", async () => {
    m.vista.mockResolvedValue({ ...vista, puede_eliminarse: false, otros_roles: ["dueno", "staff"] });
    montar();
    await screen.findByText(/Tu cuenta también es de dueño \/ Staff/);
    expect(screen.queryByPlaceholderText("PIN de acceso (6 dígitos)")).toBeNull();
  });
  it("al eliminarse cierra la sesión, limpia la caché y confirma", async () => {
    m.eliminar.mockResolvedValue({ cuenta_eliminada: true });
    montar(); await screen.findByText("Tortas Leah");
    qc.setQueryData(["perfil"], { nombre: "Juan" });
    await eliminar();
    await screen.findByText("Tu cuenta quedó eliminada");
    expect(m.eliminar).toHaveBeenCalledWith("582739");
    expect(m.setSesion).toHaveBeenCalledWith(null);
    expect(qc.getQueryData(["perfil"])).toBeUndefined();
  });
  it("PIN incorrecto (422): avisa los intentos que quedan, borra el PIN y no cierra la sesión", async () => {
    m.eliminar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto", intentos_restantes: 2 }));
    montar(); await screen.findByText("Tortas Leah");
    await eliminar("111111");
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("PIN de acceso (6 dígitos) incorrecto", { description: "Te quedan 2 intentos." }));
    expect(screen.getByPlaceholderText("PIN de acceso (6 dígitos)")).toHaveValue("");
    expect(m.setSesion).not.toHaveBeenCalled();
    expect(m.navigate).not.toHaveBeenCalled();
  });
  it("sesión cerrada por intentos (401): sale al login sin mostrar 'eliminada'", async () => {
    m.eliminar.mockRejectedValue(new ApiError(401, { codigo: "sesion_cerrada" }));
    montar(); await screen.findByText("Tortas Leah");
    await eliminar();
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/login", replace: true }));
    expect(m.setSesion).toHaveBeenCalledWith(null);
    expect(screen.queryByText("Tu cuenta quedó eliminada")).toBeNull();
  });
  it("si el backend descubre otro rol al eliminar, cambia a la vista sin botón", async () => {
    m.eliminar.mockRejectedValue(new ApiError(409, { codigo: "tiene_otros_roles", otros_roles: ["empleado"], message: "Tienes otros roles" }));
    montar(); await screen.findByText("Tortas Leah");
    await eliminar();
    await screen.findByText(/Tu cuenta también es de empleado/);
    expect(m.toastError).toHaveBeenCalledWith("Tienes otros roles", { description: undefined });
  });
});
