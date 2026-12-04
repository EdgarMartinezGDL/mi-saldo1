import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ContextoDisponible } from "@/lib/api/auth";

export type Pendiente = { destino: ContextoDisponible; ruta: string; actual: string };

/** Confirmation of CambioPorAviso when the push notice belongs to another profile; loaded on first use (R-3). */
export default function DialogoCambio({ pendiente, onCerrar, onVer }: { pendiente: Pendiente; onCerrar: () => void; onVer: () => void }) {
  return (
    <AlertDialog open onOpenChange={(v) => !v && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Promoción de {pendiente.destino.nombre_comercial}</AlertDialogTitle>
          <AlertDialogDescription>
            Para verla hay que cambiar a tu perfil de cliente de ese negocio. Para volver a {pendiente.actual} te podemos pedir tu PIN.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Quedarme aquí</AlertDialogCancel>
          <AlertDialogAction onClick={onVer}>Ver la promoción</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
