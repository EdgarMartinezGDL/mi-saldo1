import { Cake } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/client";
import { anularCumpleanos, entregarCumpleanos, fechaCumple, pideCodigoTotp, type CumpleanosCaja } from "@/lib/api/cumpleanos";
import { avisarError, Confirmar, useCaja } from "./caja-contexto";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });

/**
 * Claude (2026-11-20, backend 0061): franja del beneficio de cumpleaños en la
 * ficha de Caja. Solo aparece si hoy le aplica al cliente (o ya lo recibió).
 * Entregar pide confirmación; anular ("no se entregó") es solo del dueño,
 * el mismo día y con motivo.
 */
export function FranjaCumpleanos({ cumple, nombre, onRefrescar }: { cumple: CumpleanosCaja; nombre: string; onRefrescar: () => Promise<void> }) {
  const { ejecutar, moneda } = useCaja();
  const { sesion } = useAuth();
  const dueno = sesion?.contexto.rol === "dueno";
  const [confirmando, setConfirmando] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  // D-8 (0080): con 2FA activo, anular pide el código de la app de verificación.
  const [pideCodigo, setPideCodigo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const dia = fechaCumple(cumple.cumpleanos_dia, cumple.cumpleanos_mes);

  const entregar = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const r = await ejecutar(() => entregarCumpleanos(cumple.negocio_cliente_id));
      toast.success(`Listo: ${r.beneficio}`);
      setConfirmando(false);
      await onRefrescar();
    } catch (e) {
      setConfirmando(false);
      if (e instanceof ApiError && e.status === 409) {
        toast.info(e.message || "Este cliente ya recibió su beneficio de cumpleaños");
        await onRefrescar();
      } else avisarError(e, moneda);
    } finally { setOcupado(false); }
  };

  const cerrarAnulacion = () => { setAnulando(false); setMotivo(""); setPideCodigo(false); setCodigo(""); };

  const anular = async () => {
    if (ocupado || cumple.estado !== "entregado" || motivo.trim().length < 3 || (pideCodigo && codigo.length !== 6)) return;
    setOcupado(true);
    try {
      await ejecutar(() => anularCumpleanos(cumple.entrega_id, motivo.trim(), pideCodigo ? codigo : undefined));
      toast.success("Entrega anulada");
      cerrarAnulacion();
      await onRefrescar();
    } catch (e) {
      setCodigo("");
      if (pideCodigoTotp(e)) { setPideCodigo(true); toast.info("Escribe el código de 6 dígitos de tu app de verificación."); }
      else if (e instanceof ApiError && e.status === 409) toast.info(e.message || "Ya no se puede anular");
      else avisarError(e, moneda);
    } finally { setOcupado(false); }
  };

  return (
    <div className="rounded-2xl bg-primary/10 p-4 ring-1 ring-primary/40">
      <p className="flex items-center gap-2 text-xl font-semibold"><Cake className="size-8 shrink-0" /> Cumpleaños de {nombre} ({dia})</p>
      {cumple.estado === "disponible" && <>
        <p className="mt-2 text-base">Beneficio: <strong>{cumple.beneficio}</strong></p>
        <Button className="mt-3 min-h-14 h-auto w-full whitespace-normal py-3 text-lg" disabled={ocupado} onClick={() => setConfirmando(true)}>
          Entregar beneficio de cumpleaños
        </Button>
      </>}
      {cumple.estado === "entregado" && <>
        <p className="mt-2 text-base">Ya recibió su beneficio de cumpleaños hoy a las {hora(cumple.entregado_en)} ({cumple.entregado_por}): {cumple.beneficio}.</p>
        {dueno && cumple.anulable_hoy && (
          <Button variant="link" className="mt-1 min-h-11 px-0 text-(--primary-etiqueta)" disabled={ocupado} onClick={() => setAnulando(true)}>Anular: no se entregó</Button>
        )}
      </>}
      {cumple.estado === "no_disponible" && <p className="mt-2 text-base">Su beneficio de cumpleaños ya no está disponible este año.</p>}

      <Confirmar abierto={confirmando} titulo={`¿Entregar el beneficio a ${nombre}?`}
        {...(cumple.estado === "disponible" ? { detalle: `${cumple.beneficio}. Solo se puede entregar una vez este año en tu negocio.` } : {})}
        accion="Sí, entregar" ocupado={ocupado} onConfirmar={() => void entregar()} onCancelar={() => setConfirmando(false)} />

      <Dialog open={anulando} onOpenChange={(o) => { if (!ocupado) { if (o) setAnulando(true); else cerrarAnulacion(); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anular la entrega</DialogTitle>
            <DialogDescription>Úsalo solo si el beneficio no se entregó. Queda registrado quién lo anuló y por qué.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="motivo-anulacion">Motivo</Label>
            <Input id="motivo-anulacion" value={motivo} maxLength={200} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          {pideCodigo && <div className="flex flex-col gap-2">
            <Label htmlFor="codigo-anulacion">Código de tu app de verificación</Label>
            <Input id="codigo-anulacion" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} disabled={ocupado}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} className="h-14 text-center font-mono text-2xl tracking-[0.3em]" />
          </div>}
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={ocupado} onClick={cerrarAnulacion}>Cancelar</Button>
            <Button disabled={ocupado || motivo.trim().length < 3 || (pideCodigo && codigo.length !== 6)} onClick={() => void anular()}>Anular entrega</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
