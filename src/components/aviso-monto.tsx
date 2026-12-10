import { avisoMonto } from "@/lib/api/formato";

/**
 * Why the typed amount is not accepted (B-18); empty while it is empty or valid. Link it with aria-describedby.
 * The live region is always mounted and only its text changes, so screen readers announce it (P4, Y-10).
 */
export function AvisoMonto({ texto, id }: { texto: string; id: string }) {
  return (
    <p id={id} role="status" className="text-sm text-destructive">
      {avisoMonto(texto) ?? ""}
    </p>
  );
}
