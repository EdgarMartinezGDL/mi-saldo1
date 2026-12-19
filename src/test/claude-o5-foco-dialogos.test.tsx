// O-5 (2026-12-18): AlertDialogContent de Radix cancela el autofoco y enfoca su AlertDialogCancel;
// los diálogos sin ese botón no enfocaban nada y, con teclado, el foco recorría los controles
// ocultos de detrás (15 en el aviso de privacidad, 5 en "Mostrar PIN de canje") antes de entrar.
// Al abrirse, el foco debe quedar DENTRO del diálogo.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisoPendiente } from "@/components/aviso-pendiente";
import { TusPines } from "@/components/cuenta/tus-pines";

const m = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api/client", async (o) => ({ ...await o<typeof import("@/lib/api/client")>(), api: m.api }));
vi.mock("@/components/auth-provider", () => ({ useAuth: () => ({ estado: "autenticado", conectado: true, sesion: { contexto: { rol: "cliente" } } }) }));
vi.mock("@/lib/api/cliente", async (o) => ({
  ...await o<typeof import("@/lib/api/cliente")>(),
  perfil: async () => ({ nombre: "Ana", aviso_privacidad: { requiere_aceptar: true, version_vigente: "provisional-2026-12" } }),
}));
vi.mock("@/lib/api/privacidad", async (o) => ({
  ...await o<typeof import("@/lib/api/privacidad")>(),
  avisoQuery: () => ({ queryKey: ["aviso-privacidad"], queryFn: async () => ({ version: "provisional-2026-12", resumen: "Usamos tu nombre y teléfono.", url: "/aviso-privacidad" }), retry: false }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => <a href={to} {...props}>{children}</a> }));

let qc: QueryClient;
const pintar = (ui: ReactNode) => render(<QueryClientProvider client={qc}><button type="button">Detrás</button>{ui}</QueryClientProvider>);
beforeEach(() => { vi.clearAllMocks(); qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); });
afterEach(() => { cleanup(); qc.clear(); });

describe("el foco entra a los diálogos sin botón Cancelar (O-5)", () => {
  it("aviso de privacidad pendiente", async () => {
    pintar(<AvisoPendiente />);
    const dialogo = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(dialogo.contains(document.activeElement)).toBe(true);
  });

  it("ver el PIN de canje", async () => {
    pintar(<TusPines telefono="+525512345678" />);
    const disparador = screen.getByRole("button", { name: "Mostrar PIN de canje" });
    disparador.focus();
    fireEvent.click(disparador);
    const dialogo = await screen.findByRole("alertdialog", {}, { timeout: 5000 });
    expect(dialogo.contains(document.activeElement)).toBe(true);
  });
});
