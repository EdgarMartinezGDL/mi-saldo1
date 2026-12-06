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
    ["1.500", 150],
    [" 1,500 ", 150_000],
  ])("%j → %i centavos", (texto, centavos) => expect(aCentavos(texto)).toBe(centavos));

  it.each([[""], ["0"], ["abc"], ["1,50,0"], ["1,5000"], ["12,34,567"], [",500"], ["1,500,5"], ["1,500.5,0"], ["-5"]])("%j es inválido (0)", (texto) =>
    expect(aCentavos(texto)).toBe(0));
});
