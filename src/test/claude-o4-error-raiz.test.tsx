import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/__root";

// O-4 (2026-12-18): la pantalla "Esta página no cargó" se pinta EN LUGAR del componente
// raíz, o sea fuera de AuthProvider. "Ir al inicio" dependía de useAuth() y se quedaba
// en "Cargando…" (deshabilitado) para siempre, y "Intentar de nuevo" no recuperaba un
// fragmento que faltó tras publicar una versión nueva. Las dos salidas deben funcionar
// sin sesión ni proveedores: enlace normal a / y recarga completa.
type Props = { error: Error; reset: () => void };
const Pantalla = Route.options.errorComponent as ComponentType<Props>;
const error = new TypeError("Failed to fetch dynamically imported module: /assets/historial-viejo.js");

describe("pantalla de error de la raíz (O-4)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("'Ir al inicio' es un enlace activo a / aunque no haya proveedores de sesión", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<Pantalla error={error} reset={() => undefined} />);
    expect(screen.getByText("Esta página no cargó")).toBeTruthy();
    const ir = screen.getByRole("link", { name: "Ir al inicio" });
    expect(ir.getAttribute("href")).toBe("/");
    expect(screen.queryByText("Cargando…")).toBeNull();
  });

  it("'Intentar de nuevo' recarga la página completa", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<Pantalla error={error} reset={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
