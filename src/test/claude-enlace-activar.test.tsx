import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTokenFragmento } from "@/components/enlace-ui";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/activar";

const m = vi.hoisted(() => ({ verificarEnlace: vi.fn(), solicitar: vi.fn(), verificarCodigo: vi.fn() }));
vi.mock("@/lib/api/enlaces", () => ({ verificarEnlaceActivacion: m.verificarEnlace, solicitarCodigoActivacion: m.solicitar, verificarCodigoActivacion: m.verificarCodigo }));
vi.mock("@/components/completar-activacion", () => ({ CompletarActivacion: ({ token }: { token: string }) => <p>Formulario con {token}</p> }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv_-12";
const Activar = (Route as unknown as { options: { component: ComponentType } }).options.component;
beforeEach(() => { vi.clearAllMocks(); history.replaceState(null, "", "/"); });
afterEach(cleanup);

describe("useTokenFragmento", () => {
  it("lee el token de #t= y lo borra de la barra y del historial", async () => {
    history.replaceState(null, "", `/activar#t=${TOKEN}`);
    const { result } = renderHook(useTokenFragmento);
    await waitFor(() => expect(result.current).toBe(TOKEN));
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/activar");
  });
  it("un token con caracteres raros o corto se descarta (null), y también se borra", async () => {
    for (const malo of ["corto", "<script>alert(1)</script>aaaaaaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaa%20bbb"]) {
      history.replaceState(null, "", `/activar#t=${malo}`);
      const { result, unmount } = renderHook(useTokenFragmento);
      await waitFor(() => expect(result.current).toBeNull());
      expect(window.location.hash).toBe("");
      unmount();
    }
  });
});

describe("Activar desde el enlace de WhatsApp", () => {
  it("enlace válido: lo cambia por el token de activación y abre el formulario", async () => {
    m.verificarEnlace.mockResolvedValue({ token_activacion: "tok-act", expira_en_seg: 900 });
    history.replaceState(null, "", `/activar#t=${TOKEN}`);
    render(<Activar />);
    await screen.findByText("Formulario con tok-act");
    expect(m.verificarEnlace).toHaveBeenCalledWith(TOKEN);
  });
  it("enlace vencido: lo explica y ofrece pedir un código", async () => {
    m.verificarEnlace.mockRejectedValue(new ApiError(400, { codigo: "token_invalido" }));
    history.replaceState(null, "", `/activar#t=${TOKEN}`);
    render(<Activar />);
    await screen.findByText("Pasaron más de 15 minutos. Vuelve a abrir el enlace o pide un código.");
    expect(screen.getByText("Ir a Entrar").closest("a")).toHaveAttribute("href", "/login");
  });
  it("sin enlace no consulta nada; pedir código exige 10 dígitos y manda E.164", async () => {
    render(<Activar />);
    await screen.findByText("Este enlace no es válido.");
    expect(m.verificarEnlace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("¿No tienes enlace? Pide un código"));
    const tel = screen.getByLabelText("Teléfono (10 dígitos)");
    fireEvent.change(tel, { target: { value: "55 12a34" } });
    expect(tel).toHaveValue("55 1234");
    fireEvent.click(screen.getByText("Enviar código"));
    await screen.findByText("Escribe los 10 dígitos de tu teléfono.");
    expect(m.solicitar).not.toHaveBeenCalled();
    m.solicitar.mockResolvedValue({});
    fireEvent.change(tel, { target: { value: "55 1234 5678" } });
    fireEvent.click(screen.getByText("Enviar código"));
    await screen.findByText("Código que te llegó (6 dígitos)");
    expect(m.solicitar).toHaveBeenCalledWith("+525512345678");
    expect(screen.queryByText("Escribe los 10 dígitos de tu teléfono.")).toBeNull();
  });
});
