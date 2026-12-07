import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/validaciones";
import { MIS_VALIDACIONES_KEY } from "@/lib/use-mis-validaciones";

// El titular de un teléfono responde si un negocio puede registrarlo con otro nombre: "Sí, soy yo" pide su PIN
// de acceso; "No soy yo" pregunta antes. PIN incorrecto dice los intentos; un 401 lo manda a iniciar sesión.
const m = vi.hoisted(() => ({ lista: vi.fn(), confirmar: vi.fn(), rechazar: vi.fn(), navegar: vi.fn(), estado: "autenticado" }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }), useNavigate: () => m.navegar }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ estado: m.estado }) }));
vi.mock("@/lib/api/enlaces", async (o) => ({ ...await o<typeof import("@/lib/api/enlaces")>(), misValidaciones: m.lista, confirmarMiValidacion: m.confirmar, rechazarMiValidacion: m.rechazar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const val = (id: string, extra: Record<string, unknown> = {}) => ({
  validacion_id: id, tipo: "cliente", estado: "pendiente", negocio: { negocio_id: "n1", nombre_comercial: "Café Luna" },
  nombre_capturado: { nombre: "Juana", apellido_paterno: "Ruiz", apellido_materno: null }, creado_en: "2026-12-05T18:00:00Z", expira_en: "2026-12-07T18:00:00Z", resuelto_en: null, ...extra,
});
let qc: QueryClient;
const pinta = () => { qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return render(<QueryClientProvider client={qc}><Pantalla /></QueryClientProvider>); };
const teclear = (pin: string) => { for (const d of pin) fireEvent.click(screen.getByRole("button", { name: d })); };

beforeEach(() => {
  vi.clearAllMocks();
  m.estado = "autenticado";
  m.lista.mockResolvedValue({ validaciones: [val("v1"), val("v2", { estado: "rechazada", negocio: { negocio_id: "n2", nombre_comercial: "Pan Sol" } })] });
});
afterEach(cleanup);

describe("Solicitudes por confirmar (titular)", () => {
  it("pendientes con quién, cómo y cuándo vence; las anteriores con su estado", async () => {
    pinta();
    expect(await screen.findByText("Café Luna quiere registrarte como cliente con el nombre Juana Ruiz.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/^Vence el /)).toBeInTheDocument();
    expect(screen.getByText("Anteriores")).toBeInTheDocument();
    expect(screen.getByText("Ya respondiste: dijiste que no eres tú.")).toBeInTheDocument();
  });

  it("sin pendientes lo dice; sin sesión manda a iniciar sesión y regresa aquí", async () => {
    m.lista.mockResolvedValue({ validaciones: [] });
    const { unmount } = pinta();
    expect(await screen.findByText("No tienes solicitudes por confirmar.", {}, { timeout: 5000 })).toBeInTheDocument();
    unmount();
    m.estado = "anonimo";
    pinta();
    expect(m.navegar).toHaveBeenCalledWith({ to: "/login", search: { volver: "/validaciones" }, replace: true });
    expect(m.lista).toHaveBeenCalledTimes(1);
  });

  it("'Sí, soy yo' pide el PIN de acceso, lo manda y marca la solicitud como respondida", async () => {
    m.confirmar.mockResolvedValue({ estado: "confirmada", tipo: "cliente" });
    pinta();
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    const confirmar = screen.getByText("Confirmar").closest("button")!;
    teclear("482");
    expect(confirmar).toBeDisabled();
    teclear("916");
    fireEvent.click(confirmar);
    await waitFor(() => expect(m.confirmar).toHaveBeenCalledWith("v1", "482916"), { timeout: 5000 });
    expect(await screen.findByText("Listo, ya eres cliente de Café Luna.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(qc.getQueryData<{ validaciones: { validacion_id: string; estado: string }[] }>(MIS_VALIDACIONES_KEY)?.validaciones.find((v) => v.validacion_id === "v1")?.estado).toBe("confirmada");
    expect(screen.getByText("No tienes solicitudes por confirmar.")).toBeInTheDocument();
  });

  it("PIN incorrecto: dice cuántos intentos quedan y borra el PIN", async () => {
    m.confirmar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto", intentos_restantes: 1 }));
    pinta();
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    teclear("111111");
    fireEvent.click(screen.getByText("Confirmar"));
    expect(await screen.findByText("PIN de acceso (6 dígitos) incorrecto, te queda 1 intento.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByLabelText("0 de 128 dígitos")).toBeInTheDocument();
  });

  it("sesión vencida al confirmar: manda a iniciar sesión", async () => {
    m.confirmar.mockRejectedValue(new ApiError(401, { codigo: "sesion_invalida" }));
    pinta();
    fireEvent.click(await screen.findByText("Sí, soy yo", {}, { timeout: 5000 }));
    teclear("482916");
    fireEvent.click(screen.getByText("Confirmar"));
    await waitFor(() => expect(m.navegar).toHaveBeenCalledWith({ to: "/login", search: { volver: "/validaciones" }, replace: true }), { timeout: 5000 });
  });

  it("'No soy yo' pregunta antes; al aceptar rechaza sin PIN y agradece", async () => {
    m.rechazar.mockResolvedValue({ estado: "rechazada", tipo: "cliente" });
    pinta();
    fireEvent.click((await screen.findAllByText("No soy yo", {}, { timeout: 5000 }))[0]!);
    const d = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(within(d).getByText(/Café Luna no te va a registrar/)).toBeInTheDocument();
    expect(m.rechazar).not.toHaveBeenCalled();
    fireEvent.click(within(d).getByText("No soy yo"));
    await waitFor(() => expect(m.rechazar).toHaveBeenCalledWith("v1"), { timeout: 5000 });
    expect(await screen.findByText("Gracias, avisamos al equipo de Mi Saldo Vip. No se creó nada.", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
