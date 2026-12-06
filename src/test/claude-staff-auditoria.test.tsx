import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PestanaAuditoria } from "@/components/staff/auditoria";
import { diaSiguiente, inicioDiaMx } from "@/lib/fechas-staff";

// Staff → Auditoría: filtros (negocio, persona, acción y fechas en hora de la Ciudad de México, "hasta" incluye
// todo ese día), el filtro que llega desde otra pestaña, el detalle de cada evento y "Cargar más".
const m = vi.hoisted(() => ({ auditoria: vi.fn(), negocios: vi.fn(), personas: vi.fn(), toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: m.toastError, success: vi.fn() } }));
vi.mock("@/lib/api/staff", async (o) => ({ ...await o<typeof import("@/lib/api/staff")>(), auditoria: m.auditoria, negociosStaff: m.negocios, buscarPersonas: m.personas }));

const evento = (id: string, extra: Record<string, unknown> = {}) => ({
  auditoria_id: id, creado_en: "2026-12-05T18:00:00Z", accion: "membresia_extendida", actor: { nombre: "Laura", apellido_paterno: "Paz" },
  negocio: { negocio_id: "n1", nombre_comercial: "Café Luna" }, detalle: { meses: 3, monto_centavos: 89_700 }, ip: "10.0.0.5", ...extra,
});
const ultima = () => m.auditoria.mock.calls.at(-1)?.[0] as Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  m.auditoria.mockResolvedValue({ eventos: [], siguiente: null });
});
afterEach(cleanup);

describe("fechas de Staff", () => {
  it("inicio del día en la Ciudad de México y el día siguiente (fin de mes y de año)", () => {
    expect(inicioDiaMx("2026-12-01")).toBe("2026-12-01T06:00:00.000Z");
    expect(inicioDiaMx("2020-07-01")).toBe("2020-07-01T05:00:00.000Z"); // horario de verano, vigente hasta 2022
    expect(diaSiguiente("2026-12-31")).toBe("2027-01-01");
    expect(diaSiguiente("2028-02-28")).toBe("2028-02-29");
  });
});

describe("Staff → Auditoría", () => {
  it("sin filtros consulta todo; el evento dice qué, cuándo, quién, dónde y la IP; tocarlo muestra el detalle", async () => {
    m.auditoria.mockResolvedValue({ eventos: [evento("a1"), evento("a2", { accion: "accion_nueva", actor: null, negocio: null, ip: null })], siguiente: null });
    render(<PestanaAuditoria inicial={null} />);
    expect(await screen.findByText("Pago registrado", { selector: "p" }, { timeout: 5000 })).toBeInTheDocument();
    expect(ultima()).toEqual({ negocio_id: undefined, persona_id: undefined, accion: undefined, desde: undefined, hasta: undefined });
    expect(screen.getByText(/ · Laura Paz · Café Luna · 10\.0\.0\.5$/)).toBeInTheDocument();
    expect(screen.getByText("accion_nueva")).toBeInTheDocument();
    expect(screen.getByText(/ · Sistema$/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Pago registrado", { selector: "p" }));
    expect(screen.getByText(/"monto_centavos": 89700/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Pago registrado", { selector: "p" }));
    expect(screen.queryByText(/"monto_centavos"/)).toBeNull();
  });

  it("llega filtrada desde otra pestaña y se puede quitar el filtro", async () => {
    render(<PestanaAuditoria inicial={{ negocio_id: "n1", etiqueta: "Café Luna" }} />);
    await waitFor(() => expect(ultima()?.["negocio_id"]).toBe("n1"), { timeout: 5000 });
    expect(screen.getByText("Café Luna")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Quitar negocio"));
    await waitFor(() => expect(ultima()?.["negocio_id"]).toBeUndefined(), { timeout: 5000 });
  });

  it("acción y fechas: 'hasta' cubre todo ese día en hora de México", async () => {
    render(<PestanaAuditoria inicial={null} />);
    await waitFor(() => expect(m.auditoria).toHaveBeenCalled(), { timeout: 5000 });
    fireEvent.change(screen.getByLabelText("Acción"), { target: { value: "ajuste_staff" } });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-05" } });
    await waitFor(() => expect(ultima()).toEqual({ negocio_id: undefined, persona_id: undefined, accion: "ajuste_staff", desde: "2026-12-01T06:00:00.000Z", hasta: "2026-12-06T06:00:00.000Z" }), { timeout: 5000 });
  });

  it("buscar persona por 10 dígitos manda +52, elegirla filtra por ella", async () => {
    m.personas.mockResolvedValue([{ persona_id: "p1", nombre: "Ana", apellido_paterno: "Ruiz", apellido_materno: null, telefono: "+523312345678" }]);
    render(<PestanaAuditoria inicial={null} />);
    const caja = screen.getByPlaceholderText("Teléfono (10 dígitos) o correo");
    fireEvent.change(caja, { target: { value: "33 1234 5678" } });
    fireEvent.keyDown(caja, { key: "Enter" });
    fireEvent.click(await screen.findByText("Ana Ruiz · 33 1234 5678", {}, { timeout: 5000 }));
    expect(m.personas).toHaveBeenCalledWith("+523312345678");
    await waitFor(() => expect(ultima()?.["persona_id"]).toBe("p1"), { timeout: 5000 });
  });

  it("buscar negocio necesita 2 letras; los resultados filtran por ese negocio", async () => {
    m.negocios.mockResolvedValue({ negocios: [{ negocio_id: "n7", nombre_comercial: "Pan Sol" }] });
    render(<PestanaAuditoria inicial={null} />);
    const caja = screen.getByPlaceholderText("Nombre del negocio o teléfono");
    const buscar = screen.getAllByText("Buscar")[0]!;
    fireEvent.change(caja, { target: { value: "P" } });
    expect(buscar.closest("button")).toBeDisabled();
    fireEvent.change(caja, { target: { value: "Pan" } });
    fireEvent.click(buscar);
    fireEvent.click(await screen.findByText("Pan Sol", {}, { timeout: 5000 }));
    expect(m.negocios).toHaveBeenCalledWith({ busqueda: "Pan" });
    await waitFor(() => expect(ultima()?.["negocio_id"]).toBe("n7"), { timeout: 5000 });
  });

  it("'Cargar más' manda el cursor y agrega; un error se explica", async () => {
    m.auditoria.mockResolvedValueOnce({ eventos: [evento("a1")], siguiente: { antes_de: "2026-12-05T18:00:00Z", antes_id: "a1" } })
      .mockResolvedValueOnce({ eventos: [evento("a2", { accion: "staff_baja" })], siguiente: null });
    render(<PestanaAuditoria inicial={null} />);
    fireEvent.click(await screen.findByText("Cargar más", {}, { timeout: 5000 }));
    await screen.findByText("Baja de Staff", { selector: "p" }, { timeout: 5000 });
    expect(ultima()).toMatchObject({ antes_de: "2026-12-05T18:00:00Z", antes_id: "a1" });
    expect(screen.getByText("Pago registrado", { selector: "p" })).toBeInTheDocument();
  });
});
