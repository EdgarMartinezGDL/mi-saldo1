import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/baja";

// Baja voluntaria del cliente en un negocio (inmediata e irreversible): muestra todo lo que pierde, pide el PIN
// de acceso, y al terminar cierra la sesión; un PIN incorrecto dice los intentos que quedan y borra el campo.
const m = vi.hoisted(() => ({ vista: vi.fn(), baja: vi.fn(), setSesion: vi.fn(), toastError: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }), Link: ({ children }: { children: ReactNode }) => <a href="/login">{children}</a> }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/requiere-sesion", async (o) => ({ ...await o<typeof import("@/components/requiere-sesion")>(), RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), setSesion: m.setSesion }));
vi.mock("@/lib/api/cliente", async (o) => ({ ...await o<typeof import("@/lib/api/cliente")>(), vistaBaja: m.vista, darmeDeBaja: m.baja }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const VISTA = {
  negocio: { negocio_id: "n1", nombre_comercial: "Café Luna" }, saldo_centavos: 12_550,
  tarjetas: [{ tarjeta: "Café", sellos_en_curso: 1, premios_por_canjear: 2 }], reclamaciones_pendientes: 1, referidos_pendientes: 2, cuenta_se_elimina: true,
};
const pin = () => screen.getByPlaceholderText("PIN de acceso (6 dígitos)") as HTMLInputElement;
const boton = () => screen.getByText("Sí, darme de baja y perder mi saldo").closest("button")!;

beforeEach(() => {
  vi.clearAllMocks();
  m.vista.mockResolvedValue(VISTA);
});
afterEach(cleanup);

describe("Darme de baja", () => {
  it("lista todo lo que pierde, incluida la cuenta si es su último negocio", async () => {
    render(<Pantalla />);
    expect(await screen.findByText(/Al darte de baja de Café Luna pierdes:/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Saldo: $125.50")).toBeInTheDocument();
    expect(screen.getByText("Café: 1 sello y 2 premios")).toBeInTheDocument();
    expect(screen.getByText("1 reclamación pendiente")).toBeInTheDocument();
    expect(screen.getByText("2 recomendaciones pendientes")).toBeInTheDocument();
    expect(screen.getByText("Tu cuenta de Mi Saldo Vip se elimina por completo.")).toBeInTheDocument();
  });

  it("sin pendientes no los menciona ni dice que se elimina la cuenta", async () => {
    m.vista.mockResolvedValue({ ...VISTA, tarjetas: [], reclamaciones_pendientes: 0, referidos_pendientes: 0, cuenta_se_elimina: false });
    render(<Pantalla />);
    await screen.findByText("Saldo: $125.50", {}, { timeout: 5000 });
    expect(screen.queryByText(/pendiente/)).toBeNull();
    expect(screen.queryByText(/se elimina por completo/)).toBeNull();
  });

  it("sin PIN no deja confirmar; con el PIN da de baja, cierra la sesión y lo confirma", async () => {
    m.baja.mockResolvedValue({ baja: true, cuenta_eliminada: false });
    render(<Pantalla />);
    await screen.findByText("Saldo: $125.50", {}, { timeout: 5000 });
    expect(boton()).toBeDisabled();
    fireEvent.change(pin(), { target: { value: "482916" } });
    fireEvent.click(boton());
    await waitFor(() => expect(m.baja).toHaveBeenCalledWith("482916"), { timeout: 5000 });
    expect(await screen.findByText("Tu baja quedó registrada", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(m.setSesion).toHaveBeenCalledWith(null);
  });

  it("PIN incorrecto: dice los intentos que quedan, borra el PIN y no cierra la sesión", async () => {
    m.baja.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto", message: "PIN incorrecto", intentos_restantes: 2 }));
    render(<Pantalla />);
    await screen.findByText("Saldo: $125.50", {}, { timeout: 5000 });
    fireEvent.change(pin(), { target: { value: "111111" } });
    fireEvent.click(boton());
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith(expect.any(String), { description: "Te quedan 2 intentos." }), { timeout: 5000 });
    expect(pin().value).toBe("");
    expect(m.setSesion).not.toHaveBeenCalled();
    expect(screen.queryByText("Tu baja quedó registrada")).toBeNull();
  });

  it("si la vista no carga avisa y no ofrece el botón", async () => {
    m.vista.mockRejectedValue(new Error("red"));
    render(<Pantalla />);
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("No se pudo cargar."), { timeout: 5000 });
    expect(screen.queryByText("Sí, darme de baja y perder mi saldo")).toBeNull();
  });
});
