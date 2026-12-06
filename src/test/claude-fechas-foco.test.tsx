import { cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { fechaTarjeta, vencimientoRenovado } from "@/lib/fecha-tarjeta";
import { useSoltarFocoAlDeslizar } from "@/lib/use-soltar-foco-al-deslizar";

describe("fechaTarjeta", () => {
  it("muestra la fecha de calendario tal cual, sin convertirla a la zona del dispositivo", () => {
    expect(fechaTarjeta("2026-12-31")).toBe("31/12/2026");
    expect(fechaTarjeta("2027-01-01T05:59:00Z")).toBe("01/01/2027");
  });
});

describe("vencimientoRenovado (aviso de la Caja)", () => {
  const mx = "America/Mexico_City";
  it("cuenta desde el día del negocio, no desde el UTC: a las 21:00 de México sigue siendo hoy", () => {
    // 2026-12-06T03:00Z = 5-dic, 21:00 en México.
    expect(vencimientoRenovado(30, mx, new Date("2026-12-06T03:00:00Z"))).toBe("04/01/2027");
    expect(vencimientoRenovado(30, "UTC", new Date("2026-12-06T03:00:00Z"))).toBe("05/01/2027");
  });
  it("cruza fin de mes, de año y el 29 de febrero", () => {
    expect(vencimientoRenovado(1, mx, new Date("2028-02-28T18:00:00Z"))).toBe("29/02/2028");
    expect(vencimientoRenovado(1, mx, new Date("2027-02-28T18:00:00Z"))).toBe("01/03/2027");
    expect(vencimientoRenovado(365, mx, new Date("2026-12-05T18:00:00Z"))).toBe("05/12/2027");
  });
  it("con 0 días es hoy en la zona del negocio", () => {
    expect(vencimientoRenovado(0, "America/Tijuana", new Date("2026-12-06T07:30:00Z"))).toBe("05/12/2026");
  });
});

describe("useSoltarFocoAlDeslizar", () => {
  afterEach(() => { cleanup(); document.body.innerHTML = ""; });
  function pantalla() {
    document.body.innerHTML = `<main><input id="campo" /><textarea id="nota"></textarea><p id="fuera">texto</p></main>`;
    return { campo: document.getElementById("campo") as HTMLInputElement, nota: document.getElementById("nota") as HTMLTextAreaElement, fuera: document.getElementById("fuera") as HTMLElement };
  }
  it("al deslizar fuera del campo enfocado le quita el foco", () => {
    const { campo, fuera } = pantalla(); renderHook(useSoltarFocoAlDeslizar);
    campo.focus(); expect(document.activeElement).toBe(campo);
    fireEvent.touchStart(fuera);
    expect(document.activeElement).not.toBe(campo);
  });
  it("tocar el mismo campo no le quita el foco", () => {
    const { nota } = pantalla(); renderHook(useSoltarFocoAlDeslizar);
    nota.focus(); fireEvent.touchStart(nota);
    expect(document.activeElement).toBe(nota);
  });
  it("si blur() no suelta el campo (fecha en Chrome), pasa el foco a <main> sin contorno", () => {
    const { campo, fuera } = pantalla(); renderHook(useSoltarFocoAlDeslizar);
    campo.focus(); campo.blur = () => {}; // simula el campo de fecha que no suelta el foco
    fireEvent.touchStart(fuera);
    const main = document.querySelector("main") as HTMLElement;
    expect(document.activeElement).toBe(main);
    expect(main.getAttribute("tabindex")).toBe("-1");
    expect(main.style.outline).toBe("none");
  });
  it("sin campo enfocado no mueve el foco; al desmontar deja de escuchar", () => {
    const { campo, fuera } = pantalla(); const { unmount } = renderHook(useSoltarFocoAlDeslizar);
    fireEvent.touchStart(fuera); expect(document.activeElement).toBe(document.body);
    unmount(); campo.focus(); fireEvent.touchStart(fuera);
    expect(document.activeElement).toBe(campo);
  });
});
