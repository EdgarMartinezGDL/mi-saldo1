import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/client";
import { mensajeDeError } from "@/lib/api/errors";

describe("mensajeDeError", () => {
  it("429 con Retry-After redondea hacia arriba en minutos (mínimo 1)", () => {
    expect(mensajeDeError(429, "limite", "x", 30)).toBe("Demasiados intentos. Intenta de nuevo en 1 min.");
    expect(mensajeDeError(429, undefined, undefined, 61)).toBe("Demasiados intentos. Intenta de nuevo en 2 min.");
    expect(mensajeDeError(429, undefined, undefined, 900)).toBe("Demasiados intentos. Intenta de nuevo en 15 min.");
  });
  it("429 sin Retry-After no inventa un tiempo, aunque el código tenga mensaje propio", () => {
    expect(mensajeDeError(429, "limite", "x")).toBe("Demasiados intentos. Espera un momento.");
  });
  it("el código conocido gana sobre el mensaje del backend y sobre el 401 genérico", () => {
    expect(mensajeDeError(422, "saldo_insuficiente", "Insufficient balance")).toBe("El cliente no tiene saldo suficiente.");
    expect(mensajeDeError(401, "sesion_expirada", undefined)).toBe("Tu sesión terminó. Vuelve a entrar.");
  });
  it("401 sin código conocido es credenciales incorrectas, sin repetir el mensaje del backend", () => {
    expect(mensajeDeError(401, undefined, "Unauthorized")).toBe("Teléfono o PIN de acceso (6 dígitos) incorrectos.");
    expect(mensajeDeError(401, "codigo_nuevo", "Unauthorized")).toBe("Teléfono o PIN de acceso (6 dígitos) incorrectos.");
  });
  it("400 de validación (lista de errores de class-validator) pide revisar el formulario", () => {
    expect(mensajeDeError(400, undefined, ["telefono must be a string"])).toBe("Revisa los datos del formulario");
  });
  it("código desconocido usa el mensaje del backend (ya viene en español)", () => {
    expect(mensajeDeError(410, "orden_vencida", "Esta orden ya venció: crea una nueva")).toBe("Esta orden ya venció: crea una nueva");
  });
  it("nunca muestra el código crudo ni un mensaje vacío", () => {
    expect(mensajeDeError(403, "solo_algo", "solo_algo")).toBe("Algo salió mal. Intenta de nuevo.");
    expect(mensajeDeError(500, undefined, "")).toBe("Algo salió mal. Intenta de nuevo.");
    expect(mensajeDeError(500, undefined, { error: "x" })).toBe("Algo salió mal. Intenta de nuevo.");
  });
  it("ApiError usa el mismo texto y conserva código y Retry-After", () => {
    const e = new ApiError(429, { codigo: "limite" }, 120);
    expect(e.message).toBe("Demasiados intentos. Intenta de nuevo en 2 min.");
    expect(e.codigo).toBe("limite");
    expect(e.retryAfter).toBe(120);
    expect(new ApiError(0, { codigo: "sin_conexion" }).message).toBe("No se registró: revisa tu conexión.");
  });
});
