import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AvisoMonto } from "@/components/aviso-monto";
import { aCentavos, avisoMonto } from "@/lib/api/formato";

// B-18, careo del comité (2026-12-09, 3/3): un monto inválido ya no deja el botón apagado sin explicación.
afterEach(cleanup);

describe("avisoMonto: por qué no sirve el monto escrito", () => {
  it.each(["", "  ", "1.99", "1.9", "0.01", "1,500", "1,500.50", "250,5", ".5", "12345"])("'%s' no avisa (vacío o válido)", (t) => {
    expect(avisoMonto(t)).toBeNull();
  });

  // Careo del anexo del 10-dic (Q1, ChatGPT Z-01): si parece de miles, ejemplo fijo; nunca se propone el número escrito.
  it.each([
    ["1.500", "1,500.00"],
    ["1.999", "1,999.00"],
    ["250.505", "250,505.00"],
    ["1.500.000", "1,500,000.00"],
  ])("'%s' parece de miles: ejemplo fijo, sin proponer %s", (t, interpretado) => {
    const aviso = avisoMonto(t);
    expect(aviso).toBe("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar");
    if (interpretado !== "1,500.00") expect(aviso).not.toContain(interpretado);
  });

  it.each(["12.3456", "1,500.505", "0.125", "1500.505"])("'%s' no parece de miles: solo el máximo de 2 decimales", (t) => {
    expect(avisoMonto(t)).toBe("Máximo 2 decimales, por ejemplo 250.50");
  });

  // P4 (Claude Y-07): el backend rechaza más de $1,000,000,000 (MONTO_MAXIMO_CENTAVOS).
  it.each(["1000000000.01", "2000000000", "2,000,000,000", "99999999999"])("'%s' pasa del tope: lo dice y no vale", (t) => {
    expect(avisoMonto(t)).toBe("Máximo $1,000,000,000");
    expect(aCentavos(t)).toBe(0);
  });

  it("el tope exacto sí vale", () => {
    expect(aCentavos("1,000,000,000")).toBe(100_000_000_000);
    expect(avisoMonto("1000000000.00")).toBeNull();
  });

  it.each(["0", "0.00", ",50"])("'%s' pide un monto mayor que $0 o válido", (t) => {
    expect(avisoMonto(t)).toMatch(/^Escribe un monto mayor que \$0/);
  });

  it.each(["1,50,0", "1.2.3", "1e3", "abc"])("'%s' pide un monto válido", (t) => {
    expect(avisoMonto(t)).toMatch(/^Escribe un monto mayor que \$0/);
  });
});

describe("AvisoMonto", () => {
  // P4 (Claude Y-10): la región viva está siempre montada y vacía; solo cambia su texto (así se anuncia).
  it("la región viva existe siempre (vacía sin aviso) con su id; con aviso solo cambia el texto", () => {
    const { rerender } = render(<AvisoMonto id="m-aviso" texto="1.99" />);
    const vacia = screen.getByRole("status");
    expect(vacia).toHaveAttribute("id", "m-aviso");
    expect(vacia).toBeEmptyDOMElement();
    rerender(<AvisoMonto id="m-aviso" texto="1.999" />);
    const aviso = screen.getByRole("status");
    expect(aviso).toBe(vacia);
    expect(aviso).toHaveTextContent("Máximo 2 decimales. Si es una cantidad de miles, usa coma: 1,500.00. Revisa la cantidad antes de continuar");
  });
});
