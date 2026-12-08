import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CopiaSinConexion } from "@/lib/sin-conexion-storage";
import { RequiereSesion } from "@/components/requiere-sesion";
import { ConexionContenido, PantallaSinConexion } from "@/components/sin-conexion";

// Guardia de pantallas con sesión (anónimo → Entrar con regreso, rol sin acceso, sin conexión)
// y la pantalla sin conexión: copia solo del cliente, nunca el PIN de canje.
type Auth = { estado: string; sesion: { contexto: { rol: string } } | null; conectado?: boolean; reintentar?: () => Promise<void> };
const m = vi.hoisted(() => ({
  auth: { estado: "autenticado", sesion: null } as Auth, navigate: vi.fn(), pathname: "/negocio", searchStr: "?tab=1",
  copia: null as CopiaSinConexion | null, leer: vi.fn(),
}));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => m.auth }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => m.navigate,
  useRouterState: ({ select }: { select: (s: { location: { pathname: string; searchStr: string } }) => unknown }) =>
    select({ location: { pathname: m.pathname, searchStr: m.searchStr } }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</>, roleHome: (r: string) => ({ cliente: "/", empleado: "/caja", dueno: "/panel", staff: "/staff" })[r] }));
vi.mock("@/lib/sin-conexion-storage", () => ({ leerCopia: () => { m.leer(); return m.copia; } }));

const sesion = (rol: string) => ({ contexto: { rol } });
const copia: CopiaSinConexion = {
  persona_id: "p1", nombre: "Ana Luna", codigo_acumulacion: "4821", actualizado_en: "2026-12-07T18:00:00Z",
  negocios: [{ negocio_id: "n1", nombre_comercial: "Tortas Leah", saldo_centavos: 12850, moneda: "MXN", decimales: 2,
    tarjetas: [{ nombre: "Cliente frecuente", sellos_actuales: 8, sellos_requeridos: 10, premios_por_canjear: 1 }] }],
};

beforeEach(() => {
  vi.clearAllMocks();
  m.pathname = "/negocio"; m.searchStr = "?tab=1"; m.copia = null;
});
afterEach(cleanup);

describe("RequiereSesion", () => {
  it("anónimo: carga neutra y manda a Entrar con la ruta de regreso", async () => {
    m.auth = { estado: "anonimo", sesion: null };
    render(<RequiereSesion titulo="Mi negocio" roles={["dueno"]}><p>Contenido privado</p></RequiereSesion>);
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    expect(screen.queryByText("Contenido privado")).toBeNull();
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/login", search: { volver: "/negocio?tab=1" }, replace: true }));
  });
  it("anónimo ya en /login: no redirige en círculo", async () => {
    m.auth = { estado: "anonimo", sesion: null }; m.pathname = "/login";
    render(<RequiereSesion titulo="x" roles={["dueno"]}><p>x</p></RequiereSesion>);
    await new Promise((r) => setTimeout(r, 20));
    expect(m.navigate).not.toHaveBeenCalled();
  });
  it("comprobando la sesión: carga neutra sin contenido ni redirección", async () => {
    m.auth = { estado: "comprobando", sesion: null };
    render(<RequiereSesion titulo="x" roles={["dueno"]}><p>Contenido privado</p></RequiereSesion>);
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    expect(screen.queryByText("Contenido privado")).toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    expect(m.navigate).not.toHaveBeenCalled();
  });
  it("rol sin acceso: aviso y enlace a su inicio, sin el contenido", () => {
    m.auth = { estado: "autenticado", sesion: sesion("empleado") };
    render(<RequiereSesion titulo="Reportes" roles={["dueno"]}><p>Contenido privado</p></RequiereSesion>);
    expect(screen.getByText("Esta pantalla no está disponible con tu acceso actual.")).toBeInTheDocument();
    expect(screen.getByText("Ir a mi inicio").closest("a")).toHaveAttribute("href", "/caja");
    expect(screen.queryByText("Contenido privado")).toBeNull();
  });
  it("rol permitido: muestra el contenido", () => {
    m.auth = { estado: "autenticado", sesion: sesion("dueno") };
    render(<RequiereSesion titulo="Reportes" roles={["dueno", "staff"]}><p>Contenido privado</p></RequiereSesion>);
    expect(screen.getByText("Contenido privado")).toBeInTheDocument();
  });
  it("sin conexión: pantalla sin conexión en lugar del contenido", () => {
    m.auth = { estado: "sin_conexion", sesion: sesion("dueno"), reintentar: vi.fn() };
    render(<RequiereSesion titulo="x" roles={["dueno"]}><p>Contenido privado</p></RequiereSesion>);
    expect(screen.getByText("Sin conexión. Conéctate a internet para entrar.")).toBeInTheDocument();
    expect(screen.queryByText("Contenido privado")).toBeNull();
  });
});

describe("Pantalla sin conexión", () => {
  it("cliente con copia: saldo, sellos, PIN de acumulación y aviso de que el de canje no se guarda", () => {
    m.copia = copia;
    m.auth = { estado: "sin_conexion", sesion: sesion("cliente"), reintentar: vi.fn() };
    render(<PantallaSinConexion />);
    expect(screen.getByText("Ana Luna")).toBeInTheDocument();
    expect(screen.getByText("4821")).toBeInTheDocument();
    expect(screen.getByText("128.50 MXN")).toBeInTheDocument();
    expect(screen.getByText("8/10 sellos · 1 premio listo")).toBeInTheDocument();
    expect(screen.getByText(/Tu PIN de canje \(4 dígitos\) nunca se guarda en el teléfono/)).toBeInTheDocument();
  });
  it("copia sin PIN de acumulación: explica cómo guardarlo", () => {
    m.copia = { ...copia, codigo_acumulacion: null };
    m.auth = { estado: "sin_conexion", sesion: null, reintentar: vi.fn() };
    render(<PantallaSinConexion />);
    expect(screen.getByText("Abre «Mis PINes» con conexión para guardarlo en este teléfono.")).toBeInTheDocument();
  });
  it.each(["dueno", "empleado", "staff"])("%s: no lee ni muestra la copia del teléfono", (rol) => {
    m.copia = copia;
    m.auth = { estado: "sin_conexion", sesion: sesion(rol), reintentar: vi.fn() };
    render(<PantallaSinConexion />);
    expect(m.leer).not.toHaveBeenCalled();
    expect(screen.queryByText("4821")).toBeNull();
    expect(screen.getByText("Sin conexión. Conéctate a internet para entrar.")).toBeInTheDocument();
  });
  it("Reintentar: se deshabilita mientras reintenta", async () => {
    let soltar: () => void = () => {};
    const reintentar = vi.fn(() => new Promise<void>((r) => { soltar = r; }));
    m.auth = { estado: "sin_conexion", sesion: null, reintentar };
    render(<PantallaSinConexion />);
    const boton = screen.getByText("Reintentar", { selector: "button" });
    fireEvent.click(boton);
    expect(boton).toBeDisabled();
    expect(reintentar).toHaveBeenCalledTimes(1);
    soltar();
    await waitFor(() => expect(boton).toBeEnabled());
  });
});

describe("Aviso de conexión sobre el contenido", () => {
  it("con sesión y sin conexión: franja de aviso; en la Caja, que necesita internet", () => {
    m.auth = { estado: "autenticado", sesion: sesion("empleado"), conectado: false };
    m.pathname = "/caja";
    render(<ConexionContenido><p>Caja</p></ConexionContenido>);
    expect(screen.getByText("Sin conexión: los datos pueden no estar actualizados.")).toBeInTheDocument();
    expect(screen.getByText("La caja necesita internet para operar.")).toBeInTheDocument();
    expect(screen.getByText("Caja")).toBeInTheDocument();
  });
  it("conectado: sin franja", () => {
    m.auth = { estado: "autenticado", sesion: sesion("cliente"), conectado: true };
    render(<ConexionContenido><p>Inicio</p></ConexionContenido>);
    expect(screen.queryByText(/Sin conexión/)).toBeNull();
  });
  it("estado sin_conexion: reemplaza el contenido", () => {
    m.auth = { estado: "sin_conexion", sesion: null, conectado: false, reintentar: vi.fn() };
    render(<ConexionContenido><p>Inicio</p></ConexionContenido>);
    expect(screen.queryByText("Inicio")).toBeNull();
    expect(screen.getByText("Sin conexión. Conéctate a internet para entrar.")).toBeInTheDocument();
  });
});
