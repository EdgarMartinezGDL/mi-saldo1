import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/caja";

// La Caja de verdad con sus pasos simulados (complemento de claude-caja-ejecutar): alta de
// cliente (normal y con titular por confirmar), "Abrir en la Caja" desde Clientes (U-02),
// comprobante → seguir / nuevo cliente, y cerrar la caja.
const m = vi.hoisted(() => ({ estadoPos: vi.fn(), configuracion: vi.fn(), buscar: vi.fn(), tomar: vi.fn(), ok: vi.fn() }));
vi.mock("@/lib/api/caja", async (o) => ({ ...await o<typeof import("@/lib/api/caja")>(), estadoPos: m.estadoPos, configuracion: m.configuracion, buscarCliente: m.buscar }));
vi.mock("@/lib/caja-abrir", () => ({ tomarAbrirEnCaja: m.tomar }));
vi.mock("sonner", () => ({ toast: { success: m.ok, error: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ sesion: { contexto: { rol: "empleado", negocio_id: "n1", nombre_comercial: "Tortas Leah" } } }) }));
const fijo = vi.hoisted(() => ({ updateBusiness: () => {} }));
vi.mock("@/components/misaldo-provider", () => ({ useMiSaldo: () => fijo }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</>, Cargando: () => <p>Cargando…</p> }));
vi.mock("@/components/caja/resumen-cliente", () => ({ ResumenCliente: () => null }));
vi.mock("@/components/caja/franja-caja", () => ({ FranjaCaja: ({ onCerrada }: { onCerrada: () => void }) => <button onClick={onCerrada}>Cerrar caja (simulado)</button> }));
vi.mock("@/components/caja/paso-abrir", () => ({
  PasoAbrir: ({ onAbierta }: { onAbierta: (v: string) => void }) => <div><p>Caja cerrada: escribe el PIN POS</p><button onClick={() => onAbierta("2026-12-08T04:00:00Z")}>Abrir (simulado)</button></div>,
  PasoBloqueo: () => null, PinPos: () => null,
}));
vi.mock("@/components/caja/paso-buscar", () => ({
  PasoBuscar: ({ inicial, onAlta }: { inicial: string; onAlta: (t: string) => void }) =>
    <div><p>Buscar: «{inicial}»</p><button onClick={() => onAlta("5512345678")}>No existe, dar de alta</button></div>,
}));
vi.mock("@/components/caja/paso-alta", () => ({
  PasoAlta: ({ telefono, onHecha }: { telefono: string; onHecha: (r: object) => void }) => <div>
    <p>Alta de {telefono}</p>
    <button onClick={() => onHecha({ pendiente: false, enlace_activacion_enviado: true, correo_capturado: "conservado_anterior" })}>Alta lista</button>
    <button onClick={() => onHecha({ pendiente: true })}>Alta con otro nombre</button>
  </div>,
}));
vi.mock("@/components/caja/paso-ficha", () => ({
  PasoFicha: ({ ficha, onAccion, onVolver }: { ficha: { cliente: { nombre: string } }; onAccion: (a: string) => void; onVolver: () => void }) =>
    <div><p>Ficha de {ficha.cliente.nombre}</p><button onClick={() => onAccion("acumular")}>Acumular</button><button onClick={onVolver}>Otro cliente</button></div>,
}));
vi.mock("@/components/caja/paso-operacion", () => ({
  PasoAcumular: ({ onHecho }: { onHecho: (c: object) => void }) => <button onClick={() => onHecho({ titulo: "Listo", lineas: ["+$10.00"] })}>Confirmar acumulación</button>,
  PasoCanjear: () => null,
}));
vi.mock("@/components/caja/paso-reclamar", () => ({ PasoReclamar: () => null }));
vi.mock("@/components/caja/paso-comprobante", () => ({
  PasoComprobante: ({ comprobante, nombre, onNuevo, onSeguir }: { comprobante: { titulo: string; lineas: string[] }; nombre: string | null; onNuevo: () => void; onSeguir: () => void }) =>
    <div><p>Comprobante: {comprobante.titulo} · {comprobante.lineas.join(" ")} · {nombre ?? "sin ficha"}</p><button onClick={onSeguir}>Seguir</button><button onClick={onNuevo}>Nuevo cliente</button></div>,
}));

const estado = { pin_pos_configurado: true, desbloqueado: true, vence_en: "2026-12-08T04:00:00Z", horario_aplica: false, en_horario: true };
const config = { negocio: { nombre_comercial: "Tortas Leah", logo_url: null, moneda: "MXN", zona_horaria: "America/Mexico_City", membresia_estado: "activa" }, horarios: [] };
const cliente = (nombre: string) => ({ encontrado: true, cliente: { nombre, apellido_paterno: "Luna" } });
const Caja = (Route as unknown as { options: { component: ComponentType } }).options.component;
const clic = async (t: string) => fireEvent.click(await screen.findByText(t, { selector: "button" }));

beforeEach(() => {
  vi.clearAllMocks();
  m.estadoPos.mockResolvedValue(estado); m.configuracion.mockResolvedValue(config); m.tomar.mockReturnValue(null);
});
afterEach(cleanup);

describe("Caja: flujo", () => {
  it("alta normal: avisa WhatsApp y correo conservado, busca al cliente y abre su ficha", async () => {
    m.buscar.mockResolvedValue(cliente("Ana"));
    render(<Caja />);
    await clic("No existe, dar de alta");
    expect(screen.getByText("Alta de 5512345678")).toBeInTheDocument();
    await clic("Alta lista");
    expect(await screen.findByText("Ficha de Ana")).toBeInTheDocument();
    expect(m.ok).toHaveBeenCalledWith("Cliente dado de alta", { description: "Le enviamos un WhatsApp para activar su app. Ya tenía un correo registrado; se conservó." });
    expect(m.buscar).toHaveBeenCalledWith("+525512345678");
  });
  it("alta con otro nombre: 'Solicitud enviada' sin ficha", async () => {
    render(<Caja />);
    await clic("No existe, dar de alta");
    await clic("Alta con otro nombre");
    expect(await screen.findByText(/Comprobante: Solicitud enviada · Este número ya está registrado con otro nombre/)).toBeInTheDocument();
    expect(screen.getByText(/sin ficha/)).toBeInTheDocument();
    expect(m.buscar).not.toHaveBeenCalled();
  });
  it("U-02: 'Abrir en la Caja' abre la ficha de ese cliente una sola vez", async () => {
    m.tomar.mockReturnValueOnce("5598765432").mockReturnValue(null);
    m.buscar.mockResolvedValue(cliente("Beto"));
    render(<Caja />);
    expect(await screen.findByText("Ficha de Beto")).toBeInTheDocument();
    expect(m.buscar).toHaveBeenCalledWith("+525598765432");
    await clic("Otro cliente");
    expect(await screen.findByText("Buscar: «»")).toBeInTheDocument();
  });
  it("U-02 con un número que no es cliente: se queda en la búsqueda con el número escrito", async () => {
    m.tomar.mockReturnValueOnce("5598765432");
    m.buscar.mockResolvedValue({ encontrado: false });
    render(<Caja />);
    expect(await screen.findByText("Buscar: «5598765432»")).toBeInTheDocument();
  });
  it("comprobante: recarga la ficha; 'Seguir' vuelve a ella y 'Nuevo cliente' a la búsqueda", async () => {
    m.tomar.mockReturnValueOnce("5598765432");
    m.buscar.mockResolvedValueOnce(cliente("Beto")).mockResolvedValue(cliente("Beto actualizado"));
    render(<Caja />);
    await clic("Acumular");
    await clic("Confirmar acumulación");
    expect(await screen.findByText(/Comprobante: Listo · \+\$10.00 · Beto/)).toBeInTheDocument();
    await waitFor(() => expect(m.buscar).toHaveBeenCalledTimes(2));
    await clic("Seguir");
    expect(await screen.findByText("Ficha de Beto actualizado")).toBeInTheDocument();
    await clic("Acumular");
    await clic("Confirmar acumulación");
    await clic("Nuevo cliente");
    expect(await screen.findByText("Buscar: «»")).toBeInTheDocument();
  });
  it("cerrar la caja: vuelve a pedir el PIN POS y olvida al cliente", async () => {
    m.tomar.mockReturnValueOnce("5598765432");
    m.buscar.mockResolvedValue(cliente("Beto"));
    render(<Caja />);
    await screen.findByText("Ficha de Beto");
    await clic("Cerrar caja (simulado)");
    expect(await screen.findByText("Caja cerrada: escribe el PIN POS")).toBeInTheDocument();
    expect(screen.queryByText("Ficha de Beto")).toBeNull();
    await clic("Abrir (simulado)");
    expect(await screen.findByText("Buscar: «»")).toBeInTheDocument();
    expect(m.ok).toHaveBeenCalledWith("Caja abierta");
  });
  it("U-02 si falla la búsqueda: se queda en la búsqueda con el número escrito", async () => {
    m.tomar.mockReturnValueOnce("5598765432");
    m.buscar.mockRejectedValue(new Error("red"));
    render(<Caja />);
    expect(await screen.findByText("Buscar: «5598765432»")).toBeInTheDocument();
  });
});
