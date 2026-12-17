"use client";

import { IconX } from "@tabler/icons-react";
import { NORMAS_CHAT_GRUPAL } from "@/lib/convivencia";

// Normas de convivencia del chat grupal. «aceptar»: se muestra la primera vez y
// sin aceptarlas no se puede escribir. «leer»: se vuelve a abrir desde el botón
// «i» del chat, solo para releerlas.
export function NormasChatGrupal({
  modo,
  aceptando,
  error,
  onAceptar,
  onCerrar,
}: {
  modo: "aceptar" | "leer";
  aceptando?: boolean;
  error?: string;
  onAceptar?: () => void;
  onCerrar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50" data-no-swipe>
      <div className="absolute inset-0 bg-black/75" onClick={onCerrar} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface-2 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text-primary">Normas del chat grupal</h2>
            <p className="text-xs text-text-secondary">
              {modo === "aceptar"
                ? "Léelas antes de escribir. Se muestran una sola vez."
                : "Así convivimos en el grupo."}
            </p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="shrink-0 text-text-secondary">
            <IconX size={20} />
          </button>
        </div>

        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-text-primary marker:text-text-accent">
          {NORMAS_CHAT_GRUPAL.map((norma) => (
            <li key={norma}>{norma}</li>
          ))}
        </ul>

        <div className="rounded-app border border-fill-warning/50 bg-fill-warning/10 px-3 py-2.5">
          <p className="text-sm font-semibold text-fill-warning">Si no se cumplen</p>
          <ol className="mt-1 list-decimal pl-5 text-sm text-text-primary">
            <li>Advertencia</li>
            <li>Suspensión temporal de la cuenta</li>
            <li>Eliminación de la app</li>
          </ol>
          <p className="mt-1 text-xs text-text-secondary">Siempre lo decide una persona del equipo, nunca automático.</p>
        </div>

        {error && <p className="text-xs text-fill-warning">{error}</p>}

        {modo === "aceptar" ? (
          <>
            <button
              type="button"
              onClick={onAceptar}
              disabled={aceptando}
              className="btn-hero rounded-app px-4 py-3 text-sm disabled:opacity-60"
            >
              {aceptando ? "Guardando..." : "Acepto las normas"}
            </button>
            <button type="button" onClick={onCerrar} className="py-1 text-sm text-text-secondary">
              Ahora no
            </button>
          </>
        ) : (
          <button type="button" onClick={onCerrar} className="btn-hero rounded-app px-4 py-3 text-sm">
            Entendido
          </button>
        )}
      </div>
    </div>
  );
}
