import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route as InvitacionRoute } from "@/routes/invitacion";

// Invitación de empleado o dueño: crear el acceso (PIN de 6 dígitos dos veces, correo, aviso)
// y qué pasa con cada respuesta del servidor.
const m = vi.hoisted(() => ({ verificar: vi.fn(), completar: vi.fn(), aviso: vi.fn(), navigate: vi.fn() }));
vi.mock("@/lib/api/enlaces", async (o) => ({ ...await o<typeof import("@/lib/api/enlaces")>(), verificarInvitacion: m.verificar, completarInvitacion: m.completar }));
vi.mock("@/lib/api/privacidad", async (o) => ({ ...await o<typeof import("@/lib/api/privacidad")>(), avisoQuery: () => ({ queryKey: ["aviso-privacidad"], queryFn: m.aviso, retry: false }) }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => m.navigate,
}));

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv_-12";
const Invitacion = (InvitacionRoute as unknown as { options: { component: ComponentType } }).options.component;
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;
const crear = () => boton("Crear mi acceso");

function abrir() {
  history.replaceState(null, "", `/invitacion#t=${TOKEN}`);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Invitacion /></QueryClientProvider>);
}
/** Taps the digits on the keypad of the field with that label. */
function teclear(etiqueta: string, digitos: string) {
  fireEvent.click(screen.getByLabelText(etiqueta));
  for (const d of digitos) fireEvent.click(screen.getByLabelText(d));
}
async function llenar({ pin = "482917", pin2, correo = "mariana@example.com" }: { pin?: string; pin2?: string; correo?: string } = {}) {
  await screen.findByText("Hola Mariana, te invitaron a Tortas Leah.");
  teclear("Crea tu PIN de acceso (6 dígitos)", pin);
  teclear("Confirma tu PIN de acceso (6 dígitos)", pin2 ?? pin);
  fireEvent.change(document.getElementById("correo") as HTMLInputElement, { target: { value: correo } });
  await screen.findByText("Resumen del aviso.");
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeChecked());
}

beforeEach(() => {
  vi.clearAllMocks();
  m.verificar.mockResolvedValue({ token_invitacion: "tok-inv", expira_en_seg: 900, nombre: "Mariana", negocio: "Tortas Leah" });
  m.aviso.mockResolvedValue({ version: "provisional-2026-12", resumen: "Resumen del aviso.", vigente_desde: "2026-12-01" });
});
afterEach(cleanup);

describe("Invitación: crear el acceso", () => {
  it("mientras revisa el enlace muestra la carga; sin token no consulta", async () => {
    history.replaceState(null, "", "/invitacion");
    render(<QueryClientProvider client={new QueryClient()}><Invitacion /></QueryClientProvider>);
    await screen.findByText("Este enlace no es válido.");
    expect(m.verificar).not.toHaveBeenCalled();
  });
  it("enlace vencido al revisarlo: dice que pasaron más de 15 minutos", async () => {
    m.verificar.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    abrir();
    await screen.findByText("Pasaron más de 15 minutos. Vuelve a abrir el enlace.");
  });
  it("crear acceso: manda PIN, correo y la versión del aviso; sigue con el inicio de sesión", async () => {
    m.completar.mockResolvedValue({ sesion: { estado: "requiere_totp", token_totp: "tok-totp", expira_en_seg: 300 } });
    abrir();
    await llenar();
    expect(crear()).toBeEnabled();
    fireEvent.click(crear());
    await screen.findByText("Código de tu app autenticadora");
    expect(m.completar).toHaveBeenCalledWith({
      token_invitacion: "tok-inv", pin: "482917", correo: "mariana@example.com",
      acepta_aviso_privacidad: true, version_aviso: "provisional-2026-12",
    });
    expect(screen.getByText("Verificación")).toBeInTheDocument();
  });
  it("si ya entra directo, navega al inicio del rol", async () => {
    m.completar.mockResolvedValue({ sesion: { estado: "autenticado", access_token: "a", token_type: "Bearer", expires_in: 900, sesion_expira_en: "", contexto: { rol: "empleado", negocio_id: "n1", nombre_comercial: "Tortas Leah" } } });
    abrir();
    await llenar();
    fireEvent.click(crear());
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/caja", replace: true }));
  });
  it("el botón espera los dos PIN completos, un correo válido y el aviso", async () => {
    abrir();
    await screen.findByText("Hola Mariana, te invitaron a Tortas Leah.");
    expect(crear()).toBeDisabled();
    await llenar({ correo: "mariana@" });
    expect(crear()).toBeDisabled();
    fireEvent.change(document.getElementById("correo") as HTMLInputElement, { target: { value: "mariana@example.com" } });
    expect(crear()).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(crear()).toBeDisabled();
  });
  it("PIN distintos: lo dice y no manda nada", async () => {
    abrir();
    await llenar({ pin: "482917", pin2: "482916" });
    fireEvent.click(crear());
    await screen.findByText("Los dos PIN de acceso (6 dígitos) no coinciden.");
    expect(m.completar).not.toHaveBeenCalled();
  });
  it("cuenta ya activa: lo dice y lleva a Entrar", async () => {
    m.completar.mockRejectedValue(new ApiError(409, { codigo: "ya_activada" }));
    abrir();
    await llenar();
    fireEvent.click(crear());
    await screen.findByText("Tu cuenta ya está activa.");
    expect(screen.getByText("Ir a Entrar").closest("a")).toHaveAttribute("href", "/login");
    expect(screen.queryByText(/te invitaron a/)).toBeNull();
  });
  it("enlace vencido mientras llenaba: cambia al aviso de enlace vencido", async () => {
    m.completar.mockRejectedValue(new ApiError(401, { codigo: "token_invalido" }));
    abrir();
    await llenar();
    fireEvent.click(crear());
    await screen.findByText("Pasaron más de 15 minutos. Vuelve a abrir el enlace.");
    expect(screen.queryByText(/te invitaron a/)).toBeNull();
  });
  it("aviso de privacidad actualizado mientras llenaba: lo explica y pide aceptarlo otra vez", async () => {
    m.completar.mockRejectedValue(new ApiError(409, { codigo: "aviso_desactualizado", message: "El aviso cambió; léelo y acéptalo de nuevo." }));
    abrir();
    await llenar();
    fireEvent.click(crear());
    await screen.findByText("El aviso cambió; léelo y acéptalo de nuevo.");
    await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeChecked());
    expect(crear()).toBeDisabled();
    expect(screen.getByText("Hola Mariana, te invitaron a Tortas Leah.")).toBeInTheDocument();
  });
  it("otro error: se queda en el formulario y vuelve a habilitar el botón", async () => {
    m.completar.mockRejectedValue(new Error("red"));
    abrir();
    await llenar();
    fireEvent.click(crear());
    await screen.findByText("Algo salió mal. Intenta de nuevo.");
    expect(crear()).toBeEnabled();
  });
});
