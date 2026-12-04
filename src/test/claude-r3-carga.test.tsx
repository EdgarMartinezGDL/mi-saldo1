// Claude: R-3 (aprobado por el propietario el 2026-12-03, docs/informes/rendimiento-carga-2026-12-03.md).
// La raíz y la definición de las rutas se cargan en cada visita; aquí se fija que ya no
// arrastran el menú (app-shell), el selector de negocios, los diálogos de Radix, el
// asistente, el enrolamiento de TOTP ni push, y que los módulos ligeros siguen igual.
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ api: vi.fn(), sincronizar: vi.fn(), desactivar: vi.fn() }));
vi.mock("@/lib/api/client", async (original) => ({ ...await original<typeof import("@/lib/api/client")>(), api: m.api }));
vi.mock("@/lib/push-dispositivo", () => ({ sincronizarPush: m.sincronizar, desactivarPush: m.desactivar }));

import { ApiError } from "@/lib/api/client";
import { roleHome } from "@/lib/rol-inicio";
import { roleHome as roleHomeShell } from "@/components/app-shell";
import { validarBusquedaAsistente } from "@/lib/busqueda-asistente";
import { validarBusquedaAsistente as validarDesdeAsistente } from "@/components/negocio/asistente";
import { etiquetaContexto, ROL_TEXTO } from "@/lib/etiqueta-contexto";
import { etiquetaContexto as etiquetaMisNegocios, ROL_TEXTO as rolTextoMisNegocios } from "@/components/mis-negocios";
import { desactivarPush, sincronizarPush } from "@/lib/push-perezoso";
import { TotpProvider, useConTotp } from "@/components/totp-provider";

import raiz from "@/routes/__root.tsx?raw";
import cambioPorAviso from "@/components/cambio-por-aviso.tsx?raw";
import totpProvider from "@/components/totp-provider.tsx?raw";
import continuarSesion from "@/components/continuar-sesion.tsx?raw";
import paginaNoEncontrada from "@/components/pagina-no-encontrada.tsx?raw";
import apiAuth from "@/lib/api/auth.ts?raw";
import apiEnlaces from "@/lib/api/enlaces.ts?raw";
import apiRecuperacion from "@/lib/api/recuperacion.ts?raw";

const rutas = import.meta.glob("@/routes/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const importa = (src: string, modulo: string) => new RegExp(`from "${modulo.replace(/[/.]/g, "\\$&")}"`).test(src);

describe("R-3: lo que se carga en cada visita", () => {
  it.each([
    ["__root.tsx", raiz],
    ["cambio-por-aviso.tsx", cambioPorAviso],
    ["totp-provider.tsx", totpProvider],
    ["continuar-sesion.tsx", continuarSesion],
    ["pagina-no-encontrada.tsx", paginaNoEncontrada],
  ])("%s no importa módulos pesados de forma estática", (_n, src) => {
    for (const pesado of ["@/components/app-shell", "@/components/mis-negocios", "@/components/ui/dialog", "@/components/ui/alert-dialog", "@/components/enrolamiento-totp", "@/components/negocio/asistente", "@/lib/push-dispositivo"]) {
      expect(importa(src, pesado), pesado).toBe(false);
    }
  });

  it.each([["auth.ts", apiAuth], ["enlaces.ts", apiEnlaces], ["recuperacion.ts", apiRecuperacion]])("lib/api/%s usa push bajo demanda", (_n, src) => {
    expect(importa(src, "@/lib/push-dispositivo")).toBe(false);
    expect(importa(src, "@/lib/push-perezoso")).toBe(true);
  });

  it("las rutas con validateSearch del asistente lo toman del módulo ligero", () => {
    const conAsistente = Object.entries(rutas).filter(([, src]) => src.includes("validateSearch: validarBusquedaAsistente"));
    expect(conAsistente.length).toBeGreaterThanOrEqual(6);
    for (const [ruta, src] of conAsistente) {
      expect(src, ruta).toMatch(/import \{ validarBusquedaAsistente \} from "@\/lib\/busqueda-asistente";/);
      expect(src, ruta).not.toMatch(/validarBusquedaAsistente[^;]*from "@\/components\/negocio\/asistente"/);
    }
  });
});

describe("R-3: los módulos ligeros se comportan igual", () => {
  it("roleHome: mismo mapa y misma función desde app-shell", () => {
    expect([roleHome("cliente"), roleHome("empleado"), roleHome("dueno"), roleHome("staff")]).toEqual(["/", "/caja", "/panel", "/staff"]);
    expect(roleHomeShell).toBe(roleHome);
  });

  it("validarBusquedaAsistente: acepta 1 o \"1\" y nada más", () => {
    expect(validarBusquedaAsistente({ asistente: "1" })).toEqual({ asistente: 1 });
    expect(validarBusquedaAsistente({ asistente: 1 })).toEqual({ asistente: 1 });
    expect(validarBusquedaAsistente({ asistente: "2" })).toEqual({});
    expect(validarBusquedaAsistente({})).toEqual({});
    expect(validarDesdeAsistente).toBe(validarBusquedaAsistente);
  });

  it("etiquetaContexto: igual que en Mis negocios", () => {
    expect(etiquetaContexto({ rol: "dueno", nombre_comercial: "Café & Pan" })).toBe("Café & Pan · Dueño");
    expect(etiquetaContexto({ rol: "staff", nombre_comercial: "X" })).toBe("Staff Mi Saldo Vip");
    expect(etiquetaContexto({ rol: "cliente", nombre_comercial: null })).toBe("Cliente");
    expect(etiquetaMisNegocios).toBe(etiquetaContexto);
    expect(rolTextoMisNegocios).toBe(ROL_TEXTO);
  });

  it("push bajo demanda: llama a las mismas funciones y propaga el resultado", async () => {
    m.sincronizar.mockResolvedValue(undefined);
    m.desactivar.mockRejectedValue(new Error("sin red"));
    await sincronizarPush();
    expect(m.sincronizar).toHaveBeenCalledTimes(1);
    await expect(desactivarPush()).rejects.toThrow("sin red");
  });
});

describe("R-3: el diálogo de TOTP se carga al necesitarse", () => {
  beforeEach(() => m.api.mockReset());

  function Accion({ fn }: { fn: () => Promise<string> }) {
    const conTotp = useConTotp();
    return <button onClick={() => void conTotp(fn).then((r) => document.body.setAttribute("data-r", r), () => document.body.setAttribute("data-r", "cancelado"))}>Hacer</button>;
  }

  it("no monta el diálogo hasta que el backend pide el código; luego confirma y reintenta", async () => {
    let intentos = 0;
    const fn = vi.fn(async () => {
      if (intentos++ === 0) throw new ApiError(403, { codigo: "requiere_totp_reciente" });
      return "hecho";
    });
    m.api.mockResolvedValue({});
    render(<TotpProvider><Accion fn={fn} /></TotpProvider>);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => screen.getByRole("button", { name: "Hacer" }).click());
    const campo = await screen.findByPlaceholderText("000000");
    expect(await screen.findByText("Confirma con tu app autenticadora")).toBeInTheDocument();
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(campo, "123456");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => screen.getByRole("button", { name: "Confirmar y continuar" }).click());
    await waitFor(() => expect(document.body.getAttribute("data-r")).toBe("hecho"));
    expect(m.api).toHaveBeenCalledWith("/api/auth/totp/confirmacion", { method: "POST", body: { codigo: "123456" } });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
