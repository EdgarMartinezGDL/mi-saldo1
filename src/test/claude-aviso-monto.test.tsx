import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AvisoMonto } from "@/components/aviso-monto";
import { avisoMonto } from "@/lib/api/formato";

// B-18, careo del comité (2026-12-09, 3/3): un monto inválido ya no deja el botón apagado sin explicación.
afterEach(cleanup);

describe("avisoMonto: por qué no sirve el monto escrito", () => {
  it.each(["", "  ", "1.99", "1.9", "0.01", "1,500", "1,500.50", "250,5", ".5", "12345"])("'%s' no avisa (vacío o válido)", (t) => {
    expect(avisoMonto(t)).toBeNull();
  });

  it.each(["1.999", "1.500", "250.505", "1,500.505"])("'%s' avisa del máximo de 2 decimales y de la coma para miles", (t) => {
    expect(avisoMonto(t)).toBe("Máximo 2 decimales. Para miles usa coma: 1,500");
  });

  it.each(["0", "0.00", ",50"])("'%s' pide un monto mayor que $0 o válido", (t) => {
    expect(avisoMonto(t)).toMatch(/^Escribe un monto mayor que \$0/);
  });

  it.each(["1,50,0", "1.2.3", "1e3", "abc"])("'%s' pide un monto válido", (t) => {
    expect(avisoMonto(t)).toMatch(/^Escribe un monto mayor que \$0/);
  });
});

describe("AvisoMonto", () => {
  it("sin aviso no pinta nada; con aviso lo anuncia con su id (para aria-describedby)", () => {
    const { rerender } = render(<AvisoMonto id="m-aviso" texto="1.99" />);
    expect(screen.queryByRole("status")).toBeNull();
    rerender(<AvisoMonto id="m-aviso" texto="1.999" />);
    const aviso = screen.getByRole("status");
    expect(aviso).toHaveAttribute("id", "m-aviso");
    expect(aviso).toHaveTextContent("Máximo 2 decimales. Para miles usa coma: 1,500");
  });
});
