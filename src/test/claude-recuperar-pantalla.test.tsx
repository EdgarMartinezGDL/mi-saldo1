import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/recuperar";

// "Olvidé mi PIN de acceso": teléfono → código por el canal elegido → (si la cuenta pide dos canales, el otro)
// → PIN nuevo sin secuencias ni repetidos (y PIN de canje opcional). Si el tiempo de recuperación vence, vuelve
// a empezar. El teléfono prellenado llega por sessionStorage y se borra al leerlo.
const m = vi.hoisted(() => ({ solicitar: vi.fn(), verificar: vi.fn(), completar: vi.fn(), toastOk: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }), Link: ({ children }: { children: ReactNode }) => <a href="/login">{children}</a> }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: vi.fn() } }));
vi.mock("@/components/continuar-sesion", () => ({ ContinuarSesion: () => <p>continuar sesión</p> }));
vi.mock("@/lib/api/recuperacion", async (o) => ({ ...await o<typeof import("@/lib/api/recuperacion")>(), solicitarRecuperacion: m.solicitar, verificarRecuperacion: m.verificar, completarRecuperacion: m.completar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const VERIF = { token_recuperacion: "tok-1", expira_en_seg: 600, canales_verificados: ["whatsapp"], canales_requeridos: 1, puede_restablecer_pin: true, puede_cambiar_codigo_canje: false };
const escribe = (etiqueta: string | RegExp, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
const pedirCodigo = async (tel = "3312345678") => {
  escribe("Teléfono (10 dígitos)", tel);
  fireEvent.click(screen.getByText("Enviar código"));
  await screen.findByLabelText("Código de 6 dígitos", {}, { timeout: 5000 });
};
const verificar = async (codigo = "123456") => {
  escribe("Código de 6 dígitos", codigo);
  fireEvent.click(screen.getByText("Verificar"));
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  m.solicitar.mockResolvedValue({ mensaje: "Si el número está registrado, te enviamos un código." });
  m.verificar.mockResolvedValue(VERIF);
  m.completar.mockResolvedValue({ restablecido: true, sesiones_cerradas: 2, codigo_canje_actualizado: false, codigo_canje_restringido_hasta: null, sesion: { estado: "autenticado" } });
});
afterEach(cleanup);

describe("Olvidé mi PIN de acceso", () => {
  it("el teléfono prellenado llega por sessionStorage y se borra al leerlo", () => {
    sessionStorage.setItem("misaldo.telefono-prellenado", "3312345678");
    render(<Pantalla />);
    expect((screen.getByLabelText("Teléfono (10 dígitos)") as HTMLInputElement).value).toBe("3312345678");
    expect(sessionStorage.getItem("misaldo.telefono-prellenado")).toBeNull();
  });

  it("pide el código por correo si se elige, en E.164; el mensaje no dice si el número existe", async () => {
    render(<Pantalla />);
    fireEvent.click(screen.getByText("Correo"));
    await pedirCodigo();
    expect(m.solicitar).toHaveBeenCalledWith("+523312345678", "correo");
    expect(screen.getByText("Si el número está registrado, te enviamos un código.")).toBeInTheDocument();
  });

  it("código incorrecto muestra el texto del servidor y no avanza", async () => {
    m.verificar.mockRejectedValue(new ApiError(422, { codigo: "codigo_invalido", message: "Código incorrecto. Te quedan 2 intentos" }));
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    expect(await screen.findByRole("alert", {}, { timeout: 5000 })).toHaveTextContent("Código incorrecto. Te quedan 2 intentos");
    expect(screen.getByLabelText("Código de 6 dígitos")).toBeInTheDocument();
  });

  it("si la cuenta pide dos canales, después de WhatsApp pide el correo", async () => {
    m.verificar.mockResolvedValueOnce({ ...VERIF, canales_requeridos: ["whatsapp", "correo"], puede_restablecer_pin: false });
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    expect(await screen.findByText("Por seguridad, tu cuenta también pide el código por correo", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Correo").closest("button")).toHaveAttribute("aria-pressed", "true");
    await pedirCodigo();
    expect(m.solicitar).toHaveBeenLastCalledWith("+523312345678", "correo");
  });

  it("un aviso del servidor (p. ej. cuenta bloqueada) se muestra y no deja seguir", async () => {
    m.verificar.mockResolvedValue({ ...VERIF, puede_restablecer_pin: false, aviso: "Tu cuenta está en revisión: escribe a soporte." });
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    expect(await screen.findByText("Tu cuenta está en revisión: escribe a soporte.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByLabelText("PIN de acceso nuevo (6 dígitos)")).toBeNull();
  });

  it.each([["111111"], ["123456"], ["987654"]])("PIN simple %s: lo explica y no deja guardar", async (pin) => {
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    await screen.findByLabelText("PIN de acceso nuevo (6 dígitos)", {}, { timeout: 5000 });
    escribe("PIN de acceso nuevo (6 dígitos)", pin);
    escribe("Confirma el PIN de acceso nuevo (6 dígitos)", pin);
    expect(screen.getByText("Usa 6 dígitos sin secuencias (123456) ni repetidos (111111).")).toBeInTheDocument();
    expect(screen.getByText("Guardar PIN de acceso nuevo").closest("button")).toBeDisabled();
  });

  it("PIN que no coincide lo dice; con canje permitido lo manda junto y avisa la restricción", async () => {
    m.verificar.mockResolvedValue({ ...VERIF, puede_cambiar_codigo_canje: true });
    m.completar.mockResolvedValue({ restablecido: true, sesiones_cerradas: 1, codigo_canje_actualizado: true, codigo_canje_restringido_hasta: "2026-12-07T18:00:00Z", sesion: { estado: "autenticado" } });
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    await screen.findByLabelText("PIN de acceso nuevo (6 dígitos)", {}, { timeout: 5000 });
    escribe("PIN de acceso nuevo (6 dígitos)", "482916");
    escribe("Confirma el PIN de acceso nuevo (6 dígitos)", "482917");
    expect(screen.getByText("Los dos PIN de acceso (6 dígitos) no coinciden.")).toBeInTheDocument();
    escribe("Confirma el PIN de acceso nuevo (6 dígitos)", "482916");
    escribe("PIN de canje nuevo (4 dígitos)", "73");
    expect(screen.getByText("Guardar PIN de acceso nuevo").closest("button")).toBeDisabled();
    escribe("PIN de canje nuevo (4 dígitos)", "7351");
    fireEvent.click(screen.getByText("Guardar PIN de acceso nuevo"));
    await waitFor(() => expect(m.completar).toHaveBeenCalledWith({ token_recuperacion: "tok-1", pin: "482916", codigo_canje: "7351" }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Listo: tu PIN de acceso (6 dígitos) se cambió. Cerramos tu sesión en los demás dispositivos (1)");
    expect(await screen.findByText(/^Por seguridad, podrás cambiar tu PIN de canje \(4 dígitos\) después del/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("continuar sesión")).toBeInTheDocument();
  });

  it("sin permiso de canje no muestra ese campo ni lo manda", async () => {
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    await screen.findByLabelText("PIN de acceso nuevo (6 dígitos)", {}, { timeout: 5000 });
    expect(screen.queryByLabelText("PIN de canje nuevo (4 dígitos)")).toBeNull();
    escribe("PIN de acceso nuevo (6 dígitos)", "482916");
    escribe("Confirma el PIN de acceso nuevo (6 dígitos)", "482916");
    fireEvent.click(screen.getByText("Guardar PIN de acceso nuevo"));
    await waitFor(() => expect(m.completar).toHaveBeenCalledWith({ token_recuperacion: "tok-1", pin: "482916" }), { timeout: 5000 });
  });

  it("si el tiempo de recuperación terminó, vuelve al inicio y lo explica", async () => {
    m.completar.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    render(<Pantalla />);
    await pedirCodigo();
    await verificar();
    await screen.findByLabelText("PIN de acceso nuevo (6 dígitos)", {}, { timeout: 5000 });
    escribe("PIN de acceso nuevo (6 dígitos)", "482916");
    escribe("Confirma el PIN de acceso nuevo (6 dígitos)", "482916");
    fireEvent.click(screen.getByText("Guardar PIN de acceso nuevo"));
    expect(await screen.findByText("El tiempo para recuperar tu acceso terminó. Empieza de nuevo", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByLabelText("Teléfono (10 dígitos)")).toBeInTheDocument();
  });
});

// O-7 (2026-12-19): antes se cortaba a "5233123456" y el backend respondía 400 ("Revisa los datos del formulario").
describe("Olvidé mi PIN: celular pegado con lada (O-7)", () => {
  it("'+52 33 1234 5678' queda en los 10 dígitos y se pide con el número correcto", async () => {
    render(<Pantalla />);
    await pedirCodigo("+52 33 1234 5678");
    expect((m.solicitar.mock.calls[0] ?? [])[0]).toBe("+523312345678");
  });
});
