import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FranjaCaja } from "@/components/caja/franja-caja";

// Franja de la Caja: hasta qué hora está abierta (zona del negocio), aviso de pago pendiente,
// cerrar la caja con confirmación que no se cierra a medias, y la ayuda de atajos con "?".
const m = vi.hoisted(() => ({ cerrar: vi.fn(), avisar: vi.fn(), mouse: false }));
vi.mock("@/lib/api/caja", () => ({ cerrarCaja: m.cerrar }));
vi.mock("@/components/caja/caja-contexto", () => ({ avisarError: m.avisar }));
vi.mock("@/components/caja/teclado", async (o) => ({ ...await o<typeof import("@/components/caja/teclado")>(), useConMouse: () => m.mouse }));

const pintar = (props: Partial<Parameters<typeof FranjaCaja>[0]> = {}) => {
  const onCerrada = vi.fn();
  render(<FranjaCaja venceEn="2026-12-08T04:30:00Z" zona="America/Mexico_City" gracia={false} onCerrada={onCerrada} {...props} />);
  return onCerrada;
};

beforeEach(() => { vi.clearAllMocks(); m.mouse = false; });
afterEach(cleanup);

describe("Franja de la Caja", () => {
  it("muestra la hora de cierre en la zona del negocio (24 h)", () => {
    pintar();
    expect(screen.getByText("Caja abierta hasta las 22:30")).toBeInTheDocument();
  });
  it("otra zona, otra hora; sin hora solo 'Caja abierta'", () => {
    pintar({ zona: "America/Tijuana" });
    expect(screen.getByText("Caja abierta hasta las 20:30")).toBeInTheDocument();
    cleanup();
    pintar({ venceEn: null });
    expect(screen.getByText("Caja abierta")).toBeInTheDocument();
  });
  it("en gracia avisa el pago pendiente", () => {
    pintar({ gracia: true });
    expect(screen.getByText("El negocio tiene un pago pendiente.")).toBeInTheDocument();
  });
  it("cerrar: pide confirmación, cierra y avisa", async () => {
    m.cerrar.mockResolvedValue({});
    const onCerrada = pintar();
    fireEvent.click(screen.getByText("Cerrar caja"));
    const d = within(await screen.findByRole("alertdialog"));
    expect(d.getByText(/tendrás que escribir el PIN POS/)).toBeInTheDocument();
    fireEvent.click(d.getByText("Sí, cerrar caja"));
    await waitFor(() => expect(onCerrada).toHaveBeenCalledTimes(1));
    expect(m.cerrar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
  it("mientras cierra no se puede cancelar ni cerrar con Esc", async () => {
    let soltar: () => void = () => {};
    m.cerrar.mockReturnValue(new Promise<void>((r) => { soltar = r; }));
    const onCerrada = pintar();
    fireEvent.click(screen.getByText("Cerrar caja"));
    const d = within(await screen.findByRole("alertdialog"));
    fireEvent.click(d.getByText("Sí, cerrar caja"));
    expect(d.getByText("Cerrando…").closest("button")).toBeDisabled();
    expect(d.getByText("Cancelar")).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    soltar();
    await waitFor(() => expect(onCerrada).toHaveBeenCalled());
  });
  it("si falla al cerrar: avisa y la caja sigue abierta", async () => {
    const err = new Error("red");
    m.cerrar.mockRejectedValue(err);
    const onCerrada = pintar();
    fireEvent.click(screen.getByText("Cerrar caja"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Sí, cerrar caja"));
    await waitFor(() => expect(m.avisar).toHaveBeenCalledWith(err));
    expect(onCerrada).not.toHaveBeenCalled();
    expect(screen.getByText("Sí, cerrar caja").closest("button")).toBeEnabled();
  });
  it("Cancelar no cierra la caja", async () => {
    pintar();
    fireEvent.click(screen.getByText("Cerrar caja"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Cancelar"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.cerrar).not.toHaveBeenCalled();
  });
  it("'?' abre la ayuda de atajos; con mouse también hay botón", async () => {
    m.mouse = true;
    pintar();
    fireEvent.keyDown(window, { key: "?" });
    expect(await screen.findByText("Atajos de la caja", { selector: "h2" })).toBeInTheDocument();
    expect(screen.getByText("Acumular · Canjear · Reclamación: compra no registrada (en la ficha)")).toBeInTheDocument();
    cleanup();
    pintar();
    fireEvent.click(screen.getByText("Atajos (?)"));
    expect(await screen.findByText("Atajos de la caja", { selector: "h2" })).toBeInTheDocument();
  });
  it("sin mouse (celular o tablet táctil) no muestra el botón de atajos", () => {
    pintar();
    expect(screen.queryByText("Atajos (?)")).toBeNull();
  });
});
