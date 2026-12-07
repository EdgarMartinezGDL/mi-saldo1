import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Membresia } from "@/lib/api/dueno";
import type { DatosPago } from "@/lib/api/operacion";
import type { MetodosMembresia } from "@/lib/api/pagos";
import { SeccionMembresia } from "@/components/membresia";

// Membresía en Ajustes del dueño: estado y fechas, historial, transferencia y OXXO
// (datos que se copian, botón de comprobante) y que nadie más vea los datos bancarios.
const m = vi.hoisted(() => ({ membresia: vi.fn(), pago: vi.fn(), metodos: vi.fn(), ok: vi.fn(), error: vi.fn(), rol: "dueno" as string }));
vi.mock("@/lib/api/dueno", () => ({ membresia: m.membresia }));
vi.mock("@/lib/api/operacion", () => ({ datosPago: m.pago }));
vi.mock("@/lib/api/pagos", () => ({ metodosMembresia: m.metodos }));
vi.mock("sonner", () => ({ toast: { success: m.ok, error: m.error } }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ sesion: { contexto: { rol: m.rol } } }) }));
vi.mock("@/components/pago-en-linea", () => ({
  PagoEnLinea: ({ proveedor, precioMensualCentavos }: { proveedor: string; precioMensualCentavos: number }) => <p>Pago en línea {proveedor} {precioMensualCentavos}</p>,
  HistorialPagosEnLinea: () => null,
}));
vi.mock("@/components/domiciliado", () => ({ Domiciliado: () => <p>Formulario de domiciliado</p> }));

const base: Membresia = {
  estado: "activa", fecha_vencimiento: "2027-01-15", bloqueo_desde: "2027-01-22", dias_para_vencer: 39,
  aviso_pago_pendiente: false, fecha_inicio: "2026-11-15", movimientos: [],
};
const metodo = (clave: MetodosMembresia["metodos"][number]["clave"], nombre: string, extra: Partial<MetodosMembresia["metodos"][number]> = {}) =>
  ({ clave, nombre, proveedor: "manual" as const, modalidad: "unico" as const, estado: "activo" as const, disponible: true, ...extra });
const metodos: MetodosMembresia = {
  metodos: [metodo("stripe_tarjeta", "Tarjeta (pago único)"), metodo("transferencia", "Transferencia"), metodo("oxxo_deposito", "Depósito en OXXO"),
    metodo("mercadopago", "Mercado Pago", { estado: "apagado" }), metodo("stripe_domiciliado", "Tarjeta domiciliada", { estado: "proximamente", disponible: false })],
  precio_mensual_centavos: 29900, moneda: "MXN", stripe_prueba: false, mercadopago_simulado: false,
};
const pago: DatosPago = {
  pasarela: { disponible: true, simulado: false, metodos: ["tarjeta"], precio_mensual_centavos: 29900, moneda: "MXN", meses_maximos: 12 },
  transferencia: { banco: "Banco Ejemplo", clabe: "012345678901234567", beneficiario: "MicroFix Cloud" },
  oxxo: { tarjeta: "4217470000000000", titular: "MicroFix Cloud" },
  whatsapp: { numero: "5215500000000", enlace: "https://wa.me/5215500000000?text=Pago" },
};

let qc: QueryClient;
const montar = () => render(<QueryClientProvider client={qc}><SeccionMembresia /></QueryClientProvider>);
const opcion = (nombre: string) => screen.getByText(nombre).closest("button") as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  m.rol = "dueno";
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  m.membresia.mockResolvedValue(base);
  m.pago.mockResolvedValue(pago);
  m.metodos.mockResolvedValue(metodos);
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});
afterEach(() => { cleanup(); qc.clear(); });

describe("Estado de la membresía", () => {
  it.each([
    ["prueba", "Prueba gratis", "Tu prueba termina el 15 de enero de 2027."],
    ["activa", "Vigente", "Vence el 15 de enero de 2027."],
    ["gracia", "Pago pendiente", "Venció el 15 de enero de 2027. La caja se bloqueará el 22 de enero de 2027 si no registramos tu pago."],
    ["vencida", "Bloqueada", "Venció el 15 de enero de 2027. Caja bloqueada desde el 22 de enero de 2027. Se desbloquea en cuanto registremos tu pago."],
    ["suspendida", "Suspendida", "Mi Saldo Vip suspendió tu cuenta. Escríbenos por WhatsApp para resolverlo."],
  ] as const)("%s: etiqueta y texto con fechas en español", async (estado, etiqueta, texto) => {
    m.membresia.mockResolvedValue({ ...base, estado });
    montar();
    expect(await screen.findByText(texto)).toBeInTheDocument();
    expect(screen.getByText(etiqueta)).toBeInTheDocument();
  });
  it("la fecha no se corre un día en la zona de México", async () => {
    vi.stubEnv("TZ", "America/Mexico_City");
    try {
      m.membresia.mockResolvedValue({ ...base, fecha_vencimiento: "2027-01-01" });
      montar();
      expect(await screen.findByText("Vence el 1 de enero de 2027.")).toBeInTheDocument();
    } finally { vi.unstubAllEnvs(); }
  });
  it("historial: pago manual, días de prueba y pago con tarjeta; máximo 5", async () => {
    const mov = (tipo: Membresia["movimientos"][number]["tipo"], extra: Partial<Membresia["movimientos"][number]>) =>
      ({ tipo, meses_agregados: null, dias_agregados: null, monto_centavos: null, fecha_vencimiento_anterior: null, fecha_vencimiento_nueva: "2027-01-15", creado_en: "2026-12-07T18:00:00Z", ...extra });
    m.membresia.mockResolvedValue({ ...base, movimientos: [
      mov("extension_manual", { meses_agregados: 1, monto_centavos: 29900, fecha_vencimiento_anterior: "2026-12-15" }),
      mov("extension_manual", { meses_agregados: 3, monto_centavos: 89700 }),
      mov("prueba_gratuita", { dias_agregados: 30 }),
      mov("pago_automatico", { monto_centavos: 29900 }),
      mov("pago_automatico", { monto_centavos: 1 }),
      mov("pago_automatico", { monto_centavos: 2 }),
    ] });
    montar();
    expect(await screen.findByText("Pago · 1 mes · $299.00")).toBeInTheDocument();
    expect(screen.getByText("Pago · 3 meses · $897.00")).toBeInTheDocument();
    expect(screen.getByText("Días de prueba · 30 días")).toBeInTheDocument();
    expect(screen.getByText("Pago con tarjeta · $299.00")).toBeInTheDocument();
    expect(screen.getByText("Pago con tarjeta · $0.01")).toBeInTheDocument();
    expect(screen.queryByText("Pago con tarjeta · $0.02")).toBeNull();
    expect(screen.getByText(/15 de diciembre de 2026 → 15 de enero de 2027/)).toBeInTheDocument();
  });
  it("sin movimientos lo dice", async () => {
    montar();
    expect(await screen.findByText("Aún no hay pagos registrados.")).toBeInTheDocument();
  });
  it("si no se pudo consultar, ofrece intentar de nuevo", async () => {
    m.membresia.mockRejectedValueOnce(new Error("red")).mockResolvedValue(base);
    montar();
    fireEvent.click(await screen.findByText("Intentar de nuevo", { selector: "button" }));
    expect(await screen.findByText("Vence el 15 de enero de 2027.")).toBeInTheDocument();
  });
});

describe("Métodos de pago", () => {
  it("solo el dueño ve la sección (y no se piden los datos bancarios)", async () => {
    m.rol = "empleado";
    const { container } = montar();
    expect(container).toBeEmptyDOMElement();
    await new Promise((r) => setTimeout(r, 50));
    expect(m.pago).not.toHaveBeenCalled();
    expect(m.metodos).not.toHaveBeenCalled();
  });
  it("oculta los apagados y marca los próximos como no disponibles", async () => {
    montar();
    await screen.findByText("Transferencia");
    expect(screen.queryByText("Mercado Pago")).toBeNull();
    expect(opcion("Tarjeta domiciliada")).toBeDisabled();
    expect(screen.getByText("Próximamente")).toBeInTheDocument();
  });
  it("transferencia: muestra banco, CLABE y beneficiario; copia y manda comprobante por WhatsApp", async () => {
    montar();
    await waitFor(() => expect(opcion("Transferencia")).toBeEnabled());
    fireEvent.click(opcion("Transferencia"));
    expect(opcion("Transferencia")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Banco Ejemplo")).toBeInTheDocument();
    expect(screen.getByText("012345678901234567")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Copiar clabe"));
    await waitFor(() => expect(m.ok).toHaveBeenCalledWith("CLABE copiado"));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("012345678901234567");
    const wa = screen.getByText("Ya pagué, enviar comprobante").closest("a")!;
    expect(wa).toHaveAttribute("href", pago.whatsapp!.enlace);
    expect(wa).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(opcion("Transferencia"));
    expect(screen.queryByText("012345678901234567")).toBeNull();
  });
  it("si no se puede copiar, muestra el dato para copiarlo a mano", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("no")) } });
    montar();
    await waitFor(() => expect(opcion("Depósito en OXXO")).toBeEnabled());
    fireEvent.click(opcion("Depósito en OXXO"));
    fireEvent.click(screen.getByLabelText("Copiar número de tarjeta"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("No se pudo copiar. Cópialo manualmente: 4217470000000000"));
  });
  it("sin datos de transferencia u OXXO, esas opciones no se pueden abrir", async () => {
    m.pago.mockResolvedValue({ ...pago, transferencia: null, oxxo: null, whatsapp: null });
    montar();
    await waitFor(() => expect(m.pago).toHaveBeenCalled());
    await screen.findByText("Transferencia");
    await waitFor(() => expect(screen.queryByText("Cargando los datos de pago…")).toBeNull());
    expect(opcion("Transferencia")).toBeDisabled();
    expect(opcion("Depósito en OXXO")).toBeDisabled();
  });
  it("tarjeta: abre el pago en línea con el precio del servidor", async () => {
    montar();
    await waitFor(() => expect(opcion("Tarjeta (pago único)")).toBeEnabled());
    fireEvent.click(opcion("Tarjeta (pago único)"));
    expect(screen.getByText("Pago en línea stripe 29900")).toBeInTheDocument();
  });
  it("modo de prueba de Stripe: lo avisa", async () => {
    m.metodos.mockResolvedValue({ ...metodos, stripe_prueba: true });
    montar();
    expect(await screen.findByText(/Modo de prueba: ningún cobro es real/)).toBeInTheDocument();
  });
  it("errores al cargar métodos y datos de pago: cada uno con su reintento", async () => {
    m.metodos.mockRejectedValueOnce(new Error("red")).mockResolvedValue(metodos);
    m.pago.mockRejectedValueOnce(new Error("red")).mockResolvedValue(pago);
    montar();
    expect(await screen.findByText("No pudimos cargar los métodos de pago.")).toBeInTheDocument();
    expect(screen.getByText("No pudimos cargar los datos de pago.")).toBeInTheDocument();
    for (const b of screen.getAllByText("Intentar de nuevo", { selector: "button" })) fireEvent.click(b);
    expect(await screen.findByText("Transferencia")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("No pudimos cargar los datos de pago.")).toBeNull());
  });
});
