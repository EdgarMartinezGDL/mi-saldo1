import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { Movimiento } from "@/lib/api/operacion";
import { CampoTexto, Confirmar, errorOperacion, FilaMovimiento, Pestanas } from "@/components/negocio/operacion-ui";

// Piezas comunes de las pantallas del negocio: mensajes de error (membresía vencida, tope
// diario con lo disponible, TOTP cancelado), renglón de movimiento y confirmación que no se cierra a medias.
const m = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: m.error } }));
vi.mock("@/lib/api/dueno", () => ({ dashboard: vi.fn() }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("errorOperacion", () => {
  it("TOTP cancelado: no dice nada", () => {
    errorOperacion(new ApiError(400, { codigo: "totp_cancelado" }));
    expect(m.error).not.toHaveBeenCalled();
  });
  it("membresía vencida (402 o código): aviso con enlace a la membresía", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    try {
      errorOperacion(new ApiError(402, {}));
      errorOperacion(new ApiError(403, { codigo: "membresia_vencida" }));
      expect(m.error).toHaveBeenCalledTimes(2);
      const [texto, opciones] = m.error.mock.calls[0]!;
      expect(texto).toBe("Tu membresía está vencida: regulariza tu pago para hacer cambios");
      expect(opciones.action.label).toBe("Ver membresía");
      opciones.action.onClick();
      expect(assign).toHaveBeenCalledWith("/negocio/membresia");
    } finally { vi.unstubAllGlobals(); }
  });
  it("429: usa el mensaje del cliente HTTP (con la espera)", () => {
    const e = new ApiError(429, { codigo: "tope_diario_excedido" }, 30);
    errorOperacion(e);
    expect(m.error).toHaveBeenCalledWith(e.message);
  });
  it("tope diario: agrega lo disponible hoy en pesos o en sellos", () => {
    errorOperacion(new ApiError(422, { codigo: "tope_diario_excedido", disponible_hoy: 15050 }), "monedero");
    errorOperacion(new ApiError(422, { codigo: "tope_diario_excedido", disponible_hoy: 1 }), "tarjetas_sellos");
    errorOperacion(new ApiError(422, { codigo: "tope_diario_excedido", disponible_hoy: 3 }), "tarjetas_sellos");
    errorOperacion(new ApiError(422, { codigo: "tope_diario_excedido" }));
    expect(m.error.mock.calls.map((c) => c[0])).toEqual([
      "Ya se alcanzó el tope diario de ajustes. Disponible hoy: $150.50.",
      "Ya se alcanzó el tope diario de ajustes. Disponible hoy: 1 sello.",
      "Ya se alcanzó el tope diario de ajustes. Disponible hoy: 3 sellos.",
      "Ya se alcanzó el tope diario de ajustes.",
    ]);
  });
  it("mensajes propios de la pantalla ganan a los generales; sin código usa el del servidor o uno genérico", () => {
    errorOperacion(new ApiError(404, { codigo: "no_encontrada" }), undefined, { no_encontrada: "Ese cliente ya no existe." });
    errorOperacion(new ApiError(404, { codigo: "no_encontrada" }));
    errorOperacion(new ApiError(422, { codigo: "codigo_nuevo_sin_texto", message: "Detalle del servidor" }));
    errorOperacion(new Error("red"));
    expect(m.error.mock.calls.map((c) => c[0])).toEqual([
      "Ese cliente ya no existe.",
      "No encontramos esa solicitud.",
      new ApiError(422, { codigo: "codigo_nuevo_sin_texto", message: "Detalle del servidor" }).message,
      "No se pudo completar.",
    ]);
  });
});

describe("FilaMovimiento", () => {
  type Cambios = Partial<Omit<Movimiento, "cliente">> & { cliente?: Movimiento["cliente"] | undefined };
  const mov = (x: Cambios): Movimiento => {
    const r: Record<string, unknown> = {
    movimiento_id: "m1", fecha: "2026-12-07T18:30:00Z", jornada: "2026-12-07", modulo: "monedero", tipo: "acumulacion",
    cliente: { nombre: "Ana", apellido_paterno: "Luna", telefono: "+525512345678" } as Movimiento["cliente"],
    operador: { nombre: "Beto" } as Movimiento["operador"], ...x,
    };
    if (!r["cliente"]) delete r["cliente"];
    return r as unknown as Movimiento;
  };
  const fila = (x: Cambios) => { cleanup(); render(<ul><FilaMovimiento m={mov(x)} /></ul>); return screen.getByRole("listitem"); };

  it.each<[Partial<Movimiento>, string, string]>([
    [{ monto_centavos: 1250, monto_compra_centavos: 25000 }, "Ganó $12.50 (compra de $250.00)", "+$12.50"],
    [{ tipo: "canje", monto_centavos: -5000 }, "Canjeó $50.00", "−$50.00"],
    [{ tipo: "ajuste_manual", monto_centavos: -100, motivo: "Error de captura" }, "Ajuste: Error de captura", "−$1.00"],
    [{ tipo: "expiracion", monto_centavos: -700 }, "Venció $7.00", "−$7.00"],
    [{ tipo: "referido", monto_centavos: 2000 }, "Premio por recomendar", "+$20.00"],
    [{ modulo: "tarjetas_sellos", cantidad: 1, tarjeta: "Café" }, "+1 sello en Café", "+1"],
    [{ modulo: "tarjetas_sellos", cantidad: 3 }, "+3 sellos en tarjeta", "+3"],
    [{ modulo: "tarjetas_sellos", tipo: "canje", cantidad: -10, tarjeta: "Café" }, "Canjeó un premio de Café", "−10"],
    [{ modulo: "tarjetas_sellos", tipo: "vencimiento", cantidad: -2, remanente_centavos: 3000, tarjeta: "Café" }, "Venció 2 sellos y $30.00 de avance en Café", "−2"],
    [{ modulo: "tarjetas_sellos", tipo: "vencimiento", cantidad: 0, remanente_centavos: 3000 }, "Venció $30.00 de avance", "0"],
    [{ modulo: "tarjetas_sellos", tipo: "vencimiento", cantidad: -1, tarjeta: "Café" }, "Venció 1 sello en Café", "−1"],
    [{ modulo: "tarjetas_sellos", tipo: "vencimiento", cantidad: 0 }, "Venció una tarjeta", "0"],
  ])("%o → %s", (x, titulo, valor) => {
    const li = fila(x);
    expect(within(li).getByText(titulo)).toBeInTheDocument();
    expect(within(li).getByText(valor)).toBeInTheDocument();
  });
  it("muestra cliente con teléfono, operador y color por signo; sin operador dice Sistema", () => {
    let li = fila({ monto_centavos: 100 });
    expect(li).toHaveTextContent("Ana Luna · 55 1234 5678 · Beto ·");
    expect(within(li).getByText("+$1.00")).toHaveClass("text-success-texto");
    li = fila({ tipo: "canje", monto_centavos: -100, operador: null, cliente: undefined });
    expect(li).toHaveTextContent("— · Sistema ·");
    expect(within(li).getByText("−$1.00")).toHaveClass("text-destructive");
  });
});

describe("Confirmar", () => {
  function Prueba({ accion }: { accion: () => Promise<void> }) {
    const [abierto, setAbierto] = useState(true);
    return <><span>{abierto ? "abierto" : "cerrado"}</span>
      <Confirmar abierto={abierto} onAbierto={setAbierto} titulo="¿Aprobar?" descripcion="Se suma al saldo." boton="Aprobar" accion={accion} /></>;
  }
  it("mientras envía: botón deshabilitado y no se puede cerrar", async () => {
    let soltar: () => void = () => {};
    const accion = vi.fn(() => new Promise<void>((r) => { soltar = r; }));
    render(<Prueba accion={accion} />);
    const dialogo = within(screen.getByRole("alertdialog"));
    expect(dialogo.getByText("Se suma al saldo.")).toBeInTheDocument();
    fireEvent.click(dialogo.getByText("Aprobar"));
    expect(dialogo.getByText("Enviando…").closest("button")).toBeDisabled();
    expect(dialogo.getByText("Cancelar")).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByText("abierto")).toBeInTheDocument();
    soltar();
    await waitFor(() => expect(dialogo.getByText("Aprobar").closest("button")).toBeEnabled());
    expect(accion).toHaveBeenCalledTimes(1);
  });
  it("si la acción falla, el botón vuelve a estar disponible", async () => {
    const accion = vi.fn().mockRejectedValue(new Error("red"));
    render(<Prueba accion={async () => { await accion().catch(() => {}); }} />);
    fireEvent.click(screen.getByText("Aprobar"));
    await waitFor(() => expect(screen.getByText("Aprobar").closest("button")).toBeEnabled());
  });
  it("Cancelar cierra cuando no está enviando", async () => {
    render(<Prueba accion={vi.fn()} />);
    fireEvent.click(screen.getByText("Cancelar"));
    await waitFor(() => expect(screen.getByText("cerrado")).toBeInTheDocument());
  });
});

describe("CampoTexto y Pestanas", () => {
  it("cuenta caracteres y respeta el máximo", () => {
    const onChange = vi.fn();
    render(<CampoTexto etiqueta="Motivo" ayuda="De 5 a 500" valor="Hola" onChange={onChange} max={20} />);
    expect(screen.getByText("4/20")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveAttribute("maxLength", "20");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hola mundo" } });
    expect(onChange).toHaveBeenCalledWith("Hola mundo");
  });
  it("marca la pestaña elegida y avisa el cambio", () => {
    const onChange = vi.fn();
    render(<Pestanas valor="pendientes" onChange={onChange} opciones={[["pendientes", "Pendientes"], ["resueltas", "Resueltas"]]} />);
    expect(screen.getByText("Pendientes")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Resueltas")).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByText("Resueltas"));
    expect(onChange).toHaveBeenCalledWith("resueltas");
  });
});
