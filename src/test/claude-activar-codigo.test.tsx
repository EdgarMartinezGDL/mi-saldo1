import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route as ActivarRoute } from "@/routes/activar";

// Activar cuenta sin enlace: pedir un código por WhatsApp con el teléfono, escribirlo y
// seguir a crear el acceso; errores de teléfono, código incorrecto y tiempo vencido.
const m = vi.hoisted(() => ({ verificarEnlace: vi.fn(), solicitar: vi.fn(), verificarCodigo: vi.fn() }));
vi.mock("@/lib/api/enlaces", () => ({ verificarEnlaceActivacion: m.verificarEnlace, solicitarCodigoActivacion: m.solicitar, verificarCodigoActivacion: m.verificarCodigo }));
vi.mock("@/components/completar-activacion", () => ({
  CompletarActivacion: ({ token, onExpirado }: { token: string; onExpirado: (m: string) => void }) =>
    <div><p>Crear acceso con {token}</p><button onClick={() => onExpirado("Pasaron más de 15 minutos.")}>Simular vencido</button></div>,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

const Activar = (ActivarRoute as unknown as { options: { component: ComponentType } }).options.component;
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;

async function aSolicitar() {
  history.replaceState(null, "", "/activar");
  render(<Activar />);
  fireEvent.click(await screen.findByText("¿No tienes enlace? Pide un código"));
}
async function aCodigo() {
  m.solicitar.mockResolvedValue({});
  await aSolicitar();
  fireEvent.change(screen.getByLabelText("Teléfono (10 dígitos)"), { target: { value: "55 1234 5678" } });
  fireEvent.click(boton("Enviar código"));
  await screen.findByText("Código que te llegó (6 dígitos)");
}
const teclear = (d: string) => { for (const c of d) fireEvent.click(screen.getByLabelText(c)); };

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Activar con código", () => {
  it("teléfono: solo dígitos y espacios; con menos de 10 lo dice sin llamar al servidor", async () => {
    await aSolicitar();
    const tel = screen.getByLabelText("Teléfono (10 dígitos)") as HTMLInputElement;
    fireEvent.change(tel, { target: { value: "55-12ab 34" } });
    expect(tel.value).toBe("5512 34");
    fireEvent.click(boton("Enviar código"));
    expect(await screen.findByText("Escribe los 10 dígitos de tu teléfono.")).toBeInTheDocument();
    expect(m.solicitar).not.toHaveBeenCalled();
  });
  it("pide el código con el teléfono en formato internacional y sigue al código", async () => {
    await aCodigo();
    expect(m.solicitar).toHaveBeenCalledWith("+525512345678");
    expect(screen.queryByText("Escribe los 10 dígitos de tu teléfono.")).toBeNull();
  });
  it("código de 6 dígitos → crear acceso con el token que devuelve el servidor", async () => {
    m.verificarCodigo.mockResolvedValue({ token_activacion: "tok-act" });
    await aCodigo();
    const continuar = boton("Continuar");
    teclear("12345");
    expect(continuar).toBeDisabled();
    teclear("6");
    fireEvent.click(continuar);
    expect(await screen.findByText("Crear acceso con tok-act")).toBeInTheDocument();
    expect(m.verificarCodigo).toHaveBeenCalledWith("+525512345678", "123456");
  });
  it("código incorrecto: lo dice y deja corregir", async () => {
    m.verificarCodigo.mockRejectedValue(new ApiError(422, { codigo: "codigo_invalido" }));
    await aCodigo();
    teclear("000000");
    fireEvent.click(boton("Continuar"));
    expect(await screen.findByText("El código no es correcto.")).toBeInTheDocument();
    await waitFor(() => expect(boton("Continuar")).toBeEnabled());
  });
  it("error al pedir el código: mensaje del servidor y se queda en el teléfono", async () => {
    m.solicitar.mockRejectedValue(new ApiError(429, { codigo: "demasiados_intentos" }, 60));
    await aSolicitar();
    fireEvent.change(screen.getByLabelText("Teléfono (10 dígitos)"), { target: { value: "5512345678" } });
    fireEvent.click(boton("Enviar código"));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByLabelText("Teléfono (10 dígitos)")).toBeInTheDocument();
  });
  it("si el acceso vence al crearlo, regresa al aviso con la opción de pedir código", async () => {
    m.verificarCodigo.mockResolvedValue({ token_activacion: "tok-act" });
    await aCodigo();
    teclear("123456");
    fireEvent.click(boton("Continuar"));
    fireEvent.click(await screen.findByText("Simular vencido"));
    expect(await screen.findByText("Pasaron más de 15 minutos.")).toBeInTheDocument();
    expect(screen.getByText("¿No tienes enlace? Pide un código")).toBeInTheDocument();
  });
  it("enlace vencido al abrirlo: mensaje propio y ofrece pedir código", async () => {
    m.verificarEnlace.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    history.replaceState(null, "", "/activar#t=AbCdEfGhIjKlMnOpQrStUv_-12");
    render(<Activar />);
    expect(await screen.findByText("Pasaron más de 15 minutos. Vuelve a abrir el enlace o pide un código.")).toBeInTheDocument();
    expect(m.verificarEnlace).toHaveBeenCalledWith("AbCdEfGhIjKlMnOpQrStUv_-12");
  });
});
