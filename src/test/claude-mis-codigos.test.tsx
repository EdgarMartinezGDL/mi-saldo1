import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TarjetaMisCodigos } from "@/components/cuenta/mis-codigos";
import { ApiError } from "@/lib/api/client";

// Cuenta → Mis PINes: ver con el PIN de acceso, cambiar acumulación o canje, y qué se borra si el PIN es incorrecto.
const m = vi.hoisted(() => ({ consultar: vi.fn(), cambiar: vi.fn(), mostrar: vi.fn(), guardarCopia: vi.fn(), toastError: vi.fn(), toastOk: vi.fn() }));
vi.mock("@/components/cuenta/cuenta-api", async (o) => ({ ...await o<typeof import("@/components/cuenta/cuenta-api")>(), consultarCodigos: m.consultar, cambiarCodigos: m.cambiar }));
vi.mock("@/components/cuenta/secciones", () => ({ Tarjeta: ({ children }: { children: ReactNode }) => <section>{children}</section>, useError: () => m.mostrar }));
vi.mock("@/lib/sin-conexion-sesion", () => ({ escritorCopia: () => m.guardarCopia }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: m.toastOk } }));

const datos = (extra = {}) => ({ codigo_acumulacion: "2580", tiene_codigo_canje: true, codigo_canje_requiere_cambio: false, codigo_canje_bloqueado_hasta: null, ...extra });
const boton = (texto: string | RegExp) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;
const inputs = () => Array.from(document.querySelectorAll("input"));
async function ver(pin = "582739") {
  fireEvent.change(inputs()[0] as HTMLInputElement, { target: { value: pin } });
  fireEvent.click(boton("Ver mis PINes"));
}
function escribirNuevo(nuevo: string, repite = nuevo) {
  const [a, b] = inputs();
  fireEvent.change(a as HTMLInputElement, { target: { value: nuevo } });
  fireEvent.change(b as HTMLInputElement, { target: { value: repite } });
  fireEvent.click(boton("Guardar"));
}

beforeEach(() => { vi.clearAllMocks(); m.consultar.mockResolvedValue(datos()); });
afterEach(cleanup);

describe("Mis PINes", () => {
  it("con el PIN de acceso muestra el de acumulación, oculta el de canje y guarda el de acumulación en la copia sin conexión", async () => {
    render(<TarjetaMisCodigos />);
    fireEvent.change(inputs()[0] as HTMLInputElement, { target: { value: "582" } });
    expect(boton("Ver mis PINes")).toBeDisabled();
    await ver();
    await screen.findByText("2580", {}, { timeout: 5000 });
    expect(screen.getByLabelText("Código oculto")).toHaveTextContent("••••");
    expect(m.consultar).toHaveBeenCalledWith("582739");
    expect(m.guardarCopia).toHaveBeenCalledWith({ codigo: "2580" });
  });
  it("PIN de acceso incorrecto: borra lo escrito y avisa", async () => {
    m.consultar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto" }));
    render(<TarjetaMisCodigos />);
    await ver("111111");
    await waitFor(() => expect(m.mostrar).toHaveBeenCalledOnce(), { timeout: 5000 });
    expect(inputs()[0]).toHaveValue("");
    expect(m.guardarCopia).not.toHaveBeenCalled();
  });
  it("si el de canje está bloqueado por intentos, abre directo el cambio de canje", async () => {
    m.consultar.mockResolvedValue(datos({ codigo_canje_requiere_cambio: true }));
    render(<TarjetaMisCodigos />);
    await ver();
    await screen.findByText(/está bloqueado por muchos intentos fallidos/, {}, { timeout: 5000 });
    expect(screen.getByText("Cambiar PIN de canje (4 dígitos)", { selector: "p" })).toBeInTheDocument();
  });
  it("no deja guardar si no coinciden o si es una secuencia o repetido", async () => {
    render(<TarjetaMisCodigos />);
    await ver(); await screen.findByText("2580", {}, { timeout: 5000 });
    fireEvent.click(boton("Cambiar PIN de acumulación (4 dígitos)"));
    escribirNuevo("1357", "1358");
    expect(m.toastError).toHaveBeenLastCalledWith("Los dos PINes (4 dígitos) no coinciden.");
    for (const trivial of ["4444", "3456", "9876"]) {
      escribirNuevo(trivial);
      expect(m.toastError).toHaveBeenLastCalledWith("Los códigos no pueden ser una secuencia (1234) ni repetir el mismo dígito (1111)");
    }
    expect(screen.queryByText("Sí, cambiar")).toBeNull();
    expect(m.cambiar).not.toHaveBeenCalled();
  });
  it("cambiar el de canje manda el PIN de acceso y solo el código de canje, y vuelve a consultar", async () => {
    m.cambiar.mockResolvedValue({ codigo_acumulacion_actualizado: false, codigo_canje_actualizado: true, advertencias: [] });
    render(<TarjetaMisCodigos />);
    await ver(); await screen.findByText("2580", {}, { timeout: 5000 });
    fireEvent.click(boton("Cambiar PIN de canje (4 dígitos)"));
    escribirNuevo("1379");
    fireEvent.click(await screen.findByText("Sí, cambiar", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.cambiar).toHaveBeenCalledWith({ pin: "582739", codigo_canje: "1379" }), { timeout: 5000 });
    await waitFor(() => expect(m.consultar).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("PIN de canje (4 dígitos) actualizado", expect.objectContaining({ description: expect.stringContaining("WhatsApp y correo") }));
  });
  it("si al guardar el PIN de acceso ya no es válido, oculta todo (vuelve a pedirlo)", async () => {
    m.cambiar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto" }));
    render(<TarjetaMisCodigos />);
    await ver(); await screen.findByText("2580", {}, { timeout: 5000 });
    fireEvent.click(boton("Cambiar PIN de acumulación (4 dígitos)"));
    escribirNuevo("1379");
    fireEvent.click(await screen.findByText("Sí, cambiar", {}, { timeout: 5000 }));
    await screen.findByText("Ver mis PINes", {}, { timeout: 5000 });
    expect(screen.queryByText("2580")).toBeNull();
    expect(inputs()[0]).toHaveValue("");
  });
});
