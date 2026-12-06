import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ComponentType, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OperacionCancelada, useCaja } from "@/components/caja/caja-contexto";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/caja";

// La Caja de verdad con sus pasos simulados: se prueba `ejecutar` (Caja que se cierra a media
// operación, fuera de horario, membresía vencida) y a qué pantalla lleva cada estado del POS.
const m = vi.hoisted(() => ({ estadoPos: vi.fn(), configuracion: vi.fn(), buscar: vi.fn(), op: vi.fn(), rol: "empleado", avisar: vi.fn() }));
vi.mock("@/lib/api/caja", async (o) => ({ ...await o<typeof import("@/lib/api/caja")>(), estadoPos: m.estadoPos, configuracion: m.configuracion, buscarCliente: m.buscar }));
vi.mock("@/components/caja/caja-contexto", async (o) => ({ ...await o<typeof import("@/components/caja/caja-contexto")>(), avisarError: m.avisar }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ sesion: { contexto: { rol: m.rol, negocio_id: "n1", nombre_comercial: "Tortas Leah" } } }) }));
const fijo = vi.hoisted(() => ({ updateBusiness: () => {} })); // estable, como en la app: si cambia, cargar() se repite sin fin
vi.mock("@/components/misaldo-provider", () => ({ useMiSaldo: () => fijo }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));
vi.mock("@/components/caja/franja-caja", () => ({ FranjaCaja: () => null }));
vi.mock("@/components/caja/paso-abrir", () => ({
  PasoAbrir: () => <p>Caja cerrada: escribe el PIN POS</p>,
  PasoBloqueo: ({ motivo }: { motivo: string }) => <p>Bloqueo: {motivo}</p>,
  PinPos: ({ onAbierta }: { onAbierta: (v: string) => void }) => <button type="button" onClick={() => onAbierta("2026-12-05T23:00:00Z")}>Abrir con PIN</button>,
}));
vi.mock("@/components/caja/paso-buscar", () => ({
  PasoBuscar: () => {
    const { ejecutar } = useCaja();
    const [r, setR] = useState("");
    return <button type="button" onClick={() => { ejecutar(m.op).then((x) => setR(`hecho ${String(x)}`), (e: unknown) => setR(e instanceof OperacionCancelada ? "cancelada" : `error ${(e as ApiError).codigo}`)); }}>Operar {r}</button>;
  },
}));

const estado = (extra = {}) => ({ pin_pos_configurado: true, desbloqueado: true, vence_en: "2026-12-05T23:00:00Z", horario_aplica: false, en_horario: true, ...extra });
const config = (membresia_estado = "activa") => ({ negocio: { nombre_comercial: "Tortas Leah", logo_url: null, moneda: "MXN", zona_horaria: "America/Mexico_City", membresia_estado }, horarios: [] });
const Caja = (Route as unknown as { options: { component: ComponentType } }).options.component;
const operar = async () => fireEvent.click(await screen.findByText(/^Operar/, {}, { timeout: 5000 }));

beforeEach(() => {
  vi.clearAllMocks(); m.rol = "empleado";
  m.estadoPos.mockResolvedValue(estado()); m.configuracion.mockResolvedValue(config());
});
afterEach(cleanup);

describe("Caja: estado del POS al entrar", () => {
  it("membresía vencida o suspendida bloquea la Caja aunque el POS esté abierto", async () => {
    m.configuracion.mockResolvedValue(config("suspendida"));
    render(<Caja />);
    await screen.findByText("Bloqueo: membresia");
  });
  it("sin PIN POS configurado bloquea; con PIN y cerrada pide abrirla", async () => {
    m.estadoPos.mockResolvedValue(estado({ pin_pos_configurado: false }));
    render(<Caja />);
    await screen.findByText("Bloqueo: sin_pin");
    cleanup();
    m.estadoPos.mockResolvedValue(estado({ desbloqueado: false }));
    render(<Caja />);
    await screen.findByText("Caja cerrada: escribe el PIN POS");
  });
  it("empleado fuera de horario ve el aviso; el dueño entra igual", async () => {
    m.estadoPos.mockResolvedValue(estado({ horario_aplica: true, en_horario: false }));
    render(<Caja />);
    await screen.findByText("Fuera de horario");
    cleanup(); m.rol = "dueno";
    render(<Caja />);
    await screen.findByText(/^Operar/);
  });
  it("si no carga, ofrece reintentar", async () => {
    m.estadoPos.mockRejectedValueOnce(new ApiError(0, { codigo: "sin_conexion" }));
    render(<Caja />);
    fireEvent.click(await screen.findByText("Intentar de nuevo"));
    await screen.findByText(/^Operar/);
    expect(m.avisar).toHaveBeenCalledOnce();
  });
});

describe("Caja: ejecutar()", () => {
  it("si la Caja se cerró a media operación, pide el PIN POS y repite la MISMA operación", async () => {
    m.op.mockRejectedValueOnce(new ApiError(403, { codigo: "pin_pos_requerido" })).mockResolvedValueOnce("ok");
    render(<Caja />); await operar();
    await screen.findByText("La caja se cerró");
    expect(m.op).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Abrir con PIN"));
    await screen.findByText("Operar hecho ok");
    expect(m.op).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("La caja se cerró")).toBeNull();
  });
  it("cerrar el diálogo del PIN cancela la operación sin repetirla", async () => {
    m.op.mockRejectedValueOnce(new ApiError(403, { codigo: "pin_pos_requerido" }));
    render(<Caja />); await operar();
    await screen.findByText("La caja se cerró");
    await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }); });
    await screen.findByText("Operar cancelada");
    expect(m.op).toHaveBeenCalledTimes(1);
  });
  it("fuera de horario a media operación: el empleado pasa al aviso de horario", async () => {
    m.op.mockRejectedValueOnce(new ApiError(403, { codigo: "fuera_de_horario" }));
    render(<Caja />); await operar();
    await screen.findByText("Fuera de horario");
  });
  it("membresía vencida a media operación: bloquea y vuelve a cargar la configuración", async () => {
    m.op.mockRejectedValueOnce(new ApiError(402, { codigo: "membresia_vencida" }));
    m.configuracion.mockResolvedValueOnce(config()).mockResolvedValueOnce(config("vencida"));
    render(<Caja />); await operar();
    await screen.findByText("Bloqueo: membresia");
    await waitFor(() => expect(m.configuracion).toHaveBeenCalledTimes(2));
  });
  it("otros errores llegan intactos a quien llamó", async () => {
    m.op.mockRejectedValueOnce(new ApiError(422, { codigo: "saldo_insuficiente" }));
    render(<Caja />); await operar();
    await screen.findByText("Operar error saldo_insuficiente");
    expect(screen.queryByText("La caja se cerró")).toBeNull();
  });
});
