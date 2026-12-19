import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { MisDatos, NotificacionesDispositivo, Promociones, Seguridad } from "@/components/cuenta/secciones";

// Mi cuenta: cambiar PIN de acceso, confirmar correo, verificación en dos pasos (activar,
// desactivar, códigos de respaldo), promociones y notificaciones de este dispositivo.
const m = vi.hoisted(() => ({
  navigate: vi.fn(), ok: vi.fn(), error: vi.fn(), info: vi.fn(),
  perfil: vi.fn(), cambiarPin: vi.fn(), solicitar: vi.fn(), confirmar: vi.fn(),
  estadoTotp: vi.fn(), activar: vi.fn(), confirmarTotp: vi.fn(), desactivar: vi.fn(), nuevosRespaldo: vi.fn(),
  promos: vi.fn(), guardarPromos: vi.fn(),
  estadoPush: vi.fn(), activarPush: vi.fn(), desactivarPush: vi.fn(), prefs: vi.fn(), guardarPrefs: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => m.navigate, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("sonner", () => ({ toast: { success: m.ok, error: m.error, info: m.info } }));
vi.mock("@/components/totp-provider", () => ({ useConTotp: () => (fn: () => Promise<unknown>) => fn() }));
vi.mock("@/lib/use-desplazar", () => ({ useDesplazarAlAbrir: () => ({ current: null }) }));
vi.mock("@/lib/api/recuperacion", () => ({ nuevosCodigosRespaldo: m.nuevosRespaldo }));
vi.mock("@/lib/api/push", () => ({ preferenciasPush: m.prefs, guardarPreferenciasPush: m.guardarPrefs }));
vi.mock("@/lib/push-dispositivo", () => ({ estadoPush: m.estadoPush, activarPush: m.activarPush, desactivarPush: m.desactivarPush }));
vi.mock("@/components/cuenta/cuenta-api", async (o) => ({
  ...await o<typeof import("@/components/cuenta/cuenta-api")>(),
  miPerfil: m.perfil, cambiarPin: m.cambiarPin, solicitarCorreo: m.solicitar, confirmarCorreo: m.confirmar,
  estadoTotp: m.estadoTotp, activarTotp: m.activar, confirmarActivacionTotp: m.confirmarTotp, desactivarTotp: m.desactivar,
  promociones: m.promos, guardarPromociones: m.guardarPromos,
}));

let qc: QueryClient;
const pintar = (ui: ReactNode) => render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta) as HTMLInputElement;
const escribir = (etiqueta: string, v: string) => fireEvent.change(campo(etiqueta), { target: { value: v } });
const boton = (texto: string) => screen.getByText(texto, { selector: "button" }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  m.perfil.mockResolvedValue({ nombre: "Ana", apellido_paterno: "Luna", correo: "ana@ejemplo.mx", correo_sin_confirmar: null, telefono: "+525512345678" });
  m.promos.mockResolvedValue({ acepta_promociones: false });
});
afterEach(() => { cleanup(); qc.clear(); });

describe("Mis datos: cambiar PIN de acceso", () => {
  const abrir = async () => {
    pintar(<MisDatos />);
    await screen.findByText("ana@ejemplo.mx");
    fireEvent.click(boton("Cambiar PIN de acceso (6 dígitos)"));
  };
  it("el PIN nuevo solo acepta dígitos y el botón espera los tres campos", async () => {
    await abrir();
    const guardar = boton("Guardar PIN de acceso nuevo");
    expect(guardar).toBeDisabled();
    escribir("PIN de acceso actual (6 dígitos)", "123456");
    escribir("PIN de acceso nuevo (6 dígitos)", "48a29b17");
    expect(campo("PIN de acceso nuevo (6 dígitos)").value).toBe("482917");
    expect(guardar).toBeDisabled();
    escribir("Confirma el PIN de acceso nuevo (6 dígitos)", "482917");
    expect(guardar).toBeEnabled();
  });
  it("PIN nuevos distintos: lo dice sin llamar al servidor", async () => {
    await abrir();
    escribir("PIN de acceso actual (6 dígitos)", "123456");
    escribir("PIN de acceso nuevo (6 dígitos)", "482917");
    escribir("Confirma el PIN de acceso nuevo (6 dígitos)", "482916");
    fireEvent.click(boton("Guardar PIN de acceso nuevo"));
    expect(m.error).toHaveBeenCalledWith("Los dos PIN de acceso nuevos (6 dígitos) no coinciden.");
    expect(m.cambiarPin).not.toHaveBeenCalled();
  });
  it("guarda, avisa que cerró las otras sesiones y cierra el formulario", async () => {
    m.cambiarPin.mockResolvedValue({ sesiones_cerradas: 2 });
    await abrir();
    escribir("PIN de acceso actual (6 dígitos)", "123456");
    escribir("PIN de acceso nuevo (6 dígitos)", "482917");
    escribir("Confirma el PIN de acceso nuevo (6 dígitos)", "482917");
    fireEvent.click(boton("Guardar PIN de acceso nuevo"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("PIN de acceso actualizado", { description: "Cerramos tu sesión en los otros dispositivos." }));
    expect(m.cambiarPin).toHaveBeenCalledWith("123456", "482917");
    expect(screen.queryByLabelText("PIN de acceso actual (6 dígitos)")).toBeNull();
  });
  it("PIN actual incorrecto: mensaje propio con los intentos que quedan", async () => {
    m.cambiarPin.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto", intentos_restantes: 2 }));
    await abrir();
    escribir("PIN de acceso actual (6 dígitos)", "000000");
    escribir("PIN de acceso nuevo (6 dígitos)", "482917");
    escribir("Confirma el PIN de acceso nuevo (6 dígitos)", "482917");
    fireEvent.click(boton("Guardar PIN de acceso nuevo"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("PIN de acceso (6 dígitos) incorrecto", { description: "Te quedan 2 intentos." }));
    expect(campo("PIN de acceso actual (6 dígitos)").value).toBe("000000");
  });
  it("sesión vencida (401): lleva a Entrar sin aviso de error", async () => {
    m.cambiarPin.mockRejectedValue(new ApiError(401, {}));
    await abrir();
    escribir("PIN de acceso actual (6 dígitos)", "123456");
    escribir("PIN de acceso nuevo (6 dígitos)", "482917");
    escribir("Confirma el PIN de acceso nuevo (6 dígitos)", "482917");
    fireEvent.click(boton("Guardar PIN de acceso nuevo"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/login", replace: true }));
    expect(m.error).not.toHaveBeenCalled();
  });
});

describe("Mis datos: correo", () => {
  it("correo sin confirmar: lo muestra, lo explica y lo trae escrito al confirmar", async () => {
    m.perfil.mockResolvedValue({ correo: null, correo_sin_confirmar: "ana@ejemplo.mx" });
    m.solicitar.mockResolvedValue({ correo: "ana@ejemplo.mx" });
    pintar(<MisDatos />);
    await screen.findByText(/Sin confirmar: recibe tus avisos/);
    fireEvent.click(boton("Confirmar correo"));
    expect(campo("Correo nuevo").value).toBe("ana@ejemplo.mx");
    const enviar = boton("Enviar código");
    expect(enviar).toBeDisabled();
    escribir("PIN de acceso (6 dígitos)", "123456");
    fireEvent.click(enviar);
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Te enviamos un código de 6 dígitos a tu correo nuevo."));
    expect(screen.getByText("Escribe el código que llegó a ana@ejemplo.mx.")).toBeInTheDocument();
  });
  it("sin correo: 'Agregar correo'; un correo inválido no deja enviar", async () => {
    m.perfil.mockResolvedValue({ correo: null, correo_sin_confirmar: null });
    pintar(<MisDatos />);
    await screen.findByText("Sin correo");
    fireEvent.click(boton("Agregar correo"));
    escribir("PIN de acceso (6 dígitos)", "123456");
    escribir("Correo nuevo", "ana@ejemplo");
    expect(boton("Enviar código")).toBeDisabled();
  });
  it("confirma el código y actualiza el correo en pantalla", async () => {
    m.perfil.mockResolvedValue({ correo: null, correo_sin_confirmar: null });
    m.solicitar.mockResolvedValue({ correo: "ana@ejemplo.mx" });
    m.confirmar.mockResolvedValue({ correo: "ana@ejemplo.mx" });
    pintar(<MisDatos />);
    await screen.findByText("Sin correo");
    fireEvent.click(boton("Agregar correo"));
    escribir("Correo nuevo", " ana@ejemplo.mx ");
    escribir("PIN de acceso (6 dígitos)", "123456");
    fireEvent.click(boton("Enviar código"));
    await waitFor(() => expect(m.solicitar).toHaveBeenCalledWith("123456", "ana@ejemplo.mx"));
    escribir("Código del correo", "12x3456");
    expect(campo("Código del correo").value).toBe("123456");
    fireEvent.click(screen.getAllByText("Confirmar correo", { selector: "button" }).at(-1)!);
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Correo actualizado"));
    expect(m.confirmar).toHaveBeenCalledWith("123456");
    expect(await screen.findByText("ana@ejemplo.mx")).toBeInTheDocument();
    expect(screen.queryByText("Sin correo")).toBeNull();
  });
  it("código agotado: vuelve a pedir uno nuevo", async () => {
    m.solicitar.mockResolvedValue({ correo: "ana.luna@ejemplo.mx" });
    m.confirmar.mockRejectedValue(new ApiError(422, { codigo: "codigo_agotado" }));
    pintar(<MisDatos />);
    await screen.findByText("ana@ejemplo.mx");
    fireEvent.click(boton("Cambiar correo"));
    escribir("Correo nuevo", "ana.luna@ejemplo.mx");
    escribir("PIN de acceso (6 dígitos)", "123456");
    fireEvent.click(boton("Enviar código"));
    await screen.findByLabelText("Código del correo");
    escribir("Código del correo", "123456");
    fireEvent.click(boton("Confirmar correo"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("Ese código ya no sirve. Pide uno nuevo.", { description: undefined }));
    expect(await screen.findByText("Enviar código", { selector: "button" })).toBeInTheDocument();
  });
  it("'Pedir otro código' regresa al primer paso", async () => {
    m.solicitar.mockResolvedValue({ correo: "ana.luna@ejemplo.mx" });
    pintar(<MisDatos />);
    await screen.findByText("ana@ejemplo.mx");
    fireEvent.click(boton("Cambiar correo"));
    escribir("Correo nuevo", "ana.luna@ejemplo.mx");
    escribir("PIN de acceso (6 dígitos)", "123456");
    fireEvent.click(boton("Enviar código"));
    fireEvent.click(await screen.findByText("Pedir otro código", { selector: "button" }));
    expect(boton("Enviar código")).toBeInTheDocument();
  });
});

describe("Seguridad (verificación en dos pasos)", () => {
  it("activar: PIN → QR con la clave → código → códigos de respaldo → Listo", async () => {
    m.estadoTotp.mockResolvedValue({ estado: "sin_totp" });
    m.activar.mockResolvedValue({ secreto: "JBSWY3DPEHPK3PXP", otpauth_uri: "otpauth://totp/MiSaldo:ana?secret=JBSWY3DPEHPK3PXP" });
    m.confirmarTotp.mockResolvedValue({ codigos_respaldo: ["AAAAA-11111", "BBBBB-22222"], sesiones_revocadas: 1 });
    pintar(<Seguridad />);
    await screen.findByText(/desactivada/);
    fireEvent.click(boton("Activar verificación en dos pasos"));
    const continuar = boton("Continuar");
    expect(continuar).toBeDisabled();
    escribir("PIN de acceso (6 dígitos)", "123456");
    fireEvent.click(continuar);
    expect(await screen.findByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
    expect(m.activar).toHaveBeenCalledWith("123456");
    escribir("Código de 6 dígitos de tu app", "65a4321");
    fireEvent.click(boton("Activar"));
    expect(await screen.findByText("AAAAA-11111")).toBeInTheDocument();
    expect(m.confirmarTotp).toHaveBeenCalledWith("654321");
    expect(m.info).toHaveBeenCalledWith("Cerramos tu sesión de dueño en los otros dispositivos.");
    expect(screen.getByText(/activada/)).toBeInTheDocument();
    const listo = boton("Listo");
    expect(listo).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(listo);
    expect(screen.queryByText("AAAAA-11111")).toBeNull();
    expect(boton("Desactivar verificación en dos pasos")).toBeInTheDocument();
  });
  it("PIN incorrecto al activar: se queda en el paso del PIN", async () => {
    m.estadoTotp.mockResolvedValue({ estado: "sin_totp" });
    m.activar.mockRejectedValue(new ApiError(422, { codigo: "pin_incorrecto" }));
    pintar(<Seguridad />);
    fireEvent.click(await screen.findByText("Activar verificación en dos pasos", { selector: "button" }));
    escribir("PIN de acceso (6 dígitos)", "000000");
    fireEvent.click(boton("Continuar"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("PIN de acceso (6 dígitos) incorrecto", { description: undefined }));
    expect(boton("Continuar")).toBeEnabled();
  });
  it("desactivar: pide PIN y código, avisa y vuelve a consultar el estado", async () => {
    m.estadoTotp.mockResolvedValueOnce({ estado: "activo" }).mockResolvedValue({ estado: "sin_totp" });
    m.desactivar.mockResolvedValue({});
    pintar(<Seguridad />);
    fireEvent.click(await screen.findByText("Desactivar verificación en dos pasos", { selector: "button" }));
    const desactivar = boton("Desactivar");
    escribir("PIN de acceso (6 dígitos)", "123456");
    expect(desactivar).toBeDisabled();
    escribir("Código de tu app", "654321");
    fireEvent.click(desactivar);
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Verificación en dos pasos desactivada"));
    expect(m.desactivar).toHaveBeenCalledWith("123456", "654321");
    await screen.findByText("Activar verificación en dos pasos", { selector: "button" });
  });
  it("Staff con la verificación activa no puede desactivarla", async () => {
    m.estadoTotp.mockResolvedValue({ estado: "activo" });
    pintar(<Seguridad staff />);
    await screen.findByText(/activada \(obligatoria para Staff\)/);
    expect(screen.queryByText("Desactivar verificación en dos pasos")).toBeNull();
    expect(boton("Generar códigos de respaldo nuevos")).toBeInTheDocument();
  });
  it("códigos de respaldo nuevos: confirma, pide el código de la app y los muestra", async () => {
    m.estadoTotp.mockResolvedValue({ estado: "activo" });
    m.nuevosRespaldo.mockResolvedValue({ codigos_respaldo: ["CCCCC-33333"] });
    pintar(<Seguridad />);
    fireEvent.click(await screen.findByText("Generar códigos de respaldo nuevos", { selector: "button" }));
    const dialogo = within(await screen.findByRole("alertdialog"));
    expect(dialogo.getByText("Los códigos anteriores dejarán de servir.")).toBeInTheDocument();
    fireEvent.click(dialogo.getByText("Sí, generar"));
    escribir("Código de 6 dígitos de tu app", "111222");
    fireEvent.click(boton("Generar"));
    expect(await screen.findByText("CCCCC-33333")).toBeInTheDocument();
    expect(m.nuevosRespaldo).toHaveBeenCalledWith("111222");
  });
  it("cancelar en el aviso no genera nada", async () => {
    m.estadoTotp.mockResolvedValue({ estado: "activo" });
    pintar(<Seguridad />);
    fireEvent.click(await screen.findByText("Generar códigos de respaldo nuevos", { selector: "button" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Cancelar"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.queryByLabelText("Código de 6 dígitos de tu app")).toBeNull();
  });
});

describe("Promociones del negocio", () => {
  it("activar: guarda y lo confirma", async () => {
    m.guardarPromos.mockResolvedValue({ acepta_promociones: true });
    pintar(<Promociones />);
    const sw = await screen.findByRole("switch", { name: "Recibir promociones" });
    await waitFor(() => expect(sw).toBeEnabled());
    fireEvent.click(sw);
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Recibirás promociones de este negocio"));
    expect(m.guardarPromos).toHaveBeenCalledWith(true);
    await waitFor(() => expect(sw).toBeChecked());
  });
  it("desactivar y error: el interruptor queda como estaba", async () => {
    m.promos.mockResolvedValue({ acepta_promociones: true });
    m.guardarPromos.mockRejectedValue(new Error("red"));
    pintar(<Promociones />);
    const sw = await screen.findByRole("switch", { name: "Recibir promociones" });
    await waitFor(() => expect(sw).toBeChecked());
    fireEvent.click(sw);
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("No se pudo completar.", { description: undefined }));
    expect(m.guardarPromos).toHaveBeenCalledWith(false);
    expect(sw).toBeChecked();
  });
});

describe("Notificaciones de este dispositivo", () => {
  beforeEach(() => { m.prefs.mockResolvedValue({ movimientos: true, vencimientos: false, cumpleanos: false }); });
  it("sin soporte de push no muestra la tarjeta", async () => {
    m.estadoPush.mockResolvedValue(null);
    pintar(<><NotificacionesDispositivo /><span>fin</span></>);
    await waitFor(() => expect(m.estadoPush).toHaveBeenCalled());
    expect(screen.queryByText("Notificaciones")).toBeNull();
  });
  it("iPhone sin instalar: explica cómo agregarla a inicio", async () => {
    m.estadoPush.mockResolvedValue("instalar_ios");
    pintar(<NotificacionesDispositivo />);
    expect(await screen.findByText(/primero agrega Mi Saldo Vip a tu pantalla de inicio/)).toBeInTheDocument();
  });
  it("bloqueadas: dice que se activan en los ajustes del sitio", async () => {
    m.estadoPush.mockResolvedValue("bloqueadas");
    pintar(<NotificacionesDispositivo />);
    expect(await screen.findByText(/están bloqueadas en este navegador/)).toBeInTheDocument();
  });
  it("activar: llama al dispositivo y vuelve a consultar el estado", async () => {
    m.estadoPush.mockResolvedValueOnce("desactivadas").mockResolvedValue("activadas");
    m.activarPush.mockResolvedValue(undefined);
    pintar(<NotificacionesDispositivo />);
    fireEvent.click(await screen.findByText(/Activar notificaciones/, { selector: "button" }));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Notificaciones activadas"));
    expect(await screen.findByText("Activadas en este dispositivo")).toBeInTheDocument();
  });
  it("activadas sin promociones del negocio: lo recuerda; desactivar", async () => {
    m.estadoPush.mockResolvedValueOnce("activadas").mockResolvedValue("desactivadas");
    m.desactivarPush.mockResolvedValue(undefined);
    pintar(<NotificacionesDispositivo />);
    expect(await screen.findByText(/Para recibir las de este negocio, activa también/)).toBeInTheDocument();
    fireEvent.click(boton("Desactivar"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Notificaciones desactivadas"));
  });
  it("error al activar: aviso y el botón vuelve a estar disponible", async () => {
    m.estadoPush.mockResolvedValue("desactivadas");
    m.activarPush.mockRejectedValue(new Error("permiso"));
    pintar(<NotificacionesDispositivo />);
    fireEvent.click(await screen.findByText(/Activar notificaciones/, { selector: "button" }));
    await waitFor(() => expect(m.error).toHaveBeenCalled());
    expect(screen.getByText(/Activar notificaciones/, { selector: "button" })).toBeEnabled();
  });
  it("preferencias: se ven aunque estén apagadas aquí y guardan solo el campo cambiado", async () => {
    m.estadoPush.mockResolvedValue("desactivadas");
    m.guardarPrefs.mockResolvedValue({ movimientos: true, vencimientos: true, cumpleanos: false });
    pintar(<NotificacionesDispositivo />);
    const venc = await screen.findByRole("switch", { name: "Vencimientos" });
    expect(screen.getByText(/aquí solo eliges qué te avisamos/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Compras y canjes" })).toBeChecked();
    expect(venc).not.toBeChecked();
    fireEvent.click(venc);
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("Listo, guardamos tu preferencia"));
    expect(m.guardarPrefs).toHaveBeenCalledWith({ vencimientos: true });
    await waitFor(() => expect(venc).toBeChecked());
  });
  it("mientras guarda una preferencia, no deja cambiar otra", async () => {
    m.estadoPush.mockResolvedValue("activadas");
    let soltar: (v: unknown) => void = () => {};
    m.guardarPrefs.mockReturnValue(new Promise((r) => { soltar = r; }));
    pintar(<NotificacionesDispositivo />);
    const cumple = await screen.findByRole("switch", { name: "Beneficio de cumpleaños" });
    fireEvent.click(cumple);
    expect(cumple).toBeChecked();
    expect(screen.getByRole("switch", { name: "Compras y canjes" })).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: "Compras y canjes" }));
    expect(m.guardarPrefs).toHaveBeenCalledTimes(1);
    soltar({ movimientos: true, vencimientos: false, cumpleanos: true });
    await waitFor(() => expect(screen.getByRole("switch", { name: "Compras y canjes" })).toBeEnabled());
  });
});

// O-3 (2026-12-18): el <dd> del correo estaba en un flex sin min-w-0: "truncate" nunca recortaba y un
// correo de ~26+ caracteres sacaba la pantalla Cuenta de 360 px (scroll horizontal). Ahora se parte.
describe("Mis datos: correo largo (O-3)", () => {
  it("el correo puede encogerse y partirse en lugar de salirse de la pantalla", async () => {
    m.perfil.mockResolvedValue({ nombre: "Ana", correo: "nombre.apellido1985@hotmail.com", correo_sin_confirmar: null, telefono: "+525512345678" });
    pintar(<MisDatos />);
    const correo = await screen.findByText("nombre.apellido1985@hotmail.com");
    expect(correo.tagName).toBe("DD");
    expect(correo.className).toContain("min-w-0");
    expect(correo.className).toContain("break-all");
    expect(correo.className).not.toContain("truncate");
  });
});
