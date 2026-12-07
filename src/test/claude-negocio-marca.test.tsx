import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { Route as MarcaRoute } from "@/routes/negocio.marca";

// Datos y marca del dueño: logotipo solo https, tema y color de marca, Cancelar regresa el tema
// y el color que había, Restaurar colores, y qué se guarda (asistente, encabezado, configuración).
const m = vi.hoisted(() => ({
  guardar: vi.fn(), actualizar: vi.fn(), invalidar: vi.fn(), updateBusiness: vi.fn(), mostrarError: vi.fn(),
  ok: vi.fn(), error: vi.fn(), setTheme: vi.fn(), setCustomColor: vi.fn(), restaurar: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ options }) }));
vi.mock("@/components/misaldo-provider", async () => {
  const { useState: estado } = await import("react");
  return {
    useMiSaldo: () => {
      const [theme, setTheme] = estado("oscuro");
      const [customColor, setCustomColor] = estado("#123456");
      return {
        updateBusiness: m.updateBusiness, theme, customColor,
        setTheme: (t: string) => { m.setTheme(t); setTheme(t); },
        setCustomColor: (c: string) => { m.setCustomColor(c); setCustomColor(c); },
        restoreDefaultColors: () => { m.restaurar(); setTheme("oscuro"); },
      };
    },
  };
});
vi.mock("@/components/selector-fondo", () => ({ SelectorFondo: () => <p>Selector de fondo</p> }));
vi.mock("@/components/negocio/asistente", () => ({ useInvalidarAsistente: () => m.invalidar }));
vi.mock("@/components/negocio/comun", () => ({
  SeccionNegocio: ({ children }: { children: ReactNode }) => <>{children}</>,
  ConConfig: ({ children }: { children: (cfg: object) => ReactNode }) => children({ negocio: {
    nombre_comercial: "Barbería Demo", giro: "Barbería", logo_url: "https://cdn.example/logo.png", tema_id: 2,
    direccion: "Av. Juárez 10", telefono_contacto: "+523312345678", telefono_es_whatsapp: true,
  } }),
  useConfigNegocio: () => ({ actualizar: m.actualizar }), mostrarError: m.mostrarError,
}));
vi.mock("@/lib/api/dueno", () => ({ actualizarNegocio: m.guardar }));
vi.mock("sonner", () => ({ toast: { error: m.error, success: m.ok } }));

const Marca = (MarcaRoute as unknown as { options: { component: ComponentType } }).options.component;
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;
const escribir = (etiqueta: string, v: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: v } });

function abrir() {
  render(<QueryClientProvider client={new QueryClient()}><Marca /></QueryClientProvider>);
  fireEvent.click(boton("Editar"));
}
beforeEach(() => {
  vi.clearAllMocks();
  m.guardar.mockImplementation(async (b) => ({ ...b }));
});
afterEach(cleanup);

describe("Datos y marca", () => {
  it("vista de lectura: datos guardados, tema y teléfono con WhatsApp", () => {
    render(<QueryClientProvider client={new QueryClient()}><Marca /></QueryClientProvider>);
    expect(screen.getByText("Barbería Demo")).toBeInTheDocument();
    expect(screen.getByText("Oscuro")).toBeInTheDocument();
    expect(screen.getByText("+523312345678 (WhatsApp)")).toBeInTheDocument();
    expect(screen.getByAltText("Logotipo del negocio")).toHaveAttribute("src", "https://cdn.example/logo.png");
  });
  it("logotipo que no es https: no guarda", () => {
    abrir();
    escribir("Enlace del logotipo (https://)", "http://cdn.example/logo.png");
    fireEvent.click(boton("Guardar datos"));
    expect(m.error).toHaveBeenCalledWith("El logotipo debe ser un enlace que empiece con https://");
    expect(m.guardar).not.toHaveBeenCalled();
  });
  it("sin logotipo muestra 'Sin logo' y guarda null", async () => {
    abrir();
    escribir("Enlace del logotipo (https://)", "");
    expect(screen.getByText("Sin logo")).toBeInTheDocument();
    fireEvent.click(boton("Guardar datos"));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith(expect.objectContaining({ logo_url: null })));
  });
  it("nombre vacío: no deja guardar", () => {
    abrir();
    escribir("Nombre del negocio", "   ");
    expect(boton("Guardar datos")).toBeDisabled();
  });
  it("guardar: limpia espacios, avisa al asistente, al encabezado y a la configuración", async () => {
    abrir();
    escribir("Nombre del negocio", "  Barbería Centro ");
    escribir("Giro", "  ");
    fireEvent.click(boton("Claro"));
    fireEvent.click(boton("Guardar datos"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Datos del negocio guardados"));
    expect(m.guardar).toHaveBeenCalledWith(expect.objectContaining({ nombre_comercial: "Barbería Centro", giro: null, tema_id: 1 }));
    expect(m.invalidar).toHaveBeenCalled();
    expect(m.updateBusiness).toHaveBeenCalledWith({ name: "Barbería Centro", logo: "https://cdn.example/logo.png" });
    const cambio = m.actualizar.mock.calls[0]![0] as (c: { negocio: object }) => { negocio: { giro: unknown; tema_id: unknown } };
    expect(cambio({ negocio: { giro: "x", tema_id: 2 } }).negocio).toMatchObject({ giro: null, tema_id: 1 });
    expect(await screen.findByText("Claro")).toBeInTheDocument();
    expect(screen.getByText("Barbería Centro")).toBeInTheDocument();
  });
  it("error del servidor: lo muestra y se queda editando", async () => {
    m.guardar.mockRejectedValue(new ApiError(422, { codigo: "valor_invalido" }));
    abrir();
    escribir("Giro", "Peluquería");
    fireEvent.click(boton("Guardar datos"));
    await waitFor(() => expect(m.mostrarError).toHaveBeenCalled());
    expect(boton("Guardar datos")).toBeEnabled();
    expect(screen.getByLabelText("Giro")).toHaveValue("Peluquería");
  });
  it("color de marca: un hexadecimal válido cambia a tema personalizado; uno incompleto no", () => {
    abrir();
    fireEvent.click(boton("Personalizado"));
    expect(screen.getByText("Selector de fondo")).toBeInTheDocument();
    m.setTheme.mockClear();
    escribir("Color hexadecimal", "#12ab");
    expect(m.setCustomColor).toHaveBeenLastCalledWith("#12ab");
    expect(m.setTheme).not.toHaveBeenCalled();
    escribir("Color hexadecimal", "#12ab34");
    expect(m.setTheme).toHaveBeenLastCalledWith("personalizado");
    fireEvent.change(screen.getByLabelText("Elegir color principal"), { target: { value: "#ff0000" } });
    expect(m.setCustomColor).toHaveBeenLastCalledWith("#ff0000");
  });
  it("Cancelar regresa el tema guardado y el color que había", () => {
    abrir();
    fireEvent.click(boton("Personalizado"));
    escribir("Color hexadecimal", "#ff0000");
    fireEvent.click(boton("Cancelar"));
    expect(m.setTheme).toHaveBeenLastCalledWith("oscuro");
    expect(m.setCustomColor).toHaveBeenLastCalledWith("#123456");
    expect(m.guardar).not.toHaveBeenCalled();
    expect(screen.getByText("Oscuro")).toBeInTheDocument();
  });
  it("Restaurar colores: vuelve al tema oscuro y lo confirma", async () => {
    abrir();
    fireEvent.click(boton("Claro"));
    fireEvent.click(boton("Restaurar colores por defecto"));
    expect(m.restaurar).toHaveBeenCalled();
    expect(m.ok).toHaveBeenCalledWith("Colores restaurados", { description: "Volviste a la paleta azul marino y teal." });
    // El tema vuelve al guardado (oscuro): no queda nada por guardar.
    expect(boton("Guardar datos")).toBeDisabled();
  });
});
