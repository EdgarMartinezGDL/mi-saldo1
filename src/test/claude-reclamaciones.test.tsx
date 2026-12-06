import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route } from "@/routes/negocio.reclamaciones";

// Reclamaciones del dueño: lista por pestaña, detalle y las tres resoluciones. Aprobar abona dinero o sellos:
// con TOTP, la cantidad solo viaja si el dueño la cambió y la confirmación dice cuánto y a quién.
const m = vi.hoisted(() => ({
  lista: vi.fn(),
  detalle: vi.fn(),
  aprobar: vi.fn(),
  rechazar: vi.fn(),
  cancelar: vi.fn(),
  conTotp: vi.fn(),
  error: vi.fn(),
  conteos: vi.fn(),
  toastOk: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("sonner", () => ({ toast: { success: m.toastOk, error: vi.fn() } }));
vi.mock("@/components/negocio/comun", () => ({ SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/negocio/operacion-ui", async (o) => ({
  ...await o<typeof import("@/components/negocio/operacion-ui")>(),
  useRecargarConteos: () => m.conteos,
  errorOperacion: m.error,
  FilaMovimiento: ({ m: mov }: { m: { movimiento_id: string } }) => <li>{mov.movimiento_id}</li>,
}));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => m.conTotp }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/lib/api/operacion", async (o) => ({
  ...await o<typeof import("@/lib/api/operacion")>(),
  reclamaciones: m.lista,
  reclamacion: m.detalle,
  aprobarReclamacion: m.aprobar,
  rechazarReclamacion: m.rechazar,
  cancelarReclamacion: m.cancelar,
}));

type Rec = Record<string, unknown>;
const rec = (extra: Rec = {}): Rec => ({
  reclamacion_id: "r1", folio: "R-0001", estado: "pendiente", modulo: "monedero", cantidad_reclamada: 25_050, cantidad_aprobada: null, tarjeta: null,
  cliente: { nombre: "Juan", apellido_paterno: "Pérez" }, fecha_compra: "2026-12-01", creado_en: "2026-12-02T18:00:00Z", creado_por: { nombre: "Ana" },
  descripcion: "Pagó y no se registró", referencia_ticket: null, resuelto_por: null, resuelto_en: null, resolucion_nota: null, ...extra,
});
const Pantalla = (Route as unknown as { options: { component: ComponentType } }).options.component;
const pinta = () => render(<QueryClientProvider client={new QueryClient()}><Pantalla /></QueryClientProvider>);
const hoja = () => screen.getByRole("dialog");
const abrir = async (r: Rec, historial: Rec[] = []) => {
  m.lista.mockResolvedValue({ reclamaciones: [r], siguiente: null });
  m.detalle.mockResolvedValue({ reclamacion: r, historial: { movimientos: historial, siguiente: null } });
  pinta();
  fireEvent.click(await screen.findByText(String(r["folio"]), {}, { timeout: 5000 }));
  await screen.findByText(`Reclamación ${r["folio"]}`, {}, { timeout: 5000 });
};
const confirmar = async () => fireEvent.click(within(await screen.findByRole("alertdialog", {}, { timeout: 5000 })).getByText("Sí, continuar"));

beforeEach(() => {
  vi.clearAllMocks();
  m.conTotp.mockImplementation((fn: () => unknown) => fn());
  m.aprobar.mockResolvedValue({});
  m.rechazar.mockResolvedValue({});
  m.cancelar.mockResolvedValue({});
});
afterEach(cleanup);

describe("Reclamaciones: lista", () => {
  it("'Pendientes' filtra por estado; 'Todas' no; cada una con su vacío", async () => {
    m.lista.mockResolvedValue({ reclamaciones: [], siguiente: null });
    pinta();
    await screen.findByText("No hay reclamaciones pendientes.", {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ estado: "pendiente", limite: 50 });
    fireEvent.click(screen.getByText("Todas"));
    await screen.findByText("No hay reclamaciones.", {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ limite: 50 });
  });

  it("la fila dice cliente, cantidad, fecha y quién la levantó; la aprobada por menos dice cuánto se abonó", async () => {
    m.lista.mockResolvedValue({ reclamaciones: [
      rec(),
      rec({ reclamacion_id: "r2", folio: "R-0002", estado: "aprobada", modulo: "tarjetas_sellos", cantidad_reclamada: 3, cantidad_aprobada: 1, tarjeta: { nombre: "Café" }, creado_por: null }),
    ], siguiente: null });
    pinta();
    await screen.findByText("R-0001", {}, { timeout: 5000 });
    expect(screen.getByText("Juan Pérez · $250.50 de saldo")).toBeInTheDocument();
    expect(screen.getByText(/Levantó: Ana/)).toBeInTheDocument();
    expect(screen.getByText("Juan Pérez · 3 sellos de Café · se abonaron 1 sello")).toBeInTheDocument();
    expect(screen.getByText("Aprobada")).toBeInTheDocument();
  });

  it("'Cargar más' manda el cursor y agrega", async () => {
    m.lista.mockResolvedValueOnce({ reclamaciones: [rec()], siguiente: { antes_de: "2026-12-01T00:00:00Z", antes_id: "r1" } })
      .mockResolvedValueOnce({ reclamaciones: [rec({ reclamacion_id: "r2", folio: "R-0002" })], siguiente: null });
    pinta();
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText("R-0002", {}, { timeout: 5000 });
    expect(m.lista).toHaveBeenLastCalledWith({ estado: "pendiente", limite: 50, antes_de: "2026-12-01T00:00:00Z", antes_id: "r1" });
    expect(screen.getByText("R-0001")).toBeInTheDocument();
    expect(screen.queryByText("Cargar más")).toBeNull();
  });

  it("si falla la lista avisa y muestra el vacío", async () => {
    m.lista.mockRejectedValue(new Error("red"));
    pinta();
    await screen.findByText("No hay reclamaciones pendientes.", {}, { timeout: 5000 });
    expect(m.error).toHaveBeenCalled();
  });
});

describe("Reclamaciones: detalle", () => {
  it("muestra datos, 'sin ticket' y los movimientos de ese día", async () => {
    await abrir(rec(), [{ movimiento_id: "mov-1" }]);
    const h = within(hoja());
    expect(h.getByText("Pagó y no se registró")).toBeInTheDocument();
    expect(h.getByText("Ticket: sin ticket")).toBeInTheDocument();
    expect(h.getByText("mov-1")).toBeInTheDocument();
    expect(h.getByText("Aprobar")).toBeInTheDocument();
  });

  it("una resuelta muestra quién la resolvió y su nota, sin botones de acción", async () => {
    await abrir(rec({ estado: "rechazada", resuelto_por: { nombre: "Luis", apellido_paterno: "Gómez" }, resolucion_nota: "No hay ticket" }));
    const h = within(hoja());
    expect(h.getByText(/Resolvió: Luis Gómez/)).toBeInTheDocument();
    expect(h.getByText("Nota: No hay ticket")).toBeInTheDocument();
    expect(h.getByText("No hay movimientos de ese día")).toBeInTheDocument();
    expect(h.queryByText("Aprobar")).toBeNull();
  });

  it("si el detalle no carga avisa y cierra", async () => {
    m.lista.mockResolvedValue({ reclamaciones: [rec()], siguiente: null });
    m.detalle.mockRejectedValue(new Error("404"));
    pinta();
    fireEvent.click(await screen.findByText("R-0001", {}, { timeout: 5000 }));
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 5000 });
  });
});

describe("Reclamaciones: aprobar", () => {
  it("con la misma cantidad no manda 'cantidad'; usa TOTP, avisa, cierra, recarga y actualiza conteos", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    expect(within(hoja()).getByDisplayValue("250.50")).toBeInTheDocument();
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    expect(await screen.findByText("¿Aprobar y abonar $250.50 a Juan Pérez?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar();
    await waitFor(() => expect(m.aprobar).toHaveBeenCalledWith("r1", {}), { timeout: 5000 });
    expect(m.conTotp).toHaveBeenCalledTimes(1);
    expect(m.toastOk).toHaveBeenCalledWith("Aprobada: se abonó $250.50 y le avisamos al cliente");
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.conteos).toHaveBeenCalled();
  });

  it("con otra cantidad y nota manda las dos (en centavos)", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    fireEvent.change(within(hoja()).getByDisplayValue("250.50"), { target: { value: "$100" } });
    fireEvent.change(within(hoja()).getByRole("textbox", { name: /Nota \(opcional\)/ }), { target: { value: "  Solo el ticket de 100  " } });
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    expect(await screen.findByText("¿Aprobar y abonar $100.00 a Juan Pérez?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar();
    await waitFor(() => expect(m.aprobar).toHaveBeenCalledWith("r1", { cantidad: 10_000, nota: "Solo el ticket de 100" }), { timeout: 5000 });
  });

  it("sellos: cantidad entera y la confirmación dice la tarjeta", async () => {
    await abrir(rec({ modulo: "tarjetas_sellos", cantidad_reclamada: 2, tarjeta: { nombre: "Café" } }));
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    fireEvent.change(within(hoja()).getByDisplayValue("2"), { target: { value: "1x" } });
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    expect(await screen.findByText("¿Aprobar y abonar 1 sello de Café a Juan Pérez?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar();
    await waitFor(() => expect(m.aprobar).toHaveBeenCalledWith("r1", { cantidad: 1 }), { timeout: 5000 });
  });

  it("cantidad en cero no deja aprobar", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    fireEvent.change(within(hoja()).getByDisplayValue("250.50"), { target: { value: "0" } });
    expect(within(hoja()).getByText("Aprobar").closest("button")).toBeDisabled();
  });

  it("si el TOTP se cancela no aprueba ni recarga", async () => {
    m.conTotp.mockRejectedValue(new Error("cancelado"));
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    await confirmar();
    await waitFor(() => expect(m.error).toHaveBeenCalled(), { timeout: 5000 });
    expect(m.aprobar).not.toHaveBeenCalled();
    expect(m.toastOk).not.toHaveBeenCalled();
    expect(m.lista).toHaveBeenCalledTimes(1);
  });

  it("'ya_resuelta' (otro la resolvió antes) avisa y recarga la lista", async () => {
    m.aprobar.mockRejectedValue(new ApiError(409, { codigo: "ya_resuelta" }));
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    fireEvent.click(within(hoja()).getByText("Aprobar"));
    await confirmar();
    await waitFor(() => expect(m.lista).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(m.error).toHaveBeenCalled();
    expect(m.toastOk).not.toHaveBeenCalled();
  });
});

describe("Reclamaciones: rechazar y cancelar", () => {
  it("rechazar pide nota de al menos 5 letras (sin contar espacios) y la manda recortada, sin TOTP", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Rechazar"));
    const nota = within(hoja()).getByRole("textbox", { name: /Nota/ });
    const boton = within(hoja()).getByText("Rechazar").closest("button")!;
    fireEvent.change(nota, { target: { value: "   ab   " } });
    expect(boton).toBeDisabled();
    fireEvent.change(nota, { target: { value: "  Sin ticket  " } });
    expect(boton).not.toBeDisabled();
    fireEvent.click(boton);
    expect(await screen.findByText("¿Rechazar la reclamación?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar();
    await waitFor(() => expect(m.rechazar).toHaveBeenCalledWith("r1", "Sin ticket"), { timeout: 5000 });
    expect(m.conTotp).not.toHaveBeenCalled();
    expect(m.toastOk).toHaveBeenCalledWith("Rechazada");
  });

  it("cancelar por error de captura pide motivo y avisa que no se le dice al cliente", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Cancelar por error de captura"));
    expect(within(hoja()).getByText("No se le avisa al cliente")).toBeInTheDocument();
    fireEvent.change(within(hoja()).getByRole("textbox", { name: /Motivo/ }), { target: { value: "Duplicada" } });
    fireEvent.click(within(hoja()).getByText("Cancelar reclamación"));
    expect(await screen.findByText("¿Cancelar por error de captura?", {}, { timeout: 5000 })).toBeInTheDocument();
    await confirmar();
    await waitFor(() => expect(m.cancelar).toHaveBeenCalledWith("r1", "Duplicada"), { timeout: 5000 });
    expect(m.toastOk).toHaveBeenCalledWith("Cancelada");
  });

  it("'Volver' regresa a las tres opciones y al elegir otra la nota empieza vacía", async () => {
    await abrir(rec());
    fireEvent.click(within(hoja()).getByText("Rechazar"));
    fireEvent.change(within(hoja()).getByRole("textbox", { name: /Nota/ }), { target: { value: "Algo escrito" } });
    fireEvent.click(within(hoja()).getByText("Volver"));
    fireEvent.click(within(hoja()).getByText("Cancelar por error de captura"));
    expect((within(hoja()).getByRole("textbox", { name: /Motivo/ }) as HTMLTextAreaElement).value).toBe("");
  });
});
