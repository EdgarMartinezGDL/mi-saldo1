import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/auth-provider";
import { setSesion, type Sesion } from "@/lib/api/client";

vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), refrescar: vi.fn(async () => null) }));
const fijas = vi.hoisted(() => ({ setRole: () => {}, updateBusiness: () => {} }));
vi.mock("@/components/misaldo-provider", () => ({ useMiSaldo: () => fijas }));
vi.mock("@/lib/sin-conexion-sesion", () => ({ prepararCopia: vi.fn() }));

const sesion = (token: string, rol: Sesion["contexto"]["rol"] = "empleado") =>
  ({ access_token: token, token_type: "Bearer", expires_in: 900, sesion_expira_en: "", contexto: { rol, negocio_id: "n1", nombre_comercial: "Tortas Leah" } }) as Sesion;

let qc: QueryClient;
beforeEach(() => {
  qc = new QueryClient();
  render(<QueryClientProvider client={qc}><AuthProvider><p>app</p></AuthProvider></QueryClientProvider>);
});
afterEach(() => { cleanup(); qc.clear(); });

describe("caché de consultas y fin de sesión (dispositivo compartido de Caja)", () => {
  it("cuando la sesión termina (401 del servidor, baja) se borran los datos del usuario anterior", () => {
    act(() => setSesion(sesion("a")));
    qc.setQueryData(["mi-jornada"], { movimientos: [{ cliente: "Juan" }] });
    qc.setQueryData(["caja-atendidos", "empleado"], [{ nombre: "Juan", telefono: "5500000003" }]);
    act(() => setSesion(null));
    expect(qc.getQueryData(["mi-jornada"])).toBeUndefined();
    expect(qc.getQueryData(["caja-atendidos", "empleado"])).toBeUndefined();
  });
  it("refrescar el token de la misma sesión no borra nada", () => {
    act(() => setSesion(sesion("a")));
    qc.setQueryData(["mi-jornada"], { movimientos: [] });
    act(() => setSesion(sesion("b")));
    expect(qc.getQueryData(["mi-jornada"])).toEqual({ movimientos: [] });
  });
});
