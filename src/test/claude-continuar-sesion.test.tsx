import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { RespuestaLogin } from "@/lib/api/auth";
import { ContinuarSesion, destinoSeguro, tituloPaso } from "@/components/continuar-sesion";

// Continuar sesión: el mismo paso después de entrar, activar o aceptar una invitación
// (perfil, TOTP, enrolamiento) y la regla del sitio (admin solo Staff; público sin Staff).
const m = vi.hoisted(() => ({ navigate: vi.fn(), elegir: vi.fn(), totp: vi.fn(), sitio: "desarrollo" as "admin" | "publico" | "desarrollo" }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => m.navigate }));
vi.mock("@/lib/api/auth", () => ({ elegirContexto: m.elegir, validarTotp: m.totp }));
vi.mock("@/lib/sitio", async (o) => ({ ...await o<typeof import("@/lib/sitio")>(), sitioActual: () => m.sitio }));
vi.mock("@/components/enrolamiento-totp", () => ({
  EnrolamientoTotp: ({ token }: { token: string }) => <p>Enrolamiento con {token}</p>,
}));

const sesion = (rol: "cliente" | "empleado" | "dueno" | "staff"): RespuestaLogin => ({
  estado: "autenticado", access_token: "a", token_type: "Bearer", expires_in: 900, sesion_expira_en: "",
  contexto: { rol, negocio_id: rol === "cliente" || rol === "staff" ? null : "neg-1", nombre_comercial: null },
});
const seleccion: RespuestaLogin = {
  estado: "seleccionar_contexto", token_seleccion: "tok-sel",
  contextos: [
    { rol: "cliente", negocio_id: null, nombre_comercial: null },
    { rol: "dueno", negocio_id: "neg-1", nombre_comercial: "Tortas Leah" },
    { rol: "staff", negocio_id: null, nombre_comercial: null },
  ],
};
const pideTotp: RespuestaLogin = { estado: "requiere_totp", token_totp: "tok-totp", expira_en_seg: 300 };

const totpInput = () => document.getElementById("totp") as HTMLInputElement;
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;

beforeEach(() => { vi.clearAllMocks(); m.sitio = "desarrollo"; });
afterEach(cleanup);

describe("destinoSeguro y tituloPaso", () => {
  it("solo acepta rutas de la misma app", () => {
    expect(destinoSeguro("/caja")).toBe("/caja");
    expect(destinoSeguro("//evil.example/x")).toBeNull();
    expect(destinoSeguro("https://evil.example")).toBeNull();
    expect(destinoSeguro("")).toBeNull();
    expect(destinoSeguro(null)).toBeNull();
    expect(destinoSeguro(undefined)).toBeNull();
  });
  it("título por paso", () => {
    expect(tituloPaso(null)).toBeNull();
    expect(tituloPaso(seleccion)).toBe("¿Con qué perfil?");
    expect(tituloPaso(pideTotp)).toBe("Verificación");
    expect(tituloPaso(sesion("cliente"))).toBeNull();
  });
});

describe("ContinuarSesion", () => {
  it("autenticado: entra al inicio del rol y avisa el paso", async () => {
    const onPaso = vi.fn();
    render(<ContinuarSesion respuesta={sesion("empleado")} onReiniciar={vi.fn()} onPaso={onPaso} />);
    expect(screen.getByText("Entrando…")).toBeInTheDocument();
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/caja", replace: true }));
    expect(onPaso).toHaveBeenCalledWith(expect.objectContaining({ estado: "autenticado" }));
  });
  it("respeta un destino de la misma app e ignora uno externo", async () => {
    render(<ContinuarSesion respuesta={sesion("dueno")} destino="/negocio/movimientos" onReiniciar={vi.fn()} />);
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/negocio/movimientos", replace: true }));
    cleanup(); m.navigate.mockClear();
    render(<ContinuarSesion respuesta={sesion("dueno")} destino="//evil.example" onReiniciar={vi.fn()} />);
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/panel", replace: true }));
  });

  it("elegir perfil: muestra los contextos y manda el elegido", async () => {
    m.elegir.mockResolvedValue(sesion("dueno"));
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={vi.fn()} />);
    expect(screen.getByText("Tortas Leah")).toBeInTheDocument();
    expect(screen.getByText("Como dueño")).toBeInTheDocument();
    expect(screen.getByText("Como cliente")).toBeInTheDocument();
    expect(screen.getByText("Como Staff Mi Saldo Vip")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Tortas Leah"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/panel", replace: true }));
    expect(m.elegir).toHaveBeenCalledWith("tok-sel", "dueno", "neg-1");
  });
  it("sitio público: no ofrece el perfil de Staff", () => {
    m.sitio = "publico";
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={vi.fn()} />);
    expect(screen.getByText("Tortas Leah")).toBeInTheDocument();
    expect(screen.queryByText("Como Staff Mi Saldo Vip")).toBeNull();
  });
  it("sitio admin: solo ofrece Staff", () => {
    m.sitio = "admin";
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={vi.fn()} />);
    expect(screen.getByText("Como Staff Mi Saldo Vip")).toBeInTheDocument();
    expect(screen.queryByText("Tortas Leah")).toBeNull();
  });
  it("sitio admin sin perfil de Staff: aviso del sitio y vuelve a Entrar", async () => {
    m.sitio = "admin";
    const onReiniciar = vi.fn();
    render(<ContinuarSesion respuesta={{ ...seleccion, contextos: seleccion.contextos.slice(0, 2) }} onReiniciar={onReiniciar} />);
    expect(screen.getByText("Panel de Staff")).toBeInTheDocument();
    fireEvent.click(boton("Entendido"));
    expect(onReiniciar).toHaveBeenCalledWith("");
    expect(m.navigate).toHaveBeenCalledWith({ to: "/login", replace: true });
    expect(m.elegir).not.toHaveBeenCalled();
  });
  it("perfil que ya no está disponible: reinicia con el mensaje", async () => {
    m.elegir.mockRejectedValue(new ApiError(409, { codigo: "contexto_no_disponible" }));
    const onReiniciar = vi.fn();
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={onReiniciar} />);
    fireEvent.click(screen.getByText("Tortas Leah"));
    await waitFor(() => expect(onReiniciar).toHaveBeenCalledTimes(1));
  });
  it("error de red al elegir perfil: alerta y se queda en la lista", async () => {
    m.elegir.mockRejectedValue(new Error("red"));
    const onReiniciar = vi.fn();
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={onReiniciar} />);
    fireEvent.click(screen.getByText("Tortas Leah"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo salió mal. Intenta de nuevo.");
    expect(onReiniciar).not.toHaveBeenCalled();
    expect(screen.getByText("Tortas Leah")).toBeInTheDocument();
  });

  it("TOTP: solo dígitos, exige 6 y manda el código", async () => {
    m.totp.mockResolvedValue(sesion("staff"));
    render(<ContinuarSesion respuesta={pideTotp} onReiniciar={vi.fn()} />);
    const verificar = boton("Verificar");
    fireEvent.change(totpInput(), { target: { value: "12a34" } });
    expect(totpInput().value).toBe("1234");
    expect(verificar).toBeDisabled();
    fireEvent.change(totpInput(), { target: { value: "123456" } });
    expect(verificar).toBeEnabled();
    fireEvent.click(verificar);
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/staff", replace: true }));
    expect(m.totp).toHaveBeenCalledWith("tok-totp", { codigo: "123456" });
  });
  it("TOTP con código de respaldo: mayúsculas, sin espacios y con su propio campo", async () => {
    m.totp.mockResolvedValue(sesion("staff"));
    render(<ContinuarSesion respuesta={pideTotp} onReiniciar={vi.fn()} />);
    fireEvent.change(totpInput(), { target: { value: "123" } });
    fireEvent.click(boton("Usar un código de respaldo"));
    expect(screen.getByText("Código de respaldo")).toBeInTheDocument();
    expect(totpInput().value).toBe("");
    fireEvent.change(totpInput(), { target: { value: " abcde-fghjk " } });
    expect(totpInput().value).toBe(" ABCDE-FGHJK ");
    fireEvent.click(boton("Verificar"));
    await waitFor(() => expect(m.totp).toHaveBeenCalledWith("tok-totp", { codigo_respaldo: "ABCDE-FGHJK" }));
  });
  it("del código de respaldo se puede volver al de la app", () => {
    render(<ContinuarSesion respuesta={pideTotp} onReiniciar={vi.fn()} />);
    fireEvent.click(boton("Usar un código de respaldo"));
    fireEvent.click(boton("Usar el código de mi app"));
    expect(screen.getByText("Código de tu app autenticadora")).toBeInTheDocument();
    expect(totpInput()).toHaveAttribute("maxLength", "6");
  });
  it("TOTP incorrecto: dice cuántos intentos quedan y limpia el campo", async () => {
    m.totp.mockRejectedValue(new ApiError(422, { codigo: "totp_invalido", intentos_restantes: 2 }));
    const onReiniciar = vi.fn();
    render(<ContinuarSesion respuesta={pideTotp} onReiniciar={onReiniciar} />);
    fireEvent.change(totpInput(), { target: { value: "000000" } });
    fireEvent.click(boton("Verificar"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Te quedan 2 intentos\.$/);
    expect(totpInput().value).toBe("");
    expect(onReiniciar).not.toHaveBeenCalled();
  });
  it("TOTP vencido (token_invalido o 401): reinicia el inicio de sesión", async () => {
    const onReiniciar = vi.fn();
    m.totp.mockRejectedValueOnce(new ApiError(400, { codigo: "token_invalido" })).mockRejectedValueOnce(new ApiError(401, {}));
    render(<ContinuarSesion respuesta={pideTotp} onReiniciar={onReiniciar} />);
    fireEvent.change(totpInput(), { target: { value: "123456" } });
    fireEvent.click(boton("Verificar"));
    await waitFor(() => expect(onReiniciar).toHaveBeenCalledTimes(1));
    fireEvent.change(totpInput(), { target: { value: "123456" } });
    fireEvent.click(boton("Verificar"));
    await waitFor(() => expect(onReiniciar).toHaveBeenCalledTimes(2));
  });
  it("de perfil a TOTP: el título cambia con el paso", async () => {
    m.elegir.mockResolvedValue(pideTotp);
    const onPaso = vi.fn();
    render(<ContinuarSesion respuesta={seleccion} onReiniciar={vi.fn()} onPaso={onPaso} />);
    fireEvent.click(screen.getByText("Como Staff Mi Saldo Vip"));
    await screen.findByText("Código de tu app autenticadora");
    await waitFor(() => expect(tituloPaso(onPaso.mock.calls.at(-1)?.[0])).toBe("Verificación"));
  });
  it("enrolamiento de TOTP: carga el asistente bajo demanda con su token", async () => {
    render(<ContinuarSesion respuesta={{ estado: "requiere_enrolamiento_totp", token_enrolamiento: "tok-enr", expira_en_seg: 600 }} onReiniciar={vi.fn()} />);
    expect(await screen.findByText("Enrolamiento con tok-enr")).toBeInTheDocument();
  });
});
