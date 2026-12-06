import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/empleados";

// Empleados del dueño: alta (teléfono en E.164, apellido vacío = null; si el número es de otra persona se pide
// confirmación al titular), reenviar invitación y baja (pregunta antes; cierra su sesión y su caja).
const m = vi.hoisted(() => ({ lista: vi.fn(), alta: vi.fn(), baja: vi.fn(), reenviar: vi.fn(), asistente: vi.fn(), toastOk: vi.fn(), toastInfo: vi.fn(), toastError: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, info: m.toastInfo, error: m.toastError } }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/negocio/barra-asistente", () => ({ BarraAsistente: () => null }));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => m.asistente }));
vi.mock("@/components/requiere-sesion", async (o) => ({ ...await o<typeof import("@/components/requiere-sesion")>(), RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/lib/api/dueno", async (o) => ({ ...await o<typeof import("@/lib/api/dueno")>(), empleados: m.lista, altaEmpleado: m.alta, bajaEmpleado: m.baja, reenviarInvitacion: m.reenviar }));

const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const emp = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  negocio_empleado_id: id, persona_id: `p-${id}`, telefono: "+523312345678", nombre, apellido_paterno: null, apellido_materno: null,
  activo: true, cuenta_activada: true, invitacion_vence_en: null, creado_en: "2026-11-01T00:00:00Z", dado_de_baja_en: null, ...extra,
});
const fila = (nombre: string) => screen.getByText(nombre, { selector: "p" }).closest("li") as HTMLElement;
const abrirForm = async () => { fireEvent.click(await screen.findByText("Nuevo empleado", {}, { timeout: 5000 })); };
const llenar = (tel: string, nombre: string, apellido = "") => {
  fireEvent.change(screen.getByLabelText("Teléfono (10 dígitos)"), { target: { value: tel } });
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: nombre } });
  fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: apellido } });
};

beforeEach(() => {
  vi.clearAllMocks();
  m.lista.mockResolvedValue([
    emp("e1", "Ana"),
    emp("e2", "Beto", { cuenta_activada: false, invitacion_vence_en: "2026-12-09T18:00:00Z" }),
    emp("e3", "Caro", { cuenta_activada: false }),
    emp("e4", "Dani", { activo: false, dado_de_baja_en: "2026-11-20T18:00:00Z" }),
  ]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Empleados del dueño: lista", () => {
  it("estado de cada uno y acciones solo para los activos", async () => {
    render(<Pantalla />);
    await screen.findByText("Ana", { selector: "p" }, { timeout: 5000 });
    expect(within(fila("Ana")).getByText("33 1234 5678 · Activo")).toBeInTheDocument();
    expect(within(fila("Ana")).queryByText("Reenviar invitación")).toBeNull();
    expect(within(fila("Beto")).getByText(/^33 1234 5678 · Invitación vence /)).toBeInTheDocument();
    expect(within(fila("Beto")).getByText("Reenviar invitación")).toBeInTheDocument();
    expect(within(fila("Caro")).getByText("33 1234 5678 · Invitación vencida")).toBeInTheDocument();
    expect(within(fila("Dani")).getByText(/^33 1234 5678 · Baja /)).toBeInTheDocument();
    expect(within(fila("Dani")).queryByText("Dar de baja")).toBeNull();
  });

  it("vacía lo dice", async () => {
    m.lista.mockResolvedValue([]);
    render(<Pantalla />);
    expect(await screen.findByText("Aún no tienes empleados.", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe("Empleados del dueño: alta", () => {
  it("manda el teléfono en E.164, nombre recortado y apellido vacío como null; avisa de la invitación", async () => {
    m.alta.mockResolvedValue({ resultado: "ok", invitacion_vence_en: "2026-12-09T18:00:00Z" });
    render(<Pantalla />);
    await abrirForm();
    const agregar = screen.getByText("Agregar").closest("button")!;
    llenar("33 9876 54", " Lupita ");
    expect(agregar).toBeDisabled();
    llenar("33 9876 5432 1", " Lupita ", "  ");
    expect((screen.getByLabelText("Teléfono (10 dígitos)") as HTMLInputElement).value).toBe("3398765432");
    fireEvent.click(agregar);
    await waitFor(() => expect(m.alta).toHaveBeenCalledWith({ telefono: "+523398765432", nombre: "Lupita", apellido_paterno: null, apellido_materno: null }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Empleado agregado", { description: "Le enviamos una invitación por WhatsApp." });
    expect(m.asistente).toHaveBeenCalled();
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(screen.queryByLabelText("Nombre")).toBeNull();
  });

  it("número de otra persona: avisa que el titular debe confirmar", async () => {
    m.alta.mockResolvedValue({ validacion_id: "v1", estado: "pendiente" });
    render(<Pantalla />);
    await abrirForm();
    llenar("3398765432", "Lupita", "Gómez");
    fireEvent.click(screen.getByText("Agregar"));
    await waitFor(() => expect(m.toastInfo).toHaveBeenCalledWith("Este número ya está registrado con otro nombre. Le pedimos al titular que confirme."), { timeout: 5000 });
    expect(m.alta.mock.calls[0]![0].apellido_paterno).toBe("Gómez");
  });

  it("reactivado lo dice; si falla, el formulario conserva lo escrito", async () => {
    m.alta.mockResolvedValueOnce({ resultado: "reactivado" }).mockRejectedValueOnce(new ApiError(409, { codigo: "x", message: "Ya es empleado" }));
    render(<Pantalla />);
    await abrirForm();
    llenar("3398765432", "Lupita");
    fireEvent.click(screen.getByText("Agregar"));
    await waitFor(() => expect(m.toastOk).toHaveBeenCalledWith("Empleado reactivado"), { timeout: 5000 });
    await abrirForm();
    llenar("3398765432", "Lupita");
    fireEvent.click(screen.getByText("Agregar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalled(), { timeout: 5000 });
    expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Lupita");
  });
});

describe("Empleados del dueño: reenviar y baja", () => {
  it("reenviar invitación avisa y recarga", async () => {
    m.reenviar.mockResolvedValue({ invitacion_vence_en: "2026-12-10T18:00:00Z" });
    render(<Pantalla />);
    await screen.findByText("Beto", { selector: "p" }, { timeout: 5000 });
    fireEvent.click(within(fila("Beto")).getByText("Reenviar invitación"));
    await waitFor(() => expect(m.reenviar).toHaveBeenCalledWith("e2"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Invitación reenviada por WhatsApp");
  });

  it("baja pregunta primero: si cancela no hace nada; si acepta da de baja ese empleado", async () => {
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    m.baja.mockResolvedValue({ dado_de_baja: true, sesiones_revocadas: 1 });
    render(<Pantalla />);
    await screen.findByText("Ana", { selector: "p" }, { timeout: 5000 });
    fireEvent.click(within(fila("Ana")).getByText("Dar de baja"));
    expect(confirmar).toHaveBeenCalledWith("¿Dar de baja a Ana? Su sesión y su caja se cierran al instante.");
    expect(m.baja).not.toHaveBeenCalled();
    fireEvent.click(within(fila("Ana")).getByText("Dar de baja"));
    await waitFor(() => expect(m.baja).toHaveBeenCalledWith("e1"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Empleado dado de baja");
  });
});
