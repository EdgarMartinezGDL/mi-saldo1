// Claude (2026-11-28, backend 0080, D-4): cambiar un correo confirmado pide también el código del correo actual.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MisDatos } from "@/components/cuenta/secciones";

const m = vi.hoisted(() => ({ perfil: vi.fn(), solicitar: vi.fn(), confirmar: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => Promise<unknown>) => fn() }));
vi.mock("@/lib/use-desplazar", () => ({ useDesplazarAlAbrir: () => ({ current: null }) }));
vi.mock("@/components/cuenta/cuenta-api", async (o) => ({
  ...await o<typeof import("@/components/cuenta/cuenta-api")>(), miPerfil: m.perfil, solicitarCorreo: m.solicitar, confirmarCorreo: m.confirmar,
}));

const clients: QueryClient[] = [];
function cuenta() {
  const perfil = { correo: "ana@ejemplo.mx", correo_sin_confirmar: null };
  m.perfil.mockResolvedValue(perfil);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  client.setQueryData(["perfil"], perfil);
  render(<QueryClientProvider client={client}><MisDatos /></QueryClientProvider>);
}
async function pedir() {
  fireEvent.click(screen.getByRole("button", { name: "Cambiar correo" }));
  fireEvent.change(screen.getByLabelText("Correo nuevo"), { target: { value: "ana.luna@ejemplo.mx" } });
  fireEvent.change(screen.getByLabelText("PIN de acceso (6 dígitos)"), { target: { value: "492716" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
  await waitFor(() => expect(m.solicitar).toHaveBeenCalledWith("492716", "ana.luna@ejemplo.mx"));
}
beforeEach(() => { vi.clearAllMocks(); m.confirmar.mockResolvedValue({ correo: "ana.luna@ejemplo.mx" }); });
afterEach(() => { cleanup(); clients.splice(0).forEach((c) => c.clear()); });

describe("D-4 cambio de correo con el código del correo actual", () => {
  it("si el servidor lo pide, muestra los dos campos y no confirma hasta tener los dos", async () => {
    m.solicitar.mockResolvedValue({ correo: "ana.luna@ejemplo.mx", requiere_codigo_actual: true });
    cuenta(); await pedir();
    expect(await screen.findByText(/Escribe los dos códigos/)).toHaveTextContent("ana@ejemplo.mx");
    fireEvent.change(screen.getByLabelText("Código del correo nuevo"), { target: { value: "111111" } });
    const boton = () => screen.getAllByRole("button", { name: "Confirmar correo" }).at(-1)!;
    expect(boton()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Código de tu correo actual"), { target: { value: "222222" } });
    fireEvent.click(boton());
    await waitFor(() => expect(m.confirmar).toHaveBeenCalledWith("111111", "222222"));
  });

  it("si no lo pide (sin correo confirmado que reciba), queda un solo campo", async () => {
    m.solicitar.mockResolvedValue({ correo: "ana.luna@ejemplo.mx" });
    cuenta(); await pedir();
    expect(await screen.findByLabelText("Código del correo")).toBeInTheDocument();
    expect(screen.queryByLabelText("Código de tu correo actual")).toBeNull();
  });
});
