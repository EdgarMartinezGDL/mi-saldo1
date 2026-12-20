import { describe, expect, it } from "vitest";
import { celularTecleado } from "@/lib/telefono-pegado";

// O-7 (2026-12-19): WhatsApp y el autocompletado traen el celular con lada de país. Antes, login,
// registro y activar decían "Escribe los 10 dígitos" y recuperar, empleados, movimientos y Staff
// lo cortaban a los primeros 10 ("5233123456", que el backend rechaza).
describe("celularTecleado (O-7)", () => {
  it.each([
    ["+52 33 1234 5678", "3312345678"],
    ["+52 1 33 1234 5678", "3312345678"],
    ["+525512345678", "5512345678"],
    ["52 55 1234 5678", "5512345678"],
    ["(+52) 81-1234-5678", "8112345678"],
  ])("quita la lada de %s", (pegado, nacional) => {
    expect(celularTecleado(pegado)).toBe(nacional);
    expect(celularTecleado(pegado, { espacios: true })).toBe(nacional);
  });

  it("lo tecleado no cambia: sin espacios se queda en 10 dígitos; con espacios los conserva", () => {
    expect(celularTecleado("33a12")).toBe("3312");
    expect(celularTecleado("33123456789")).toBe("3312345678");
    expect(celularTecleado("33 1234 5678", { espacios: true })).toBe("33 1234 5678");
    expect(celularTecleado("33 12-34", { espacios: true })).toBe("33 1234");
  });

  it("con otra lada (Staff) quita esa y no la de México", () => {
    expect(celularTecleado("+1 415 555 0123", { lada: "+1" })).toBe("4155550123");
    expect(celularTecleado("+52 1 33 1234 5678", { lada: "+1" })).toBe("5213312345");
  });
});
