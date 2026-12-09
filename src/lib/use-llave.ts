import { useRef } from "react";
import { nuevaLlave } from "@/lib/api/client";

/** Same idempotency key while the operation data is unchanged; reset after success. */
export function useLlave() {
  const ref = useRef<{ firma: string; key: string } | null>(null);
  return {
    para: (datos: unknown) => {
      const firma = JSON.stringify(datos);
      if (ref.current?.firma !== firma) ref.current = { firma, key: nuevaLlave() };
      return ref.current.key;
    },
    terminar: () => { ref.current = null; },
  };
}
