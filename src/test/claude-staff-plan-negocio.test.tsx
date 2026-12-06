import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BloqueDueno, PlanNegocio } from "@/components/staff/plan-negocio";
import { ApiError } from "@/lib/api/client";

// Staff → plan del negocio: módulos (retirar/activar con motivo), límite de tarjetas, zona horaria y WhatsApp;
// y el bloque del dueño (reenviar invitación). Solo el admin edita; los errores definitivos cierran el diálogo.
const m = vi.hoisted(() => ({
  modulo: vi.fn(), limite: vi.fn(), zona: vi.fn(), whatsapp: vi.fn(), portafolios: vi.fn(), reenviar: vi.fn(),
  toastOk: vi.fn(), toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: m.toastError } }));
vi.mock("@/lib/api/staff", async (o) => ({
  ...await o<typeof import("@/lib/api/staff")>(),
  cambiarModulo: m.modulo, cambiarLimiteTarjetas: m.limite, cambiarZonaHoraria: m.zona, cambiarWhatsapp: m.whatsapp, portafolios: m.portafolios, reenviarInvitacionDueno: m.reenviar,
}));

type D = Parameters<typeof PlanNegocio>[0]["d"];
const base = (extra: Record<string, unknown> = {}) => ({
  negocio_id: "n1", nombre_comercial: "Café Luna", activo: true, membresia_pagada: true, movimientos: [],
  membresia: { estado: "activa", fecha_inicio: "2026-11-01", fecha_vencimiento: "2026-12-31", dias_para_vencer: 25, bloqueo_desde: "2027-01-03", aviso_pago_pendiente: false },
  modulos: [
    { modulo: "monedero", estado: "activo", fecha_activacion: "2026-11-01", retiro_desde: null },
    { modulo: "tarjetas_sellos", estado: "en_retiro", fecha_activacion: "2026-11-01", retiro_desde: "2026-12-01" },
  ],
  limite_tarjetas_activas: 3, zona_horaria: "America/Mexico_City",
  whatsapp: { portafolio_id: "pf-1", numero_whatsapp: "+523300000001", estado_portafolio: "activo", asignado_en: "2026-11-01" },
  dueno: { persona_id: "p1", nombre: "Yolanda", apellido_paterno: "Ruiz", telefono: "+523312345678", correo: null, cuenta_activada: false, tiene_2fa: false },
  ...extra,
}) as unknown as D;
const onCambio = vi.fn();
const pinta = (d: D = base(), admin = true) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><BloqueDueno d={d} admin={admin} /><PlanNegocio d={d} admin={admin} onCambio={onCambio} /></QueryClientProvider>);
const dialogo = () => screen.findByRole("alertdialog", {}, { timeout: 5000 });
const motivo = (d: HTMLElement, texto: string) => fireEvent.change(within(d).getByLabelText("Motivo"), { target: { value: texto } });
const editar = (etiqueta: string) => fireEvent.click(within(screen.getByText(etiqueta).closest("div.flex.flex-col.gap-4") as HTMLElement).getByText("Editar"));

beforeEach(() => {
  vi.clearAllMocks();
  m.portafolios.mockResolvedValue({ portafolios: [
    { portafolio_id: "pf-1", numero_whatsapp: "+523300000001", estado: "activo", libres: 5 },
    { portafolio_id: "pf-2", numero_whatsapp: "+523300000002", estado: "activo", libres: 2 },
    { portafolio_id: "pf-3", numero_whatsapp: "+523300000003", estado: "retirado", libres: 9 },
  ] });
});
afterEach(cleanup);

describe("Staff → dueño", () => {
  it("datos del dueño, aviso sin correo y reenviar invitación (solo admin y si no activó)", async () => {
    m.reenviar.mockResolvedValue({ invitacion_vence_en: "2026-12-09T18:00:00Z" });
    pinta();
    expect(screen.getByText("Yolanda Ruiz")).toBeInTheDocument();
    expect(screen.getByText("33 1234 5678")).toBeInTheDocument();
    expect(screen.getByText("Sin correo: no podrá recuperar su acceso")).toBeInTheDocument();
    expect(screen.getByText("Invitación pendiente · Sin 2FA")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Reenviar invitación"));
    fireEvent.click(within(await dialogo()).getByText("Sí, reenviar"));
    await waitFor(() => expect(m.reenviar).toHaveBeenCalledWith("n1"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith(expect.stringMatching(/^Invitación enviada; vence el /));
  });

  it("cuenta activada o soporte: sin botón de reenviar; sin dueño no se pinta", () => {
    const d = base({ dueno: { persona_id: "p1", nombre: "Yola", apellido_paterno: null, telefono: null, correo: "y@x.mx", cuenta_activada: true, tiene_2fa: true } });
    const { unmount } = pinta(d);
    expect(screen.getByText("Cuenta activada · Con 2FA")).toBeInTheDocument();
    expect(screen.queryByText("Reenviar invitación")).toBeNull();
    unmount();
    pinta(base(), false);
    expect(screen.queryByText("Reenviar invitación")).toBeNull();
    cleanup();
    pinta(base({ dueno: null }));
    expect(screen.queryByText("Dueño")).toBeNull();
  });
});

describe("Staff → módulos", () => {
  it("dice el estado; retirar pide motivo de 5+ y manda activo=false", async () => {
    m.modulo.mockResolvedValue({ estado: "en_retiro" });
    pinta();
    expect(screen.getByText(/^En retiro desde 1 dic.*solo se canjea lo que hay$/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Retirar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Retirar Monedero?")).toBeInTheDocument();
    const boton = within(d).getByText("Sí, retirar");
    motivo(d, "  abc  ");
    expect(boton).toBeDisabled();
    motivo(d, "  Lo pidió el dueño por WhatsApp  ");
    fireEvent.click(boton);
    await waitFor(() => expect(m.modulo).toHaveBeenCalledWith("n1", "monedero", false, "Lo pidió el dueño por WhatsApp"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Quedó en retiro");
    expect(onCambio).toHaveBeenCalled();
  });

  it("activar uno en retiro manda activo=true; 'ultimo_modulo' avisa y cierra", async () => {
    m.modulo.mockRejectedValue(new ApiError(409, { codigo: "ultimo_modulo" }));
    pinta();
    fireEvent.click(screen.getByText("Activar"));
    const d = await dialogo();
    motivo(d, "Reactivación pedida");
    fireEvent.click(within(d).getByText("Sí, activar"));
    await waitFor(() => expect(m.modulo).toHaveBeenCalledWith("n1", "tarjetas_sellos", true, "Reactivación pedida"), { timeout: 5000 });
    expect(m.toastError).toHaveBeenCalledWith("Debe quedar otro módulo que acumule");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
    expect(onCambio).not.toHaveBeenCalled();
  });

  it("soporte no ve botones ni 'Editar'", () => {
    pinta(base(), false);
    expect(screen.queryByText("Retirar")).toBeNull();
    expect(screen.queryByText("Editar")).toBeNull();
    expect(m.portafolios).not.toHaveBeenCalled();
  });
});

describe("Staff → límite de tarjetas", () => {
  it("de 1 a 50; guarda y dice antes y activas", async () => {
    m.limite.mockResolvedValue({ limite_tarjetas_activas: 5, antes: 3, activas: 2 });
    pinta();
    editar("Límite de tarjetas activas");
    const input = screen.getByLabelText("Límite de tarjetas activas");
    fireEvent.change(input, { target: { value: "0" } });
    expect(screen.getByText("Guardar").closest("button")).toBeDisabled();
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar el límite a 5 tarjetas activas?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.limite).toHaveBeenCalledWith("n1", 5), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Límite: 5 (antes 3; activas 2)");
  });

  it("por debajo de las activas: dice cuántas hay", async () => {
    m.limite.mockRejectedValue(new ApiError(409, { codigo: "limite_menor_a_activas", activas: 4 }));
    pinta();
    editar("Límite de tarjetas activas");
    fireEvent.change(screen.getByLabelText("Límite de tarjetas activas"), { target: { value: "1" } });
    fireEvent.click(screen.getByText("Guardar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar el límite a 1 tarjeta activa?")).toBeInTheDocument();
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("El límite no puede quedar por debajo de las tarjetas activas (activas: 4)"), { timeout: 5000 });
  });
});

describe("Staff → zona horaria", () => {
  it("pide motivo, avisa que cierra las cajas y muestra las advertencias", async () => {
    m.zona.mockResolvedValue({ zona_horaria: "America/Cancun", antes: "America/Mexico_City", cajas_cerradas: 2, advertencias: ["Hay cortes pendientes."] });
    pinta();
    expect(screen.getByText("Centro (Ciudad de México)")).toBeInTheDocument();
    editar("Zona horaria");
    fireEvent.change(screen.getByLabelText("Zona horaria"), { target: { value: "America/Cancun" } });
    fireEvent.click(screen.getByText("Guardar"));
    const d = await dialogo();
    expect(within(d).getByText("¿Cambiar la zona horaria a Quintana Roo (Cancún)?")).toBeInTheDocument();
    expect(within(d).getByText(/cierra las cajas/)).toBeInTheDocument();
    motivo(d, "El negocio está en Cancún");
    fireEvent.click(within(d).getByText("Sí, cambiar"));
    await waitFor(() => expect(m.zona).toHaveBeenCalledWith("n1", "America/Cancun", "El negocio está en Cancún"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Zona horaria: Quintana Roo (Cancún). Cajas cerradas: 2", { description: "Hay cortes pendientes." });
    expect(await screen.findByText("Quintana Roo (Cancún)", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("'Otra…' vacía no deja guardar", () => {
    pinta();
    editar("Zona horaria");
    fireEvent.change(screen.getByLabelText("Zona horaria"), { target: { value: "__otra" } });
    expect(screen.getByLabelText("Zona horaria IANA")).toBeInTheDocument();
    expect(screen.getByText("Guardar").closest("button")).toBeDisabled();
  });
});

describe("Staff → WhatsApp del negocio", () => {
  it("mover: solo portafolios activos con lugar y distintos al actual; pide motivo", async () => {
    m.whatsapp.mockResolvedValue({});
    pinta();
    expect(screen.getByText("pf-1 · 33 0000 0001")).toBeInTheDocument();
    editar("WhatsApp");
    await screen.findByText("pf-2 · 2 libres", {}, { timeout: 5000 });
    expect([...(screen.getByLabelText("Portafolio") as HTMLSelectElement).options].map((o) => o.value)).toEqual(["", "pf-2"]);
    fireEvent.change(screen.getByLabelText("Portafolio"), { target: { value: "pf-2" } });
    fireEvent.click(screen.getByText("Mover"));
    const d = await dialogo();
    expect(within(d).getByText("¿Mover el WhatsApp a pf-2?")).toBeInTheDocument();
    motivo(d, "Se llenó el portafolio");
    fireEvent.click(within(d).getByText("Sí, mover"));
    await waitFor(() => expect(m.whatsapp).toHaveBeenCalledWith("n1", { portafolio_id: "pf-2", motivo: "Se llenó el portafolio" }), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("WhatsApp en pf-2");
  });

  it("sin número: asignar no pide motivo ni lo manda", async () => {
    m.whatsapp.mockResolvedValue({});
    pinta(base({ whatsapp: null }));
    expect(screen.getByText("Sin número")).toBeInTheDocument();
    editar("WhatsApp");
    await screen.findByText("pf-1 · 5 libres", {}, { timeout: 5000 });
    fireEvent.change(screen.getByLabelText("Portafolio"), { target: { value: "pf-1" } });
    fireEvent.click(screen.getByText("Asignar"));
    const d = await dialogo();
    expect(within(d).queryByLabelText("Motivo")).toBeNull();
    fireEvent.click(within(d).getByText("Sí, asignar"));
    await waitFor(() => expect(m.whatsapp).toHaveBeenCalledWith("n1", { portafolio_id: "pf-1" }), { timeout: 5000 });
  });
});
