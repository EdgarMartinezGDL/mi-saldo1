import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ api: vi.fn(), setSesion: vi.fn(), terminarCopia: vi.fn(), sincronizarPush: vi.fn() }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), api: m.api, setSesion: m.setSesion }));
vi.mock("@/lib/sin-conexion-sesion", () => ({ terminarCopia: m.terminarCopia }));
vi.mock("@/lib/push-perezoso", () => ({ sincronizarPush: m.sincronizarPush }));

import { ApiError } from "@/lib/api/client";
import { completarRecuperacion, eliminarCuenta, solicitarRecuperacion } from "@/lib/api/recuperacion";

beforeEach(() => vi.clearAllMocks());

describe("completarRecuperacion", () => {
  const base = { restablecido: true, sesiones_cerradas: 2, codigo_canje_actualizado: false, codigo_canje_restringido_hasta: null };
  it("con sesión autenticada la guarda y sincroniza push", async () => {
    const sesion = { estado: "autenticado", access_token: "a" };
    m.api.mockResolvedValue({ ...base, sesion });
    await completarRecuperacion({ token_recuperacion: "t", pin: "582739" });
    expect(m.api).toHaveBeenCalledWith("/api/recuperacion/completar", { method: "POST", body: { token_recuperacion: "t", pin: "582739" }, auth: false });
    expect(m.setSesion).toHaveBeenCalledWith(sesion);
    expect(m.sincronizarPush).toHaveBeenCalledOnce();
  });
  it("si falta el segundo factor (Staff) no guarda ninguna sesión", async () => {
    m.api.mockResolvedValue({ ...base, sesion: { estado: "requiere_totp", token_totp: "x", expira_en_seg: 300 } });
    const r = await completarRecuperacion({ token_recuperacion: "t", pin: "582739" });
    expect(r.sesion.estado).toBe("requiere_totp");
    expect(m.setSesion).not.toHaveBeenCalled();
    expect(m.sincronizarPush).not.toHaveBeenCalled();
  });
});

describe("eliminarCuenta", () => {
  it("al eliminarse borra la copia sin conexión del dispositivo", async () => {
    m.api.mockResolvedValue({ cuenta_eliminada: true });
    await eliminarCuenta("582739");
    expect(m.api).toHaveBeenCalledWith("/api/perfil/eliminacion", { method: "POST", body: { pin: "582739", confirmo: true } });
    expect(m.terminarCopia).toHaveBeenCalledOnce();
  });
  it("si el PIN es incorrecto no borra nada", async () => {
    m.api.mockRejectedValue(new ApiError(401, { codigo: "pin_incorrecto" }));
    await expect(eliminarCuenta("000000")).rejects.toThrow("PIN de acceso (6 dígitos) incorrecto.");
    expect(m.terminarCopia).not.toHaveBeenCalled();
  });
});

it("la recuperación se pide sin sesión (no manda token viejo)", async () => {
  m.api.mockResolvedValue({ mensaje: "ok" });
  await solicitarRecuperacion("+525512345678", "correo");
  expect(m.api).toHaveBeenCalledWith("/api/recuperacion/solicitar", expect.objectContaining({ auth: false, body: { telefono: "+525512345678", canal: "correo" } }));
});
