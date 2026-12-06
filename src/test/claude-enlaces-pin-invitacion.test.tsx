import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route as RestablecerRoute } from "@/routes/restablecer-pin";
import { Route as InvitacionRoute } from "@/routes/invitacion";

// Enlaces de WhatsApp: restablecer el PIN de acceso (lo manda Staff) y la invitación de empleado o dueño.
const m = vi.hoisted(() => ({ consultaRest: vi.fn(), completarRest: vi.fn(), verificarInv: vi.fn() }));
vi.mock("@/lib/api/recuperacion", async (o) => ({ ...await o<typeof import("@/lib/api/recuperacion")>(), consultarRestablecimiento: m.consultaRest, completarRestablecimiento: m.completarRest }));
vi.mock("@/lib/api/enlaces", async (o) => ({ ...await o<typeof import("@/lib/api/enlaces")>(), verificarInvitacion: m.verificarInv, completarInvitacion: vi.fn() }));
vi.mock("@/lib/api/privacidad", async (o) => ({ ...await o<typeof import("@/lib/api/privacidad")>(), useConsentimiento: () => ({ aviso: false, setAviso: vi.fn(), version: "v1", setVersion: vi.fn(), desactualizado: () => false }) }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv_-12";
const pantalla = (r: unknown) => (r as { options: { component: ComponentType } }).options.component;
const Restablecer = pantalla(RestablecerRoute);
const Invitacion = pantalla(InvitacionRoute);
const conToken = (ruta: string) => history.replaceState(null, "", `${ruta}#t=${TOKEN}`);
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;
const escribir = (id: string, v: string) => fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value: v } });

beforeEach(() => { vi.clearAllMocks(); history.replaceState(null, "", "/"); });
afterEach(cleanup);

describe("Restablecer PIN de acceso (enlace de Staff)", () => {
  it("saluda por nombre, exige 6 dígitos iguales, guarda y lleva a Entrar", async () => {
    m.consultaRest.mockResolvedValue({ nombre: "Beto", expira_en: "2026-12-06T00:00:00Z" });
    m.completarRest.mockResolvedValue({ restablecido: true, sesiones_cerradas: 2 });
    conToken("/restablecer-pin"); render(<Restablecer />);
    await screen.findByText("Hola Beto", {}, { timeout: 5000 });
    expect(m.consultaRest).toHaveBeenCalledWith(TOKEN);
    const guardar = boton("Guardar PIN de acceso (6 dígitos)");
    escribir("rest-pin", "48291"); escribir("rest-repite", "48291"); expect(guardar).toBeDisabled();
    escribir("rest-pin", "482917"); escribir("rest-repite", "482916"); expect(guardar).toBeDisabled();
    escribir("rest-repite", "482917"); expect(guardar).toBeEnabled();
    fireEvent.click(guardar);
    await screen.findByText("Listo. Tu PIN de acceso (6 dígitos) se cambió y cerramos tus sesiones abiertas.", {}, { timeout: 5000 });
    expect(m.completarRest).toHaveBeenCalledWith(TOKEN, "482917");
    expect(screen.getByText("Entrar").closest("a")).toHaveAttribute("href", "/login");
  });
  it("enlace vencido o usado (401): lo dice sin mostrar el formulario", async () => {
    m.consultaRest.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    conToken("/restablecer-pin"); render(<Restablecer />);
    await screen.findByText("Este enlace no es válido o ya venció. Pide a soporte de Mi Saldo Vip uno nuevo.", {}, { timeout: 5000 });
    expect(document.getElementById("rest-pin")).toBeNull();
  });
  it("sin red al revisar el enlace ofrece reintentar", async () => {
    m.consultaRest.mockRejectedValueOnce(new ApiError(0, { codigo: "sin_conexion" })).mockResolvedValueOnce({ nombre: "Beto", expira_en: "" });
    conToken("/restablecer-pin"); render(<Restablecer />);
    fireEvent.click(await screen.findByText("Reintentar", {}, { timeout: 5000 }));
    await screen.findByText("Hola Beto", {}, { timeout: 5000 });
  });
  it("si el enlace vence mientras escribía (401 al guardar), cambia al aviso de enlace vencido", async () => {
    m.consultaRest.mockResolvedValue({ nombre: "Beto", expira_en: "" });
    m.completarRest.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    conToken("/restablecer-pin"); render(<Restablecer />);
    await screen.findByText("Hola Beto", {}, { timeout: 5000 });
    escribir("rest-pin", "482917"); escribir("rest-repite", "482917");
    fireEvent.click(boton("Guardar PIN de acceso (6 dígitos)"));
    await screen.findByText(/no es válido o ya venció/, {}, { timeout: 5000 });
  });
  it("sin token en el enlace no consulta nada", async () => {
    render(<Restablecer />);
    await screen.findByText(/no es válido o ya venció/, {}, { timeout: 5000 });
    expect(m.consultaRest).not.toHaveBeenCalled();
  });
});

describe("Invitación (empleado o dueño)", () => {
  it("con enlace válido saluda con el nombre y el negocio", async () => {
    m.verificarInv.mockResolvedValue({ token_invitacion: "tok-inv", expira_en_seg: 900, nombre: "Mariana", negocio: "Tortas Leah" });
    conToken("/invitacion"); render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Invitacion /></QueryClientProvider>);
    await screen.findByText("Hola Mariana, te invitaron a Tortas Leah.", {}, { timeout: 5000 });
    expect(m.verificarInv).toHaveBeenCalledWith(TOKEN);
    expect(window.location.hash).toBe("");
  });
  it("enlace inválido: aviso y botón a Entrar, sin formulario", async () => {
    m.verificarInv.mockRejectedValue(new ApiError(400, { codigo: "enlace_invalido" }));
    conToken("/invitacion"); render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Invitacion /></QueryClientProvider>);
    await screen.findByText("Ir a Entrar", {}, { timeout: 5000 });
    expect(screen.queryByText(/te invitaron a/)).toBeNull();
  });
});
