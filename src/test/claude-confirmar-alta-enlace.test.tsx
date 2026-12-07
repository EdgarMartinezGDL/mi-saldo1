import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/confirmar-alta";

// Enlace de WhatsApp para que el titular de un teléfono responda sin iniciar sesión: el token viaja en el
// fragmento (#t=), se quita de la URL al leerlo y se usa una sola vez; un enlace vencido o usado lo dice.
const m = vi.hoisted(() => ({ consultar: vi.fn(), confirmar: vi.fn(), rechazar: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }), Link: ({ children }: { children: ReactNode }) => <a href="/login">{children}</a> }));
vi.mock("@/lib/api/enlaces", async (o) => ({ ...await o<typeof import("@/lib/api/enlaces")>(), consultarValidacionEnlace: m.consultar, confirmarValidacionEnlace: m.confirmar, rechazarValidacionEnlace: m.rechazar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const TOKEN = "abcdefghijklmnopqrstuvwxyz0123";
const val = (extra: Record<string, unknown> = {}) => ({
  validacion_id: "v1", tipo: "cliente", estado: "pendiente", negocio: { negocio_id: "n1", nombre_comercial: "Café Luna" },
  nombre_capturado: { nombre: "Juana", apellido_paterno: "Ruiz", apellido_materno: null }, creado_en: "2026-12-05T18:00:00Z", expira_en: "2026-12-07T18:00:00Z", resuelto_en: null, ...extra,
});
const abrir = (hash: string) => { history.replaceState(null, "", `/confirmar-alta${hash}`); return render(<Pantalla />); };

beforeEach(() => {
  vi.clearAllMocks();
  m.consultar.mockResolvedValue(val());
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); });

describe("Confirmar alta por enlace", () => {
  it("lee el token del fragmento, lo quita de la URL y muestra la solicitud", async () => {
    abrir(`#t=${TOKEN}`);
    expect(await screen.findByText("Café Luna quiere registrarte como cliente con el nombre Juana Ruiz.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(m.consultar).toHaveBeenCalledWith(TOKEN);
    expect(window.location.hash).toBe("");
    expect(screen.getByText(/^Vence el /)).toBeInTheDocument();
  });

  it.each([[""], ["#t=corto"], ["#t=<script>alert(1)</script>xxxxxxxxxxxxxxxx"]])("sin token válido (%j) no consulta y dice que el enlace no sirve", async (hash) => {
    abrir(hash);
    expect(await screen.findByText("Este enlace no es válido.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(m.consultar).not.toHaveBeenCalled();
    expect(screen.getByText("Ir a Entrar")).toBeInTheDocument();
  });

  it("enlace vencido o usado: muestra el mensaje del servidor", async () => {
    const err = new ApiError(410, { codigo: "enlace_invalido" });
    m.consultar.mockRejectedValue(err);
    abrir(`#t=${TOKEN}`);
    expect(await screen.findByText(err.message, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Ir a Entrar")).toBeInTheDocument();
  });

  it("ya respondida: dice su estado y no ofrece botones", async () => {
    m.consultar.mockResolvedValue(val({ estado: "confirmada" }));
    abrir(`#t=${TOKEN}`);
    expect(await screen.findByText("Ya respondiste: confirmaste que eres tú.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText("Sí, soy yo")).toBeNull();
  });

  it("'Sí, soy yo' manda el mismo token una sola vez y confirma", async () => {
    m.confirmar.mockResolvedValue({ estado: "confirmada", tipo: "cliente" });
    abrir(`#t=${TOKEN}`);
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    expect(await screen.findByText("Listo, ya eres cliente de Café Luna.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(m.confirmar).toHaveBeenCalledWith(TOKEN);
    expect(m.confirmar).toHaveBeenCalledTimes(1);
  });

  it("'No soy yo' rechaza; un empleado confirmado recibe la invitación", async () => {
    m.rechazar.mockResolvedValue({ estado: "rechazada", tipo: "cliente" });
    const { unmount } = abrir(`#t=${TOKEN}`);
    fireEvent.click(await screen.findByText("No soy yo", {}, { timeout: 5000 }));
    expect(await screen.findByText("Gracias, avisamos al equipo de Mi Saldo Vip. No se creó nada.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(m.rechazar).toHaveBeenCalledWith(TOKEN);
    unmount();
    m.consultar.mockResolvedValue(val({ tipo: "empleado" }));
    m.confirmar.mockResolvedValue({ estado: "confirmada", tipo: "empleado" });
    abrir(`#t=${TOKEN}`);
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    expect(await screen.findByText("Te llegará una invitación por WhatsApp para crear tu PIN.", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("si el enlace venció mientras decidía lo dice; otro error deja reintentar", async () => {
    const vencido = new ApiError(410, { codigo: "enlace_invalido" });
    m.confirmar.mockRejectedValueOnce(new ApiError(500, {})).mockRejectedValueOnce(vencido);
    abrir(`#t=${TOKEN}`);
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.confirmar).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await waitFor(() => expect(screen.getByText("Sí, soy yo").closest("button")).not.toBeDisabled(), { timeout: 5000 });
    await act(async () => { fireEvent.click(screen.getByText("Sí, soy yo")); });
    expect(await screen.findByText(vencido.message, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText("Sí, soy yo")).toBeNull();
  });
});
