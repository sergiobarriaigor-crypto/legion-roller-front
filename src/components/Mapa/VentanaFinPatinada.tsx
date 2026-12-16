"use client";

import { createPortal } from "react-dom";
import { IconShare, IconX } from "@tabler/icons-react";
import { formatearDuracionSeg } from "@/lib/duracion";

export interface ResumenFinPatinada {
  distanciaKm: number;
  duracionSeg: number;
  velocidadMaxima: number;
  // Sin mapa no hay nada que compartir: solo el resumen y "Aceptar".
  mapeado: boolean;
  // null cuando no quedó guardado el detalle (cupo de Mis rutas lleno): no hay
  // recorrido que compartir.
  recorridoId: number | null;
}

// Ventana flotante al terminar una patinada. No se cierra tocando
// afuera: recién terminado, un toque sin querer se llevaría el resumen.
export function VentanaFinPatinada({
  resumen,
  onCompartir,
  onCerrar,
}: {
  resumen: ResumenFinPatinada;
  onCompartir: (recorridoId: number) => void;
  onCerrar: () => void;
}) {
  const { distanciaKm, duracionSeg, velocidadMaxima, mapeado, recorridoId } = resumen;

  // En un portal: así ningún ancestro con transform o recorte afecta al "fixed".
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Patinada guardada"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-card border border-border-accent bg-surface-2 p-5 text-center shadow-2xl"
      >
        {mapeado && (
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar resumen"
            className="absolute right-2 top-2 p-1 text-text-secondary"
          >
            <IconX size={18} />
          </button>
        )}

        <div>
          <h2 className="text-lg font-semibold text-text-accent">¡Patinada guardada!</h2>
          {!mapeado ? (
            <p className="text-xs text-text-secondary">Sin mapa · quedó en tu historial</p>
          ) : (
            recorridoId !== null && <p className="text-xs text-text-secondary">Quedó en Mis rutas</p>
          )}
        </div>

        <div>
          <p className="text-4xl font-bold text-text-primary">
            {distanciaKm.toFixed(2)} <span className="text-sm font-normal text-text-secondary">km</span>
          </p>
          <p className="text-xs text-text-secondary">Distancia del recorrido</p>
        </div>

        <div className="flex w-full gap-2">
          <div className="flex-1 rounded-app bg-surface-1 px-1 py-2.5">
            <p className="text-lg font-semibold text-text-primary">{formatearDuracionSeg(duracionSeg)}</p>
            <p className="text-[11px] text-text-secondary">Tiempo total</p>
          </div>
          <div className="flex-1 rounded-app bg-surface-1 px-1 py-2.5">
            <p className="text-lg font-semibold text-text-primary">{Math.round(velocidadMaxima)} km/h</p>
            <p className="text-[11px] text-text-secondary">Velocidad máxima</p>
          </div>
        </div>

        {!mapeado ? (
          <button type="button" onClick={onCerrar} className="btn-hero w-full rounded-app px-3 py-3 text-sm">
            Aceptar
          </button>
        ) : (
          <>
            {recorridoId !== null ? (
              <button
                type="button"
                onClick={() => onCompartir(recorridoId)}
                className="btn-hero flex w-full items-center justify-center gap-2 rounded-app px-3 py-3 text-sm"
              >
                <IconShare size={18} aria-hidden="true" />
                Compartir
              </button>
            ) : (
              <p className="text-xs text-fill-warning">
                No se guardó el mapa de esta ruta: ya tienes el máximo de 10 en Mis rutas.
              </p>
            )}

            <button type="button" onClick={onCerrar} className="text-sm text-text-secondary">
              {recorridoId !== null ? "Ahora no" : "Cerrar"}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
