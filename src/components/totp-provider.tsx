import { createContext, lazy, Suspense, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api/client";

const DialogoTotp = lazy(() => import("@/components/totp-dialogo"));

type ConTotp = <T>(fn: () => Promise<T>) => Promise<T>;
const Ctx = createContext<ConTotp>((fn) => fn());

/**
 * Wraps critical actions: on 403 `requiere_totp_reciente` asks for the authenticator code,
 * confirms it (POST /api/auth/totp/confirmacion) and retries the same call once.
 */
export function TotpProvider({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const pendiente = useRef<{ ok: () => void; cancelar: () => void } | null>(null);

  const conTotp = useCallback<ConTotp>(async (fn) => {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof ApiError && e.codigo === "requiere_totp_reciente")) throw e;
      await new Promise<void>((ok, rej) => {
        pendiente.current = { ok, cancelar: () => rej(new ApiError(403, { codigo: "totp_cancelado" })) };
        setCodigo("");
        setCargado(true);
        setAbierto(true);
      });
      return fn();
    }
  }, []);

  const confirmar = async () => {
    setEnviando(true);
    try {
      const body = /^\d{6}$/.test(codigo) ? { codigo } : { codigo_respaldo: codigo.trim().toUpperCase() };
      await api("/api/auth/totp/confirmacion", { method: "POST", body });
      setAbierto(false);
      pendiente.current?.ok();
      pendiente.current = null;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo confirmar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Ctx.Provider value={conTotp}>
      {children}
      {/* Claude (R-3, 2026-12-04): el diálogo (Radix) se carga la primera vez que hace falta. */}
      {cargado && (
        <Suspense fallback={null}>
          <DialogoTotp
            abierto={abierto}
            codigo={codigo}
            enviando={enviando}
            onCodigo={setCodigo}
            onConfirmar={() => void confirmar()}
            onCerrar={() => {
              pendiente.current?.cancelar();
              pendiente.current = null;
              setAbierto(false);
            }}
          />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}

export const useConTotp = () => useContext(Ctx);
