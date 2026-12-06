import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PestanaAlertas } from "@/components/staff/alertas";

// Staff → Alertas (un negocio intentó registrar a alguien con el teléfono de otra persona): pestañas, atender
// con nota, liberar el número (solo admin, con TOTP, ligado a la alerta) y abrir la ficha del titular.
const m = vi.hoisted(() => ({
  alertas: vi.fn(), atender: vi.fn(), liberar: vi.fn(), conTotp: vi.fn(), verFicha: vi.fn(), onCambio: vi.fn(),
  toastOk: vi.fn(), toastError: vi.fn(), admin: true,
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/components/staff/comun", async (o) => ({
  ...await o<typeof import("@/components/staff/comun")>(),
  useNivelStaff: () => ({ esAdmin: m.admin, nivel: m.admin ? "admin" : "soporte" }),
  useStaffNav: () => ({ verFicha: m.verFicha, verAuditoria: vi.fn(), irA: vi.fn() }),
}));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), alertas: m.alertas, atenderAlerta: m.atender, liberarTelefono: m.liberar }));

const alerta = (id: string, extra: Record<string, unknown> = {}) => ({
  validacion_id: id, tipo: "cliente", rechazada_en: "2026-12-05T18:00:00Z", negocio: { negocio_id: "n1", nombre_comercial: "Café Luna" },
  titular: { persona_id: "p1", nombre: "Ana", apellido_paterno: "Ruiz", telefono: "+523312345678", correo: null, roles: { dueno: [{ negocio_id: "n9", nombre_comercial: "Pan Sol" }], cliente: 2 } },
  nombre_capturado: { nombre: "Beto", apellido_paterno: "Soto", apellido_materno: null }, capturado_por: { persona_id: "c1", nombre: "Lupita" },
  atendida_en: null, nota: null, atendida_por: null, ...extra,
});
const pinta = () => render(<PestanaAlertas onCambio={m.onCambio} />);
const dialogo = () => screen.findByRole("alertdialog", {}, { timeout: 5000 });

beforeEach(() => {
  vi.clearAllMocks();
  m.admin = true;
  m.alertas.mockResolvedValue({ total: 1, alertas: [alerta("v1")], siguiente: null });
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("Staff → Alertas", () => {
  it("dice quién intentó registrar a quién, con qué teléfono, quién capturó y los roles del titular", async () => {
    pinta();
    expect(await screen.findByText(/^Café Luna intentó registrar como cliente a/, {}, { timeout: 5000 })).toHaveTextContent("Café Luna intentó registrar como cliente a Beto Soto con el teléfono de Ana Ruiz (33 1234 5678)");
    expect(screen.getByText(/^Capturó: Lupita · Rechazada el/)).toBeInTheDocument();
    expect(screen.getByText("Dueño de Pan Sol · Cliente en 2 negocios")).toBeInTheDocument();
    expect(m.alertas).toHaveBeenCalledWith({ estado: "pendiente" });
  });

  it("'Atendidas' consulta ese estado y muestra quién atendió y su nota, sin acciones", async () => {
    m.alertas.mockImplementation(async (p: { estado: string }) => (p.estado === "atendida"
      ? { total: 1, alertas: [alerta("v2", { atendida_en: "2026-12-06T18:00:00Z", atendida_por: { nombre: "Laura" }, nota: "Era su hermano" })], siguiente: null }
      : { total: 0, alertas: [], siguiente: null }));
    pinta();
    await screen.findByText("No hay alertas pendientes.", {}, { timeout: 5000 });
    fireEvent.click(screen.getByText("Atendidas"));
    expect(await screen.findByText(/^Atendida el .* por Laura: Era su hermano$/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText("Atender")).toBeNull();
    expect(screen.queryByText(/liberar$/)).toBeNull();
  });

  it("atender pide nota de 5+ y recarga la lista y el resumen", async () => {
    m.atender.mockResolvedValue({ atendida: true });
    pinta();
    fireEvent.click(await screen.findByText("Atender", {}, { timeout: 5000 }));
    const d = await dialogo();
    const si = within(d).getByText("Sí, atender");
    fireEvent.change(within(d).getByLabelText("Nota"), { target: { value: "ok" } });
    expect(si).toBeDisabled();
    fireEvent.change(within(d).getByLabelText("Nota"), { target: { value: " Llamé al dueño, todo bien " } });
    fireEvent.click(si);
    await waitFor(() => expect(m.atender).toHaveBeenCalledWith("v1", "Llamé al dueño, todo bien"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Alerta atendida");
    expect(m.onCambio).toHaveBeenCalled();
    await waitFor(() => expect(m.alertas).toHaveBeenCalledTimes(2), { timeout: 5000 });
  });

  it("liberar el número va con TOTP y con la alerta como validación", async () => {
    m.liberar.mockResolvedValue({ tiene_correo: true, sesiones_revocadas: 2 });
    pinta();
    fireEvent.click(await screen.findByText("El número cambió de dueño: liberar", {}, { timeout: 5000 }));
    const d = await dialogo();
    expect(within(d).getByText("¿Liberar el 33 1234 5678 de Ana?")).toBeInTheDocument();
    fireEvent.change(within(d).getByLabelText("Motivo"), { target: { value: "El número ya es de Beto" } });
    fireEvent.click(within(d).getByText("Sí, liberar"));
    await waitFor(() => expect(m.liberar).toHaveBeenCalledWith("p1", { validacion_id: "v1", motivo: "El número ya es de Beto" }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Teléfono liberado. Sesiones cerradas: 2", { description: undefined });
  });

  it("soporte puede atender pero no liberar; 'Ver ficha' abre al titular", async () => {
    m.admin = false;
    pinta();
    await screen.findByText("Atender", {}, { timeout: 5000 });
    expect(screen.queryByText("El número cambió de dueño: liberar")).toBeNull();
    fireEvent.click(screen.getByText("Ver ficha"));
    expect(m.verFicha).toHaveBeenCalledWith("p1");
  });

  it("'Cargar más' manda el cursor y agrega", async () => {
    m.alertas.mockResolvedValueOnce({ total: 2, alertas: [alerta("v1")], siguiente: { antes_de: "2026-12-05T18:00:00Z", antes_id: "v1" } })
      .mockResolvedValueOnce({ total: 2, alertas: [alerta("v2", { negocio: { negocio_id: "n2", nombre_comercial: "Pan Sol" } })], siguiente: null });
    pinta();
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText(/^Pan Sol intentó registrar/, {}, { timeout: 5000 });
    expect(m.alertas).toHaveBeenLastCalledWith({ estado: "pendiente", antes_de: "2026-12-05T18:00:00Z", antes_id: "v1" });
    expect(screen.getByText(/^Café Luna intentó registrar/)).toBeInTheDocument();
  });
});
