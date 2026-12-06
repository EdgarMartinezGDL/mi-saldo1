import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, apiArchivo, ApiError, refrescar, setSesion, type Sesion } from "@/lib/api/client";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
const fetchMock = vi.fn<typeof fetch>();
const sesion = (token: string) => ({ access_token: token }) as unknown as Sesion;
const cabecera = (i: number, nombre: string) => new Headers(fetchMock.mock.calls[i]?.[1]?.headers).get(nombre);

beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); setSesion(sesion("t1")); });
afterEach(() => { vi.unstubAllGlobals(); setSesion(null); });

describe("api()", () => {
  it("rechaza rutas fuera de /api/ sin hacer la petición", async () => {
    await expect(api("https://otro.com/api/x")).rejects.toThrow("Las rutas deben empezar con /api/");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("manda el token y JSON solo cuando hay cuerpo; sin auth no manda token", async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: 1 })); // un Response solo se lee una vez
    await api("/api/a", { method: "POST", body: { x: 1 } });
    await api("/api/b", { auth: false });
    expect(cabecera(0, "Authorization")).toBe("Bearer t1");
    expect(cabecera(0, "Content-Type")).toBe("application/json");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST", body: '{"x":1}', credentials: "include" });
    expect(cabecera(1, "Authorization")).toBeNull();
    expect(cabecera(1, "Content-Type")).toBeNull();
  });
  it("204 devuelve undefined", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api("/api/x", { method: "DELETE" })).resolves.toBeUndefined();
  });
  it("una página HTML (proxy, portal cautivo) es respuesta_invalida, no se interpreta", async () => {
    fetchMock.mockResolvedValue(new Response("<html>login</html>", { status: 200, headers: { "Content-Type": "text/html" } }));
    await expect(api("/api/x")).rejects.toMatchObject({ status: 502, codigo: "respuesta_invalida" });
    fetchMock.mockResolvedValue(new Response("{roto", { status: 200, headers: { "Content-Type": "application/json" } }));
    await expect(api("/api/x")).rejects.toMatchObject({ status: 502, codigo: "respuesta_invalida" });
  });
  it("429 conserva Retry-After para el mensaje", async () => {
    fetchMock.mockResolvedValue(json(429, { codigo: "limite" }, { "Retry-After": "90" }));
    const e = await api("/api/x").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 429, retryAfter: 90, message: "Demasiados intentos. Intenta de nuevo en 2 min." });
  });
  it("401 con auth: false (login) no intenta refrescar", async () => {
    fetchMock.mockResolvedValue(json(401, { codigo: "credenciales" }));
    await expect(api("/api/auth/login", { method: "POST", body: {}, auth: false })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it("tras refrescar reintenta con el token nuevo", async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(200, sesion("t2"))).mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(api("/api/x")).resolves.toEqual({ ok: 1 });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["/api/x", "/api/auth/refrescar", "/api/x"]);
    expect(cabecera(2, "Authorization")).toBe("Bearer t2");
    expect(cabecera(1, "Authorization")).toBeNull();
  });
});

describe("refrescar()", () => {
  it("varias llamadas a la vez comparten un solo refresco", async () => {
    let soltar: ((r: Response) => void) | undefined;
    fetchMock.mockImplementation(() => new Promise((r) => { soltar = r; }));
    const a = refrescar(); const b = refrescar();
    expect(a).toBe(b);
    soltar?.(json(200, sesion("t3")));
    await expect(Promise.all([a, b])).resolves.toEqual([sesion("t3"), sesion("t3")]);
    expect(fetchMock).toHaveBeenCalledOnce();
    // Terminado, el siguiente refresco es una petición nueva.
    fetchMock.mockResolvedValue(json(200, sesion("t4")));
    await refrescar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("un error del servidor (500) no cierra la sesión: devuelve null sin borrar nada", async () => {
    fetchMock.mockResolvedValue(json(500, {}));
    await expect(refrescar()).resolves.toBeNull();
  });
});

describe("apiArchivo()", () => {
  const archivo = (cd: string | null) => new Response("x", { status: 200, headers: cd ? { "Content-Disposition": cd } : {} });
  it("toma el nombre de Content-Disposition (UTF-8 o entre comillas) y si no hay, historial.xlsx", async () => {
    fetchMock.mockResolvedValueOnce(archivo("attachment; filename*=UTF-8''cumplea%C3%B1eros%20dic.xlsx"));
    expect((await apiArchivo("/api/x", {})).nombre).toBe("cumpleañeros dic.xlsx");
    fetchMock.mockResolvedValueOnce(archivo('attachment; filename="movimientos.xlsx"'));
    expect((await apiArchivo("/api/x", {})).nombre).toBe("movimientos.xlsx");
    fetchMock.mockResolvedValueOnce(archivo(null));
    expect((await apiArchivo("/api/x", {})).nombre).toBe("historial.xlsx");
  });
  it("un error con JSON se convierte en ApiError con su mensaje", async () => {
    fetchMock.mockResolvedValueOnce(json(422, { codigo: "rango_excedido" }));
    await expect(apiArchivo("/api/x", {})).rejects.toThrow("El periodo no puede pasar de 92 días.");
  });
  it("rechaza rutas fuera de /api/", async () => {
    await expect(apiArchivo("/otra", {})).rejects.toThrow("Las rutas deben empezar con /api/");
  });
});
