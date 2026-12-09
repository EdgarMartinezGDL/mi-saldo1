import { avisoMonto } from "@/lib/api/formato";

/** Why the typed amount is not accepted (B-18); nothing while it is empty or valid. Link it with aria-describedby. */
export function AvisoMonto({ texto, id }: { texto: string; id: string }) {
  const aviso = avisoMonto(texto);
  if (!aviso) return null;
  return (
    <p id={id} role="status" className="text-sm text-destructive">
      {aviso}
    </p>
  );
}
