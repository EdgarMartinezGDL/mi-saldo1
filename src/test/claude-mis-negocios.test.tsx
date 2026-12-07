import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { ContextoDisponible } from "@/lib/api/auth";
import { NegociosCliente, useMisNegocios } from "@/components/mis-negocios";

// "Mis negocios": cambiar de negocio o de perfil sin cerrar sesión (PIN o TOTP si los pide,
// intentos, espera por 429, sesión vencida) y los botones de negocios de cliente en Inicio (U-11).
const m = vi.hoisted(() => ({
  contextos: vi.fn(), cambiar: vi.fn(), navigate: vi.fn(), updateBusiness: vi.fn(),
  ok: vi.fn(), error: vi.fn(), sitio: "desarrollo" as "admin" | "publico" | "desarrollo",
}));
vi.mock("@/lib/api/auth", () => ({ contextos: m.contextos, cambiarContexto: m.cambiar }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => m.navigate }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ estado: "autenticado" }) }));
const miSaldo = { updateBusiness: m.updateBusiness };
vi.mock("@/components/misaldo-provider", () => ({ useMiSaldo: () => miSaldo }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("sonner", () => ({ toast: { success: m.ok, error: m.error } }));
vi.mock("@/lib/sitio", async (o) => ({ ...await o<typeof import("@/lib/sitio")>(), sitioActual: () => m.sitio }));

const ctx = (c: Partial<ContextoDisponible> & Pick<ContextoDisponible, "rol">): ContextoDisponible =>
  ({ negocio_id: null, nombre_comercial: null, actual: false, requiere_pin: false, requiere_totp: false, ...c });
const tortas = ctx({ rol: "cliente", negocio_id: "n1", nombre_comercial: "Tortas Leah", actual: true });
const cafe = ctx({ rol: "cliente", negocio_id: "n2", nombre_comercial: "Café Lupita" });
const duenoPin = ctx({ rol: "dueno", negocio_id: "n1", nombre_comercial: "Tortas Leah", requiere_pin: true });
const staff = ctx({ rol: "staff", requiere_totp: true });
const sesion = (rol: ContextoDisponible["rol"], nombre: string | null) =>
  ({ access_token: "a", token_type: "Bearer", expires_in: 900, sesion_expira_en: "", contexto: { rol, negocio_id: null, nombre_comercial: nombre } });

let qc: QueryClient;
function Abrir() {
  const { abrir, varios, dialogo } = useMisNegocios();
  return <><button onClick={abrir}>Abrir selector</button><span>{varios ? "varios" : "uno"}</span>{dialogo}</>;
}
async function abrirSelector(lista: ContextoDisponible[], varios = lista.length > 1) {
  m.contextos.mockResolvedValue({ contextos: lista });
  render(<QueryClientProvider client={qc}><Abrir /></QueryClientProvider>);
  await waitFor(() => expect(qc.getQueryData(["contextos"])).toBeDefined());
  expect(screen.getByText(varios ? "varios" : "uno")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Abrir selector"));
  return within(await screen.findByRole("dialog"));
}
const pinInput = () => document.querySelector('input[autocomplete="current-password"]') as HTMLInputElement;
const codigoInput = () => document.querySelector('input[autocomplete="one-time-code"]') as HTMLInputElement;
const cambiarBtn = (d: ReturnType<typeof within>) => d.getByText(/^(Cambiar|Cambiando…|Espera \d+ s)$/, { selector: "button" }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  m.sitio = "desarrollo";
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Mis negocios (selector)", () => {
  it("lista los perfiles; el actual no se puede elegir", async () => {
    const d = await abrirSelector([tortas, cafe, duenoPin]);
    expect(d.getByText("Tortas Leah · Cliente").closest("button")).toBeDisabled();
    expect(d.getByText("Tortas Leah · Cliente").closest("button")).toHaveAttribute("aria-current", "true");
    expect(d.getByText("Café Lupita · Cliente").closest("button")).toBeEnabled();
    expect(d.getByText("Tortas Leah · Dueño")).toBeInTheDocument();
  });
  it("sitio público: oculta Staff; con un solo perfil no hay 'varios'", async () => {
    m.sitio = "publico";
    const d = await abrirSelector([tortas, staff], false);
    expect(d.queryByText("Staff Mi Saldo Vip")).toBeNull();
  });
  it("sin PIN ni TOTP: cambia de una vez, borra la caché y va al inicio del rol", async () => {
    m.cambiar.mockResolvedValue(sesion("cliente", "Café Lupita"));
    const d = await abrirSelector([tortas, cafe]);
    const limpiar = vi.spyOn(qc, "clear");
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
    expect(m.cambiar).toHaveBeenCalledWith({ rol: "cliente", negocio_id: "n2" });
    expect(limpiar).toHaveBeenCalled();
    expect(m.updateBusiness).toHaveBeenCalledWith({ name: "Café Lupita", logo: null });
    expect(m.ok).toHaveBeenCalledWith("Ahora estás en Café Lupita · Cliente");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("con PIN: pide el PIN, lo manda y entra al panel", async () => {
    m.cambiar.mockResolvedValue(sesion("dueno", "Tortas Leah"));
    const d = await abrirSelector([tortas, duenoPin]);
    fireEvent.click(d.getByText("Tortas Leah · Dueño"));
    expect(m.cambiar).not.toHaveBeenCalled();
    expect(cambiarBtn(d)).toBeDisabled();
    fireEvent.change(pinInput(), { target: { value: "482" } });
    expect(cambiarBtn(d)).toBeDisabled();
    fireEvent.change(pinInput(), { target: { value: "482917" } });
    fireEvent.click(cambiarBtn(d));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/panel", replace: true }));
    expect(m.cambiar).toHaveBeenCalledWith({ rol: "dueno", negocio_id: "n1", pin: "482917" });
  });
  it("PIN incorrecto: limpia el campo y dice los intentos que quedan", async () => {
    m.cambiar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto", intentos_restantes: 1 }));
    const d = await abrirSelector([tortas, duenoPin]);
    fireEvent.click(d.getByText("Tortas Leah · Dueño"));
    fireEvent.change(pinInput(), { target: { value: "000000" } });
    fireEvent.click(cambiarBtn(d));
    expect(await d.findByRole("alert")).toHaveTextContent("PIN de acceso (6 dígitos) incorrecto. Te queda 1 intento.");
    expect(pinInput().value).toBe("");
  });
  it("Staff con TOTP: solo dígitos; con respaldo manda el código en mayúsculas", async () => {
    m.cambiar.mockRejectedValueOnce(new ApiError(422, { codigo: "codigo_incorrecto", intentos_restantes: 3 }))
      .mockResolvedValueOnce(sesion("staff", null));
    const d = await abrirSelector([tortas, staff]);
    fireEvent.click(d.getByText("Staff Mi Saldo Vip"));
    fireEvent.change(codigoInput(), { target: { value: "12ab3456" } });
    expect(codigoInput().value).toBe("123456");
    fireEvent.click(cambiarBtn(d));
    expect(await d.findByRole("alert")).toHaveTextContent("El código no es correcto. Te quedan 3 intentos.");
    expect(m.cambiar).toHaveBeenLastCalledWith({ rol: "staff", negocio_id: null, codigo_totp: "123456" });
    fireEvent.click(d.getByText("Usar un código de respaldo"));
    fireEvent.change(codigoInput(), { target: { value: "abcd" } });
    expect(cambiarBtn(d)).toBeDisabled();
    fireEvent.change(codigoInput(), { target: { value: " abcde-fghj" } });
    fireEvent.click(cambiarBtn(d));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/staff", replace: true }));
    expect(m.cambiar).toHaveBeenLastCalledWith({ rol: "staff", negocio_id: null, codigo_respaldo: "ABCDE-FGHJ" });
  });
  it("el servidor pide PIN aunque la lista no lo decía: lo agrega al formulario", async () => {
    m.cambiar.mockRejectedValueOnce(new ApiError(403, { codigo: "requiere_pin" }));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    expect(await d.findByText("Escribe tu PIN de acceso (6 dígitos) para continuar.")).toBeInTheDocument();
    expect(pinInput()).not.toBeNull();
  });
  it("el servidor pide TOTP aunque la lista no lo decía", async () => {
    m.cambiar.mockRejectedValueOnce(new ApiError(403, { codigo: "requiere_totp" }));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    expect(await d.findByText("Escribe el código de tu app autenticadora.")).toBeInTheDocument();
    expect(codigoInput()).not.toBeNull();
  });
  it("negocio que ya no está disponible: vuelve a la lista y la recarga", async () => {
    m.cambiar.mockRejectedValue(new ApiError(403, { codigo: "contexto_no_disponible" }));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    expect(await d.findByText("Ya no tienes acceso a ese negocio.")).toBeInTheDocument();
    await waitFor(() => expect(m.contextos).toHaveBeenCalledTimes(2));
  });
  it("Staff sin app registrada: explica qué hacer", async () => {
    m.cambiar.mockRejectedValue(new ApiError(403, { codigo: "requiere_enrolamiento_totp" }));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    expect(await d.findByText("Cierra sesión y entra como Staff para registrar tu app.")).toBeInTheDocument();
  });
  it("ya estaba en ese perfil (mismo_contexto): solo cierra", async () => {
    m.cambiar.mockRejectedValue(new ApiError(409, { codigo: "mismo_contexto" }));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(m.navigate).not.toHaveBeenCalled();
  });
  it("sesión vencida (401): cierra y lleva a Entrar", async () => {
    m.cambiar.mockRejectedValue(new ApiError(401, {}));
    const d = await abrirSelector([tortas, cafe]);
    fireEvent.click(d.getByText("Café Lupita · Cliente"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/login", replace: true }));
  });
  it("demasiados intentos (429): bloquea el botón con cuenta regresiva", async () => {
    m.cambiar.mockRejectedValue(new ApiError(429, { codigo: "demasiados_intentos" }, 3));
    const d = await abrirSelector([tortas, duenoPin]);
    fireEvent.click(d.getByText("Tortas Leah · Dueño"));
    fireEvent.change(pinInput(), { target: { value: "482917" } });
    fireEvent.click(cambiarBtn(d));
    await waitFor(() => expect(cambiarBtn(d).textContent).toMatch(/^Espera [23] s$/));
    expect(cambiarBtn(d)).toBeDisabled();
    fireEvent.submit(pinInput().closest("form")!);
    expect(m.cambiar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(cambiarBtn(d)).toHaveTextContent("Cambiar"), { timeout: 6000 });
    expect(cambiarBtn(d)).toBeEnabled();
  });
  it("otro error: muestra el mensaje y se queda; 'Volver a la lista' regresa", async () => {
    m.cambiar.mockRejectedValue(new Error("red"));
    const d = await abrirSelector([tortas, duenoPin]);
    fireEvent.click(d.getByText("Tortas Leah · Dueño"));
    fireEvent.change(pinInput(), { target: { value: "482917" } });
    fireEvent.click(cambiarBtn(d));
    expect(await d.findByText("No se pudo cambiar. Intenta de nuevo.")).toBeInTheDocument();
    fireEvent.click(d.getByText("Volver a la lista"));
    expect(d.getByText("Tortas Leah · Dueño")).toBeInTheDocument();
  });
  it("al cerrar y volver a abrir, el PIN escrito no se conserva", async () => {
    const d = await abrirSelector([tortas, duenoPin]);
    fireEvent.click(d.getByText("Tortas Leah · Dueño"));
    fireEvent.change(pinInput(), { target: { value: "482917" } });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByText("Abrir selector"));
    const d2 = within(await screen.findByRole("dialog"));
    expect(d2.getByText("Tortas Leah · Dueño")).toBeInTheDocument();
    expect(pinInput()).toBeNull();
  });
});

describe("Negocios de cliente en Inicio (U-11)", () => {
  const pintar = async (lista: ContextoDisponible[]) => {
    m.contextos.mockResolvedValue({ contextos: lista });
    render(<QueryClientProvider client={qc}><NegociosCliente /><span>listo</span></QueryClientProvider>);
    await waitFor(() => expect(m.contextos).toHaveBeenCalled());
  };
  it("con un solo negocio de cliente no se muestra", async () => {
    await pintar([tortas, duenoPin]);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole("navigation", { name: "Tus negocios" })).toBeNull();
  });
  it("un toque cambia de negocio y vuelve a Inicio", async () => {
    m.cambiar.mockResolvedValue(sesion("cliente", "Café Lupita"));
    await pintar([tortas, cafe, duenoPin]);
    const cafeBtn = await screen.findByText("Café Lupita");
    expect(screen.getByText("Tortas Leah").closest("button")).toHaveAttribute("aria-current", "true");
    fireEvent.click(screen.getByText("Tortas Leah"));
    expect(m.cambiar).not.toHaveBeenCalled();
    fireEvent.click(cafeBtn);
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
    expect(m.cambiar).toHaveBeenCalledWith({ rol: "cliente", negocio_id: "n2" });
    expect(m.ok).toHaveBeenCalledWith("Ahora estás en Café Lupita · Cliente");
  });
  it("si el negocio pide PIN, abre 'Mis negocios' en vez de cambiar", async () => {
    await pintar([tortas, { ...cafe, requiere_pin: true }]);
    fireEvent.click(await screen.findByText("Café Lupita"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(m.cambiar).not.toHaveBeenCalled();
  });
  it("si el servidor pide PIN al cambiar, también abre 'Mis negocios'", async () => {
    m.cambiar.mockRejectedValue(new ApiError(403, { codigo: "requiere_pin" }));
    await pintar([tortas, cafe]);
    fireEvent.click(await screen.findByText("Café Lupita"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
  it("otro error: aviso y se queda", async () => {
    m.cambiar.mockRejectedValue(new Error("red"));
    await pintar([tortas, cafe]);
    fireEvent.click(await screen.findByText("Café Lupita"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("No se pudo cambiar de negocio. Intenta de nuevo."));
    expect(m.navigate).not.toHaveBeenCalled();
    expect(screen.getByText("Café Lupita").closest("button")).toBeEnabled();
  });
});
