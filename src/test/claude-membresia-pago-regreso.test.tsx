import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { ConsultaPago, PagoMembresia } from "@/lib/api/pagos";
import { Route as PagoRoute } from "@/routes/membresia.pago.$id";

// Regreso del pago de la membresía: qué ve el dueño en cada estado del pago, "Ya pagué",
// ficha de OXXO, aviso de prueba y que al aprobarse se recargue la membresía.
const m = vi.hoisted(() => ({ consultar: vi.fn(), verificar: vi.fn(), id: "pago-1" }));
vi.mock("@/lib/api/pagos", async (o) => ({ ...await o<typeof import("@/lib/api/pagos")>(), pagoMembresia: m.consultar, verificarPago: m.verificar }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useParams: () => ({ id: m.id }) }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/requiere-sesion", () => ({ RequiereSesion: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));

const Pagina = (PagoRoute as unknown as { options: { component: ComponentType } }).options.component;
const pago = (x: Partial<PagoMembresia> = {}): PagoMembresia => ({
  id: "pago-1", proveedor: "stripe", metodo: "tarjeta", meses: 2, monto_centavos: 59800, moneda: "MXN", estado: "creado",
  detalle_estado: null, url_pago: "https://checkout.example/p/1", datos_pago: {}, simulado: false, prueba: false, creado_en: "", ...x,
} as PagoMembresia);
const consulta = (x: Partial<PagoMembresia> = {}): ConsultaPago => ({ pago: pago(x), preferencia_id: "pref", membresia: { estado: "activa", fecha_vencimiento: "2027-02-15" } });

let qc: QueryClient;
const abrir = () => render(<QueryClientProvider client={qc}><Pagina /></QueryClientProvider>);
const boton = (t: string) => screen.getByText(t, { selector: "button, a" }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => { cleanup(); qc.clear(); vi.unstubAllGlobals(); });

describe("Regreso del pago de membresía", () => {
  it("creado: monto y meses, ir a pagar a la URL del proveedor y 'Ya pagué' verifica", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    m.consultar.mockResolvedValue(consulta());
    m.verificar.mockResolvedValue(consulta({ estado: "aprobado" }));
    abrir();
    expect(await screen.findByText("Membresía Mi Saldo Vip · 2 meses · $598.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("Aún no recibimos tu pago.")).toBeInTheDocument();
    fireEvent.click(boton("Ir a pagar"));
    expect(assign).toHaveBeenCalledWith("https://checkout.example/p/1");
    fireEvent.click(boton("Ya pagué"));
    expect(await screen.findByText("¡Pago recibido!")).toBeInTheDocument();
    expect(m.verificar).toHaveBeenCalledWith("pago-1");
  });
  it("aprobado: fecha de vencimiento nueva, recarga la membresía y vuelve a Membresía", async () => {
    m.consultar.mockResolvedValue(consulta({ estado: "aprobado" }));
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    abrir();
    expect(await screen.findByText("Tu membresía vence el 15/02/2027.")).toBeInTheDocument();
    await waitFor(() => expect(invalidar).toHaveBeenCalledWith({ queryKey: ["membresia"] }));
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["membresia-pago"] });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["pagos-membresia"] });
    expect(boton("Volver a Membresía")).toHaveAttribute("href", "/negocio/membresia");
  });
  it("pendiente con OXXO: ficha con referencia y aviso de hasta 1 hora", async () => {
    m.consultar.mockResolvedValue(consulta({ estado: "pendiente", metodo: "oxxo", datos_pago: { oxxo: { referencia: "9300 1234 5678", vence: "2026-12-10" } } }));
    abrir();
    expect(await screen.findByText("9300 1234 5678")).toBeInTheDocument();
    expect(screen.getByText(/puede tardar hasta 1 hora/)).toBeInTheDocument();
    expect(screen.queryByText("Simular pago en la tienda")).toBeNull();
  });
  it("pago simulado o de prueba: lo avisa; OXXO simulado ofrece simular el pago", async () => {
    m.consultar.mockResolvedValue(consulta({ estado: "pendiente", metodo: "oxxo", simulado: true, datos_pago: { oxxo: { referencia: "X" } } } as Partial<PagoMembresia>));
    abrir();
    expect(await screen.findByText("Simular pago en la tienda")).toBeInTheDocument();
  });
  it("rechazado: lo dice y deja intentar de nuevo", async () => {
    m.consultar.mockResolvedValue(consulta({ estado: "rechazado" }));
    abrir();
    expect(await screen.findByText("Tu pago fue rechazado.")).toBeInTheDocument();
    expect(boton("Intentar de nuevo")).toBeInTheDocument();
  });
  it.each(["vencido", "cancelado"] as const)("%s: la orden venció, crear otro pago", async (estado) => {
    m.consultar.mockResolvedValue(consulta({ estado }));
    abrir();
    expect(await screen.findByText("Esta orden venció.")).toBeInTheDocument();
    expect(boton("Crear otro pago")).toHaveAttribute("href", "/negocio/membresia");
    expect(screen.queryByText("Ya pagué")).toBeNull();
  });
  it("en revisión: avisa que soporte lo contactará", async () => {
    m.consultar.mockResolvedValue(consulta({ estado: "en_revision" }));
    abrir();
    expect(await screen.findByText(/necesita una revisión. Soporte te contactará/)).toBeInTheDocument();
  });
  it("pago que no existe (404) o de otro negocio: no lo encontramos", async () => {
    m.consultar.mockRejectedValue(new ApiError(404, { codigo: "no_encontrado" }));
    abrir();
    expect(await screen.findByText("No encontramos este pago.")).toBeInTheDocument();
    expect(screen.queryByText(/Membresía Mi Saldo Vip ·/)).toBeNull();
  });
  it("'Ya pagué' con la pasarela caída: lo explica y se queda", async () => {
    m.consultar.mockResolvedValue(consulta());
    m.verificar.mockRejectedValue(new ApiError(503, { codigo: "pasarela_no_disponible" }));
    abrir();
    fireEvent.click(await screen.findByText("Ya pagué", { selector: "button" }));
    expect(await screen.findByText("La pasarela de pago no responde; intenta de nuevo")).toBeInTheDocument();
    expect(screen.getByText("Aún no recibimos tu pago.")).toBeInTheDocument();
  });
});
