"use client";

import { useState } from "react";
import { IconCheck, IconX } from "@tabler/icons-react";
import { PanelModeracionMensaje } from "@/components/Admin/PanelModeracionMensaje";

// Acción directa del Admin desde el menú de un mensaje del chat grupal, sin
// esperar una denuncia.
export function ModerarMensajeSheet({
  token,
  mensajeId,
  autorId,
  autorNombre,
  texto,
  onCerrar,
}: {
  token: string;
  mensajeId: number;
  autorId: number;
  autorNombre: string;
  texto: string;
  onCerrar: () => void;
}) {
  const [resumen, setResumen] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50" data-no-swipe>
      <div className="absolute inset-0 bg-black/75" onClick={onCerrar} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface-2 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
        {resumen ? (
          <>
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <IconCheck size={36} className="text-text-accent" />
              <p className="text-sm text-text-primary">{resumen}</p>
            </div>
            <button type="button" onClick={onCerrar} className="btn-hero rounded-app px-4 py-3 text-sm">
              Cerrar
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-text-primary">Moderar mensaje</h2>
              <button type="button" onClick={onCerrar} aria-label="Cerrar" className="shrink-0 text-text-secondary">
                <IconX size={20} />
              </button>
            </div>
            <p className="line-clamp-3 rounded-app border border-border bg-black/20 px-3 py-2 text-sm text-text-primary">
              {texto || "(mensaje con adjunto)"}
            </p>
            <PanelModeracionMensaje
              token={token}
              mensajeId={mensajeId}
              autorId={autorId}
              autorNombre={autorNombre}
              conDescartar={false}
              onListo={setResumen}
            />
          </>
        )}
      </div>
    </div>
  );
}
