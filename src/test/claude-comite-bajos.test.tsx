// Claude (2026-11-28): hallazgos bajos del comité en el frontend (C-15, C-17).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pedirAbrirEnCaja, tomarAbrirEnCaja, VIGENCIA_ABRIR_EN_CAJA_MS } from "@/lib/caja-abrir";

describe("C-15: Abrir en la Caja vence", () => {
  beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-28T12:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });

  it("dentro de los 5 minutos la Caja lo toma una sola vez", () => {
    pedirAbrirEnCaja("+52 55 1234 5678");
    vi.advanceTimersByTime(VIGENCIA_ABRIR_EN_CAJA_MS - 1000);
    expect(tomarAbrirEnCaja()).toBe("5512345678");
    expect(tomarAbrirEnCaja()).toBeNull();
  });

  it("si la caja no se abrió a tiempo, quien la abra después no recibe ese teléfono", () => {
    pedirAbrirEnCaja("5512345678");
    vi.advanceTimersByTime(VIGENCIA_ABRIR_EN_CAJA_MS + 1000);
    expect(tomarAbrirEnCaja()).toBeNull();
    expect(sessionStorage.getItem("misaldo-caja-abrir")).toBeNull();
  });

  it("un valor viejo o dañado (formato anterior) se descarta", () => {
    sessionStorage.setItem("misaldo-caja-abrir", "5512345678");
    expect(tomarAbrirEnCaja()).toBeNull();
    sessionStorage.setItem("misaldo-caja-abrir", "{roto");
    expect(tomarAbrirEnCaja()).toBeNull();
  });
});
