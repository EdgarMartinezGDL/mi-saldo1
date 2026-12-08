import { describe, expect, it } from "vitest";
import { aCentavos } from "@/lib/api/formato";

// Claude (2026-12-06, propuesta C aprobada): la coma separa miles; con 1–2 dígitos después es el punto decimal.
// Antes "1,500" se leía como $1.50 (ajustes, pago de membresía, reclamaciones y límites de ajustes).
describe("aCentavos: montos escritos a mano", () => {
  it.each([
    ["250.50", 25_050],
    ["250", 25_000],
    ["0.5", 50],
    ["1,500", 150_000],
    ["1,500.50", 150_050],
    ["12,345,678", 1_234_567_800],
    ["1,500.", 150_000],
    ["250,5", 25_050],
    ["250,50", 25_050],
    [" 1,500 ", 150_000],
  ])("%j → %i centavos", (texto, centavos) => expect(aCentavos(texto)).toBe(centavos));

  it.each([[""], ["0"], ["abc"], ["1,50,0"], ["1,5000"], ["12,34,567"], [",500"], ["1,500,5"], ["1,500.5,0"], ["-5"]])("%j es inválido (0)", (texto) =>
    expect(aCentavos(texto)).toBe(0));

  // Careo del comité (2026-12-07, aprobado): "1.999" se redondeaba a $2.00 sin avisar; más de 2 decimales es inválido.
  it.each([["1.999"], ["1.500"], ["0.001"], ["250.505"], ["1,500.505"]])("%j tiene más de 2 decimales: inválido (0)", (texto) =>
    expect(aCentavos(texto)).toBe(0));

  it.each([
    ["1.99", 199],
    ["1.9", 190],
    ["1,500.99", 150_099],
    ["0.01", 1],
  ])("%j con hasta 2 decimales → %i centavos", (texto, centavos) => expect(aCentavos(texto)).toBe(centavos));
});
