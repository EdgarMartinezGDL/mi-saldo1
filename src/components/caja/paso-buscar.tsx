import { QrCode, Search, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NumericKeypad } from "@/components/numeric-keypad";
import { Button } from "@/components/ui/button";
import { BotonQrRegistro, useEnlaceRegistro } from "@/components/qr-registro";
import { aprobarSolicitudRegistro, buscarCliente, rechazarSolicitudRegistro, solicitudesDe, type Busqueda, type ClienteCaja, type SolicitudRegistro } from "@/lib/api/caja";
import { plural } from "@/lib/plural";
import { ApiError, telefonoE164 } from "@/lib/api/client";
import type { AltaRespuesta } from "./caja-extra";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { avisarError, useCaja } from "./caja-contexto";
import { AtendidosRecientes } from "./atendidos-recientes";

import { Tecla, useConMouse, useDigitos, useFocoCaja, useTecla } from "./teclado";

const formato = (d: string) => [d.slice(0, 2), d.slice(2, 6), d.slice(6, 10)].filter(Boolean).join(" ");
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
const nombreCompleto = (s: SolicitudRegistro) => [s.nombre, s.apellido_paterno, s.apellido_materno].filter(Boolean).join(" ");

export function PasoBuscar({ inicial, onEncontrado, onAlta, onAltaHecha }: { inicial: string; onEncontrado: (tel: string, c: ClienteCaja) => void; onAlta: (tel: string) => void; onAltaHecha?: (tel: string, r: AltaRespuesta) => void }) {
  const conMouse = useConMouse();
  useFocoCaja();
  const { ejecutar, moneda } = useCaja();
  const [tel, setTel] = useState(inicial);
  const [noExiste, setNoExiste] = useState(false);
  // Claude (QR-D2): todas las solicitudes vigentes del celular, la más reciente primero.
  const [solicitudes, setSolicitudes] = useState<SolicitudRegistro[]>([]);
  const [nombresDistintos, setNombresDistintos] = useState(false);
  const limpiarSolicitudes = () => { setSolicitudes([]); setNombresDistintos(false); };
  const mostrar = (r: Extract<Busqueda, { encontrado: false }>) => { setSolicitudes(solicitudesDe(r)); setNombresDistintos(!!r.nombres_distintos); setNoExiste(true); };
  const [rechazando, setRechazando] = useState(false);
  const bloqueo = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const [qrAbierto, setQrAbierto] = useState(false);
  const [qrCelular, setQrCelular] = useState(false);
  const { conRegistro } = useEnlaceRegistro();
  const botonCelular = useRef<HTMLButtonElement>(null);
  const resultadoRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (noExiste) resultadoRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }); }, [noExiste]);

  const buscar = async (t = tel) => {
    if (ocupado || t.length !== 10) return;
    setOcupado(true);
    try {
      const r = await ejecutar(() => buscarCliente(telefonoE164(t)));
      if (r.encontrado) onEncontrado(t, r);
      else mostrar(r);
    } catch (e) {
      avisarError(e, moneda);
    } finally {
      setOcupado(false);
    }
  };

  const aprobar = async (solicitud: SolicitudRegistro) => {
    if (!onAltaHecha || bloqueo.current || ocupado) return;
    bloqueo.current = true; setOcupado(true);
    try { const r = await ejecutar(() => aprobarSolicitudRegistro(solicitud.solicitud_id)); onAltaHecha(tel, r); }
    catch (e) {
      if (e instanceof ApiError && e.status === 404 && e.codigo === "solicitud_no_encontrada") {
        toast.info("La solicitud ya no existe (venció o ya se atendió)");
        limpiarSolicitudes();
        try {
          const r = await ejecutar(() => buscarCliente(telefonoE164(tel)));
          if (r.encontrado) onEncontrado(tel, r);
          else mostrar(r);
        } catch (err) { avisarError(err, moneda); }
      } else avisarError(e, moneda);
    } finally { bloqueo.current = false; setOcupado(false); }
  };
  // Rechazar una borra todas las de ese celular (0077).
  const rechazar = async () => {
    const solicitud = solicitudes[0];
    if (!solicitud || bloqueo.current || ocupado) return;
    bloqueo.current = true; setOcupado(true);
    try { await ejecutar(() => rechazarSolicitudRegistro(solicitud.solicitud_id)); limpiarSolicitudes(); setRechazando(false); }
    catch (e) { avisarError(e, moneda); }
    finally { bloqueo.current = false; setOcupado(false); }
  };

  const onKey = (k: string) => {
    if (ocupado || qrAbierto) return;
    setNoExiste(false);
    limpiarSolicitudes();
    if (k === "borrar") setTel((p) => p.slice(0, -1));
    else if (k === "limpiar") setTel("");
    else setTel((p) => p.length < 10 ? p + k : p);
  };
  useDigitos(onKey, { activo: !ocupado && !qrAbierto });
  useTecla((e) => {
    if (e.key === "Escape") { onKey("limpiar"); return true; }
    if (e.key === "Enter" && tel.length === 10) {
      // QR-A5 (comité, 2026-11-20): una solicitud del QR solo se aprueba con el botón,
      // después de confirmar que es la persona que está en la caja.
      if (solicitudes.length) return true;
      if (noExiste) onAlta(tel); else void buscar();
      return true;
    }
    return false;
  }, { activo: !ocupado && !qrAbierto });
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Buscar cliente</h1>
        <p className="mt-1 text-base text-muted-foreground">{conMouse ? "Escribe los 10 dígitos de su teléfono con el teclado y presiona Enter." : "Escribe los 10 dígitos de su teléfono."}</p>
      </div>
      <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
        <p className="text-sm uppercase tracking-[0.12em] text-muted-foreground">Teléfono del cliente</p>
        <p className="mt-2 min-h-[3.5rem] font-mono text-4xl font-bold tabular-nums tracking-wider">
          {formato(tel) || <span className="text-muted-foreground">55 0000 0000</span>}
        </p>
        <NumericKeypad compacto={conMouse} className="mt-4" onKey={onKey} />
        <Button size="lg" className="mt-4 h-14 w-full text-lg" disabled={ocupado || tel.length !== 10} onClick={() => void buscar()}>
          <Search className="size-5" /> {ocupado ? "Buscando…" : "Buscar"}<Tecla>Enter</Tecla>
        </Button>
      </div>
      {/* U-03: un toque vuelve a abrir la ficha de quien regresa en la jornada. */}
      {!noExiste && <AtendidosRecientes deshabilitado={ocupado} onElegir={(d) => { setTel(d); limpiarSolicitudes(); void buscar(d); }} />}
      <BotonQrRegistro onAbiertoChange={setQrAbierto} />
      <BotonQrRegistro sinBoton abierto={qrCelular} onSolicitarCambio={(v) => { setQrCelular(v); if (!v) requestAnimationFrame(() => botonCelular.current?.focus({ preventScroll: true })); }} onAbiertoChange={setQrAbierto} />
      {noExiste && (
        <div ref={resultadoRef} className="rounded-2xl bg-card p-5 ring-1 ring-border">
          {solicitudes.length ? <>
            <p className="text-lg font-semibold">{solicitudes.length === 1 ? "Se registró desde el QR" : `Hay ${plural(solicitudes.length, "registro", "registros")} desde el QR con este número`}</p>
            {nombresDistintos && <p role="alert" className="mt-3 rounded-xl bg-warning/15 p-3 text-base font-semibold text-foreground">Se registraron nombres distintos con este número: confirma con una identificación.</p>}
            <p className="mt-3 font-semibold">{solicitudes.length === 1 ? "¿Es la persona que tienes enfrente? Confirma su nombre antes de aprobar." : "¿Cuál es la persona que tienes enfrente? Confirma su nombre antes de aprobar."}</p>
            <ul className="mt-3 flex flex-col gap-3">
              {solicitudes.map((s) => (
                <li key={s.solicitud_id} className={solicitudes.length > 1 ? "rounded-xl p-4 ring-1 ring-border" : undefined}>
                  <p className="break-words text-2xl font-bold">{nombreCompleto(s)}</p>
                  <p className="mt-2">Cumpleaños: {s.nacimiento_dia} de {new Date(2000, s.nacimiento_mes - 1, 1).toLocaleString("es-MX", { month: "long" })}</p>
                  <p className="break-words">Correo: {s.correo_enmascarado}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{solicitudes.length > 1 && <>Se registró: {hora(s.creada_en)} · </>}Vence: {hora(s.expira_en)}</p>
                  {/* Con el mismo nombre (corrigió sus datos), la hora distingue los botones. */}
                  <Button className="mt-3 min-h-14 h-auto w-full whitespace-normal py-3 text-lg" disabled={ocupado} onClick={() => void aprobar(s)}>Aprobar a {s.nombre}{solicitudes.length > 1 && !nombresDistintos && ` (${hora(s.creada_en)})`}</Button>
                </li>
              ))}
            </ul>
            <Button variant="secondary" className="mt-3 min-h-12 w-full" disabled={ocupado} onClick={() => setRechazando(true)}>{solicitudes.length === 1 ? "Rechazar" : "Rechazar todos"}</Button>
            <Button variant="link" className="mt-2 min-h-11 w-full whitespace-normal" disabled={ocupado} onClick={() => onAlta(tel)}>Mejor capturarlo a mano</Button>
          </> : <><p className="text-lg font-semibold">Este teléfono aún no es cliente</p>
          <p className="mt-1 text-muted-foreground">Puedes darlo de alta ahora mismo.</p>
          <Button size="lg" className="mt-4 h-14 w-full text-lg" onClick={() => onAlta(tel)}>
            <UserPlus className="size-5" /> Dar de alta<Tecla>Enter</Tecla>
          </Button>
          {conRegistro && <>
            <Button ref={botonCelular} variant="secondary" className="mt-3 min-h-12 h-auto w-full whitespace-normal py-3 text-base" onClick={() => setQrCelular(true)}>
              <QrCode className="size-5" /> Que se registre desde su celular
            </Button>
            <p className="mt-2 text-sm text-muted-foreground">Le muestras el QR, él llena sus datos y tú lo apruebas aquí mismo.</p>
          </>}
          </>}
        </div>
      )}
      <AlertDialog open={rechazando} onOpenChange={(v) => { if (!ocupado) setRechazando(v); }}><AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{solicitudes.length > 1 ? `¿Rechazar los ${solicitudes.length} registros de este número?` : `¿Rechazar el registro de ${solicitudes[0]?.nombre ?? ""}?`}</AlertDialogTitle><AlertDialogDescription>{solicitudes.length > 1 ? "Se borrarán los datos de todos." : "Se borrarán sus datos."}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={ocupado}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={ocupado} onClick={(e) => { e.preventDefault(); void rechazar(); }}>Rechazar</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent></AlertDialog>
    </div>
  );
}
