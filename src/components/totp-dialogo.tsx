import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Authenticator-code dialog of TotpProvider; loaded on first use (R-3). */
export default function DialogoTotp({ abierto, codigo, enviando, onCodigo, onConfirmar, onCerrar }: {
  abierto: boolean;
  codigo: string;
  enviando: boolean;
  onCodigo: (codigo: string) => void;
  onConfirmar: () => void;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary-texto" /> Confirma con tu app autenticadora
          </DialogTitle>
          <DialogDescription>Escribe el código de 6 dígitos de tu app o un código de respaldo.</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          className="h-12 text-center font-mono text-xl tracking-[0.3em]"
          placeholder="000000"
          value={codigo}
          onChange={(e) => onCodigo(e.target.value.slice(0, 20))}
          onKeyDown={(e) => e.key === "Enter" && codigo && onConfirmar()}
        />
        <Button size="lg" disabled={!codigo || enviando} onClick={onConfirmar}>
          {enviando ? "Confirmando…" : "Confirmar y continuar"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
