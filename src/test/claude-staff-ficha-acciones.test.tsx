import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccionesPersona, DatosFicha } from "@/components/staff/ficha-acciones";
import { ApiError } from "@/lib/api/client";
import type { FichaPersona } from "@/lib/api/staff";

// Staff → acciones sobre una persona: baja como cliente (irreversible: muestra lo que pierde y va con TOTP),
// retirar promociones, liberar el teléfono, restablecer 2FA y asignar un número nuevo con código por correo.
const m = vi.hoisted(() => ({
  baja: vi.fn(), promo: vi.fn(), liberar: vi.fn(), totp: vi.fn(), solicitar: vi.fn(), confirmar: vi.fn(),
  conTotp: vi.fn(), verAuditoria: vi.fn(), toastOk: vi.fn(), toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/components/staff/restablecer-pin", () => ({ RestablecerPinStaff: () => null }));
vi.mock("@/components/staff/comun", async (o) => ({ ...await o<typeof import("@/components/staff/comun")>(), useStaffNav: () => ({ verAuditoria: m.verAuditoria }) }));
vi.mock("@/lib/api/staff", async (o) => ({
  ...await o<typeof import("@/lib/api/staff")>(),
  bajaClienteStaff: m.baja, retirarPromociones: m.promo, liberarTelefono: m.liberar, restablecerTotp: m.totp, solicitarTelefono: m.solicitar, confirmarTelefono: m.confirmar,
}));

const cliente = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  negocio_cliente_id: `nc-${id}`, negocio: { negocio_id: id, nombre_comercial: nombre, membresia: "activa" },
  monedero: { saldo_centavos: 12_550, fecha_vencimiento: null },
  tarjetas: [{ tarjeta_digital_id: "t1", tarjeta: "Café", estado: "completa", sellos_actuales: 10, sellos_requeridos: 10, fecha_vencimiento: null }],
  reclamaciones_pendientes: 1, cliente_desde: "2026-10-01", ultima_compra_en: null, acepta_promociones: true, ...extra,
});
const ficha = (extra: Record<string, unknown> = {}) => ({
  persona_id: "p1", nombre: "Ana", apellido_paterno: "Ruiz", apellido_materno: null, telefono: "+523312345678", correo: "ana@x.mx", cuenta_activada: true, tiene_2fa: true,
  roles: { dueno: [], empleado: [], cliente: 2, staff: false }, nacimiento_dia: 5, nacimiento_mes: 3, eliminada: false,
  clientes: [cliente("n1", "Café Luna"), cliente("n2", "Pan Sol", { monedero: null, tarjetas: [], reclamaciones_pendientes: 0, acepta_promociones: false })],
  ...extra,
}) as unknown as FichaPersona;
const onCambio = vi.fn();
const pinta = (f = ficha()) => render(<AccionesPersona f={f} onCambio={onCambio} />);
const dialogo = () => screen.findByRole("alertdialog", {}, { timeout: 5000 });
const motivo = (d: HTMLElement, t: string) => fireEvent.change(within(d).getByLabelText("Motivo"), { target: { value: t } });

beforeEach(() => {
  vi.clearAllMocks();
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
});
afterEach(cleanup);

describe("DatosFicha", () => {
  it("roles, cumpleaños con el mes en palabra, sesiones y avisos aceptados", () => {
    render(<DatosFicha f={ficha({
      roles: { dueno: [{ negocio_id: "n9", nombre_comercial: "Pan Sol" }], empleado: [], cliente: 1, staff: false },
      staff: { nivel: "admin", activo: false }, sesiones_abiertas: 1,
      avisos_privacidad: [{ version: "provisional-2026-12", aceptado_en: "2026-12-01T18:00:00Z", origen: "caja", negocio: "Café Luna" }],
    })} />);
    expect(screen.getByText("Dueño de Pan Sol · Cliente en 1 negocio · Staff (admin, de baja)")).toBeInTheDocument();
    expect(screen.getByText(/^Cumpleaños: 5 de marzo.* · 1 sesión abierta$/)).toBeInTheDocument();
    expect(screen.getByText(/^provisional-2026-12 · .* · en caja · Café Luna$/)).toBeInTheDocument();
  });

  it("sin teléfono avisa cuál tenía antes; sin datos dice 'Sin roles' y 'Sin cumpleaños'", () => {
    render(<DatosFicha f={ficha({ telefono: null, telefono_liberado: "+523399998888", telefono_liberado_en: "2026-12-01T18:00:00Z", roles: { dueno: [], empleado: [], cliente: 0, staff: false }, nacimiento_dia: null })} />);
    expect(screen.getByText(/^Sin teléfono \(antes 33 9999 8888, liberado el/)).toBeInTheDocument();
    expect(screen.getByText("Sin roles")).toBeInTheDocument();
    expect(screen.getByText("Sin cumpleaños")).toBeInTheDocument();
  });
});

describe("Acciones: baja como cliente", () => {
  it("muestra lo que pierde en todos sus negocios; elegir uno lo limita y lo manda", async () => {
    m.baja.mockResolvedValue({ cuenta_eliminada: false, sesiones_cerradas: 2, negocios: [{ negocio: { nombre_comercial: "Café Luna" }, saldo_centavos: 12_550, tarjetas: [], reclamaciones_pendientes: 0, referidos_pendientes: 0 }] });
    pinta();
    fireEvent.click(screen.getByText("Dar de baja como cliente"));
    const d = await dialogo();
    expect(within(d).getByText("Café Luna", { selector: "p" })).toBeInTheDocument();
    expect(within(d).getByText("Pan Sol", { selector: "p" })).toBeInTheDocument();
    expect(within(d).getByText("Café: 10 sellos y 1 premio")).toBeInTheDocument();
    expect(within(d).getByText("1 reclamación pendiente")).toBeInTheDocument();
    fireEvent.change(within(d).getByLabelText("Negocio"), { target: { value: "n1" } });
    expect(within(d).queryByText("Pan Sol", { selector: "p" })).toBeNull();
    motivo(d, "Lo pidió por WhatsApp WA-9");
    fireEvent.click(within(d).getByText("Sí, dar de baja"));
    await waitFor(() => expect(m.baja).toHaveBeenCalledWith("p1", { negocio_id: "n1", motivo: "Lo pidió por WhatsApp WA-9" }), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Baja hecha. Sesiones cerradas: 2");
    const comprobante = (await screen.findByText("Baja hecha. Perdió:", {}, { timeout: 5000 })).parentElement!;
    expect(within(comprobante).getByText("Saldo: $125.50")).toBeInTheDocument();
    expect(onCambio).toHaveBeenCalled();
  });

  it("en todos sus negocios no manda negocio_id; si quedó anonimizada lo dice", async () => {
    m.baja.mockResolvedValue({ cuenta_eliminada: true, sesiones_cerradas: 0, negocios: [] });
    pinta();
    fireEvent.click(screen.getByText("Dar de baja como cliente"));
    const d = await dialogo();
    motivo(d, "Solicitud ARCO de cancelación");
    fireEvent.click(within(d).getByText("Sí, dar de baja"));
    await waitFor(() => expect(m.baja).toHaveBeenCalledWith("p1", { motivo: "Solicitud ARCO de cancelación" }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Baja hecha: la persona quedó anonimizada");
  });

  it("TOTP cancelado: no da de baja ni muestra comprobante", async () => {
    m.conTotp.mockRejectedValue(new ApiError(403, { codigo: "totp_cancelado" }));
    pinta();
    fireEvent.click(screen.getByText("Dar de baja como cliente"));
    const d = await dialogo();
    motivo(d, "Solicitud ARCO de cancelación");
    fireEvent.click(within(d).getByText("Sí, dar de baja"));
    await waitFor(() => expect(m.conTotp).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.baja).not.toHaveBeenCalled();
    expect(m.toastError).not.toHaveBeenCalled();
    expect(screen.queryByText("Baja hecha. Perdió:")).toBeNull();
  });
});

describe("Acciones: promociones, teléfono y 2FA", () => {
  it("retirar promociones solo ofrece los negocios donde las acepta y dice dónde ya estaban retiradas", async () => {
    m.promo.mockResolvedValue({ retiradas: 1, negocios: [{ negocio_id: "n1", nombre_comercial: "Café Luna", retiradas: true }, { negocio_id: "n3", nombre_comercial: "Taller", retiradas: false }] });
    pinta();
    fireEvent.click(screen.getByText("Retirar promociones"));
    const d = await dialogo();
    expect([...(within(d).getByLabelText("Negocio") as HTMLSelectElement).options].map((o) => o.value)).toEqual(["", "n1"]);
    motivo(d, "No quiere mensajes");
    fireEvent.click(within(d).getByText("Sí, retirar"));
    await waitFor(() => expect(m.promo).toHaveBeenCalledWith("p1", { motivo: "No quiere mensajes" }), { timeout: 5000 });
    expect(m.conTotp).not.toHaveBeenCalled();
    expect(m.toastOk).toHaveBeenCalledWith("Se retiraron en 1 negocio", { description: "Ya las tenía retiradas: Taller" });
  });

  it("liberar el teléfono avisa si no tiene correo", async () => {
    m.liberar.mockResolvedValue({ tiene_correo: false, sesiones_revocadas: 3 });
    pinta();
    fireEvent.click(screen.getByText("Liberar el teléfono"));
    const d = await dialogo();
    expect(within(d).getByText("¿Liberar el 33 1234 5678?")).toBeInTheDocument();
    motivo(d, "Número reasignado por la compañía");
    fireEvent.click(within(d).getByText("Sí, liberar"));
    await waitFor(() => expect(m.liberar).toHaveBeenCalledWith("p1", { validacion_id: null, motivo: "Número reasignado por la compañía" }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Teléfono liberado. Sesiones cerradas: 3", { description: "No tiene correo: no podrá recuperar su cuenta hasta que le asignes un número" });
  });

  it("restablecer 2FA con TOTP y motivo", async () => {
    m.totp.mockResolvedValue({ restablecido: true, sesiones_revocadas: 1 });
    pinta();
    fireEvent.click(screen.getByText("Restablecer su 2FA"));
    const d = await dialogo();
    motivo(d, "Perdió su celular");
    fireEvent.click(within(d).getByText("Sí, restablecer"));
    await waitFor(() => expect(m.totp).toHaveBeenCalledWith("p1", "Perdió su celular"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("2FA restablecido. Sesiones cerradas: 1");
  });

  it("sin clientes, sin teléfono y sin 2FA no ofrece esas acciones", () => {
    pinta(ficha({ clientes: [], telefono: null, tiene_2fa: false }));
    expect(screen.queryByText("Dar de baja como cliente")).toBeNull();
    expect(screen.queryByText("Retirar promociones")).toBeNull();
    expect(screen.queryByText("Liberar el teléfono")).toBeNull();
    expect(screen.queryByText("Restablecer su 2FA")).toBeNull();
    expect(screen.getByText("Asignar un número nuevo")).toBeInTheDocument();
  });
});

describe("Acciones: asignar número nuevo", () => {
  const pedir = async () => {
    m.solicitar.mockResolvedValue({ cambio_id: "c1", expira_en: "2026-12-06T21:00:00Z", correo: "a***@x.mx" });
    pinta(ficha({ telefono: null }));
    fireEvent.change(screen.getByLabelText("Número nuevo"), { target: { value: "33 5555 6666" } });
    fireEvent.click(screen.getByText("Enviar código"));
    await screen.findByText(/^Le enviamos un código a a\*\*\*@x\.mx/, {}, { timeout: 5000 });
    expect(m.solicitar).toHaveBeenCalledWith("p1", "+523355556666");
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: "12a3456" } });
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("123456");
    fireEvent.click(screen.getByText("Confirmar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Asignar el 33 5555 6666 a Ana?")).toBeInTheDocument();
    return d;
  };

  it("pide código por correo y confirma con TOTP", async () => {
    m.confirmar.mockResolvedValue({});
    const d = await pedir();
    fireEvent.click(within(d).getByText("Sí, asignar"));
    await waitFor(() => expect(m.confirmar).toHaveBeenCalledWith("c1", "123456"), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Listo: entra con su PIN de acceso (6 dígitos) de siempre");
  });

  it("código incorrecto: dice los intentos que quedan y borra el código", async () => {
    m.confirmar.mockRejectedValue(new ApiError(422, { codigo: "codigo_incorrecto", intentos_restantes: 2 }));
    const d = await pedir();
    fireEvent.click(within(d).getByText("Sí, asignar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("Código incorrecto. Te quedan 2 intentos"), { timeout: 5000 });
    await waitFor(() => expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe(""), { timeout: 5000 });
  });

  it("código vencido: avisa y vuelve a pedir número", async () => {
    m.confirmar.mockRejectedValue(new ApiError(410, { codigo: "vencido" }));
    const d = await pedir();
    fireEvent.click(within(d).getByText("Sí, asignar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("El código venció. Pide otro código"), { timeout: 5000 });
    expect(await screen.findByText("Enviar código", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
