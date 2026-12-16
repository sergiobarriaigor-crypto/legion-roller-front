"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { IconCalendar, IconEyeOff, IconMapPin, IconMapPinOff } from "@tabler/icons-react";

const claseChip =
  "relative flex h-9 items-center gap-1.5 rounded-full border border-border-accent bg-bg-accent px-2.5 text-xs font-semibold text-text-primary";

// Los dos accesos junto al nombre del perfil: aparecer en el mapa (modo oculto)
// y el calendario. El modo oculto se cambia solo después de confirmar en una
// ventana que explica qué pasa.
export function AccesosPerfil({
  oculto,
  eventosHoy,
  onCambiarOculto,
  onAbrirCalendario,
}: {
  oculto: boolean;
  eventosHoy: number;
  onCambiarOculto: () => Promise<void>;
  onAbrirCalendario: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function confirmar() {
    setGuardando(true);
    await onCambiarOculto();
    setGuardando(false);
    setConfirmando(false);
  }

  const IconoMapa = oculto ? IconMapPinOff : IconMapPin;

  return (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={!oculto}
        aria-label="Aparecer en el mapa"
        onClick={() => setConfirmando(true)}
        className={claseChip}
      >
        <IconoMapa size={16} className="shrink-0 text-text-accent" aria-hidden="true" />
        <span
          aria-hidden="true"
          className={`flex h-4 w-[30px] shrink-0 items-center rounded-full p-0.5 ${
            oculto ? "justify-start border border-border bg-surface-1" : "justify-end bg-fill-primary"
          }`}
        >
          <span className={`h-3 w-3 rounded-full ${oculto ? "bg-text-secondary" : "bg-white"}`} />
        </span>
      </button>

      <button type="button" onClick={onAbrirCalendario} aria-label="Calendario" className={claseChip}>
        <IconCalendar size={16} className="shrink-0 text-text-accent" aria-hidden="true" />
        Agenda
        {eventosHoy > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-fill-primary px-1 text-[11px] font-medium leading-none text-on-primary">
            {eventosHoy}
          </span>
        )}
      </button>

      {confirmando &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-6"
            onClick={() => !guardando && setConfirmando(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={oculto ? "Volver a aparecer en el mapa" : "Ocultarte del mapa"}
              onClick={(e) => e.stopPropagation()}
              className="flex w-full max-w-sm flex-col items-center gap-3 rounded-card border border-border-accent bg-surface-2 p-5 text-center shadow-2xl"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-border-accent bg-bg-accent text-text-accent">
                {oculto ? <IconMapPin size={28} aria-hidden="true" /> : <IconEyeOff size={28} aria-hidden="true" />}
              </span>
              <h2 className="text-lg font-semibold text-text-accent">
                {oculto ? "¿Volver a aparecer?" : "¿Ocultarte del mapa?"}
              </h2>
              {oculto ? (
                <p className="text-sm text-text-primary">
                  Cuando patines, los demás volverán a verte en el mapa y en «Patinadores activos».
                </p>
              ) : (
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-left text-sm text-text-primary">
                  <li>Los demás no te verán en el mapa ni en «Patinadores activos».</li>
                  <li>Tus rutas y kilómetros se siguen guardando.</li>
                  <li>Si usas SOS, tu emergencia se muestra igual.</li>
                </ul>
              )}
              <button
                type="button"
                onClick={confirmar}
                disabled={guardando}
                className="btn-hero mt-1 w-full rounded-app px-3 py-3 text-sm disabled:opacity-60"
              >
                {guardando ? "Guardando..." : oculto ? "Volver a aparecer" : "Ocultarme"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                disabled={guardando}
                className="text-sm text-text-secondary"
              >
                Cancelar
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
