import { CampoPin } from "@/components/campo-pin";
import { textoIntentos } from "@/lib/plural";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ContinuarSesion, destinoSeguro } from "@/components/continuar-sesion";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, type RespuestaLogin } from "@/lib/api/auth";
import { ApiError, setSesion, telefonoE164, type Sesion } from "@/lib/api/client";
import { MarcaMiSaldo } from "@/components/marca";
import { LOGO_CIRCULAR } from "@/lib/marca";
import { sitioActual } from "@/lib/sitio";
import { guardarTelefonoPrellenado, leerTelefonoPrellenado, olvidarTelefonoPrellenado } from "@/lib/telefono-prellenado";
import { celularTecleado } from "@/lib/telefono-pegado";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { volver?: string } => {
    const v = destinoSeguro(typeof s["volver"] === "string" ? s["volver"] : null);
    return v ? { volver: v } : {};
  },
  head: () => ({
    meta: [
      { title: "Entrar · Mi Saldo Vip" },
      { name: "description", content: "Entra a Mi Saldo Vip con tu teléfono y tu PIN de acceso (6 dígitos)." },
      { property: "og:title", content: "Entrar · Mi Saldo Vip" },
      { property: "og:description", content: "Acceso con teléfono, PIN de acceso (6 dígitos) y verificación en dos pasos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Login,
});

function Login() {
  const admin = sitioActual() === "admin";
  const navigate = useNavigate();
  const { volver } = Route.useSearch();
  // QR-A8: el teléfono llega por sessionStorage (nunca en la URL) y se borra al leerlo.
  const [telefonoInicial] = useState(leerTelefonoPrellenado);
  const campoPin = useRef<HTMLInputElement>(null);
  useEffect(() => { olvidarTelefonoPrellenado(); if (telefonoInicial) campoPin.current?.focus(); }, [telefonoInicial]);
  const [sesionPendiente, setSesionPendiente] = useState<RespuestaLogin | null>(null);
  const [telefono, setTelefono] = useState(telefonoInicial ?? "");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const paso = {
    tipo: !sesionPendiente || sesionPendiente.estado === "autenticado"
      ? "credenciales"
      : sesionPendiente.estado === "seleccionar_contexto" ? "contexto" : "totp",
  } as const;

  const [confirmando, setConfirmando] = useState(false);

  const pedirConfirmacion = (e: FormEvent) => {
    e.preventDefault();
    if (telefono.replace(/\D/g, "").length !== 10) return setError("Escribe los 10 dígitos de tu teléfono.");
    if (pin.length < 4 || pin.length > 128) return setError("Escribe tu PIN de acceso (6 dígitos).");
    setError(null);
    setConfirmando(true);
  };

  const enviarCredenciales = async () => {
    setConfirmando(false);
    setCargando(true);
    try {
      setError(null);
      setSesionPendiente(await login(telefonoE164(telefono), pin));
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      let msg = apiErr?.message ?? "Algo salió mal. Intenta de nuevo.";
      const restantes = apiErr?.extras["intentos_restantes"];
      if (typeof restantes === "number") msg += ` ${textoIntentos(restantes)}.`;
      setError(msg);
    } finally {
      setCargando(false);
    }
  };

  let accesoModoDiseno = null;
  if (import.meta.env.DEV) {
    const activarModoDiseno = () => {
      const sesionDiseno: Sesion = {
        access_token: "solo-desarrollo",
        token_type: "Bearer",
        expires_in: 3600,
        sesion_expira_en: new Date(Date.now() + 3_600_000).toISOString(),
        contexto: {
          rol: "dueno",
          negocio_id: "modo-diseno",
          nombre_comercial: "Taquería La Cuna",
        },
      };
      setSesion(sesionDiseno);
      navigate({ to: "/panel", replace: true });
    };

    accesoModoDiseno = (
      <div className="mt-5 border-t border-border pt-5">
        <Button type="button" variant="outline" size="lg" className="w-full" onClick={activarModoDiseno}>
          Modo Diseño
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Disponible únicamente en esta vista previa.</p>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-card p-6 sm:p-8 shadow-soft ring-1 ring-border">
        {logoError ? (
          <p className="mx-auto mb-4 text-center text-3xl font-semibold tracking-tight"><MarcaMiSaldo /></p>
        ) : (
          <img src={LOGO_CIRCULAR} alt="Mi Saldo Vip" width={176} height={176} decoding="async"
            onError={() => setLogoError(true)} className="mx-auto mb-4 size-44 rounded-full object-contain" />
        )}
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            {paso.tipo === "totp" ? <ShieldCheck className="size-7" /> : <KeyRound className="size-7" />}
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">
              {paso.tipo === "credenciales" ? "Entrar" : paso.tipo === "contexto" ? "¿Con qué perfil?" : "Verificación"}
            </h1>
            <p className="text-base text-muted-foreground"><MarcaMiSaldo /> · By MicroFix Cloud</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-base font-medium text-destructive">
            {error}
          </p>
        )}

        {admin && <p className="mb-4 flex items-center gap-2 text-sm font-medium text-muted-foreground"><ShieldCheck className="size-4" />Panel de Staff</p>}

        {!sesionPendiente && (
          <form onSubmit={pedirConfirmacion} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="tel" className="text-lg font-medium">Teléfono (10 dígitos)</Label>
              <Input id="tel" inputMode="numeric" autoComplete="tel" placeholder="55 1234 5678" className="h-14 text-xl md:text-xl"
                value={telefono} onChange={(e) => setTelefono(celularTecleado(e.target.value, { espacios: true }))} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pin" className="text-lg font-medium">PIN de acceso (6 dígitos)</Label>
              <CampoPin ref={campoPin} id="pin" inputMode="numeric" autoComplete="current-password" maxLength={128} className="h-14 text-xl md:text-xl"
                value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
            <Button type="submit" size="lg" className="h-14 w-full text-lg" disabled={cargando}>{cargando ? "Entrando…" : "Entrar"}</Button>
            <Link to="/recuperar" onClick={() => guardarTelefonoPrellenado(telefono)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center text-center text-base font-medium text-primary-texto hover:underline">
              Olvidé mi PIN de acceso
            </Link>
          </form>
        )}

        {sesionPendiente && (
          <ContinuarSesion respuesta={sesionPendiente} destino={volver}
            onReiniciar={(m) => { setError(m); setSesionPendiente(null); }} />
        )}

        {!admin && accesoModoDiseno}

        <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmar inicio de sesión</AlertDialogTitle>
              <AlertDialogDescription>
                ¿Confirmas que deseas iniciar sesión en esta cuenta?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => void enviarCredenciales()}>
                Sí, iniciar sesión
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </main>
  );
}
