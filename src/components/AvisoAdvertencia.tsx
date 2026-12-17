"use client";

import { useCallback, useEffect, useState } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { advertenciaVista, estadoConvivencia, type AdvertenciaPendiente } from "@/lib/convivencia";

// Advertencia de convivencia del chat grupal: aparece al abrir la app (o al
// volver a ella) hasta que la persona toca «Entendido». Se revisa también al
// volver a primer plano, para el caso de abrir la app desde el aviso.
export function AvisoAdvertencia() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const [advertencia, setAdvertencia] = useState<AdvertenciaPendiente | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const revisar = useCallback(async () => {
    if (!token) return;
    try {
      const estado = await estadoConvivencia(token);
      setAdvertencia(estado.advertenciaPendiente);
    } catch {
      // sin conexión: se vuelve a revisar al volver a la app
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void revisar();
    function alVolver() {
      if (document.visibilityState === "visible") void revisar();
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [revisar]);

  async function entendido() {
    if (!token || !advertencia) return;
    setConfirmando(true);
    try {
      await advertenciaVista(advertencia.id, token);
      setAdvertencia(null);
    } catch {
      // si falla se vuelve a mostrar la próxima vez
    } finally {
      setConfirmando(false);
    }
  }

  if (!advertencia) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-5" data-no-swipe>
      <div className="absolute inset-0 bg-black/80" aria-hidden />
      <div className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-fill-warning bg-surface-2 p-5 text-center shadow-lg">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-fill-warning text-white">
          <IconAlertTriangle size={22} />
        </span>
        <h2 className="text-lg font-bold text-text-primary">Advertencia del equipo</h2>
        <p className="text-sm text-text-secondary">
          Una persona del equipo revisó un mensaje tuyo en el chat grupal y no cumple las normas de convivencia.
        </p>
        <p className="w-full rounded-app border border-border bg-black/20 px-3 py-2 text-sm text-text-primary">
          Motivo: {advertencia.motivo}
          {advertencia.detalle ? ` — ${advertencia.detalle}` : ""}
        </p>
        <p className="text-sm text-text-accent">
          Es tu advertencia {advertencia.numero} de {advertencia.limite}. Si se repite, tu cuenta puede quedar
          suspendida.
        </p>
        <button
          type="button"
          onClick={entendido}
          disabled={confirmando}
          className="btn-hero w-full rounded-app px-4 py-3 text-sm disabled:opacity-60"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
