"use client";

import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { IconAlertTriangle, IconCircleCheck, IconMovie, IconX } from "@tabler/icons-react";
import {
  cerrarResultadoVideoGlobal,
  ocultarAvisoVideoListo,
  pedirAbrirResultadoVideo,
  useTrabajoVideo,
} from "@/lib/videoRecorridoTrabajo";

// La ventana de compartir es pesada (mapas, canvas, música): se carga solo si
// hace falta abrirla desde acá, igual que BottomNav hace con Mis rutas.
const CompartirRecorridoModal = dynamic(
  () => import("@/components/Mapa/CompartirRecorridoModal").then((m) => m.CompartirRecorridoModal),
  { ssr: false },
);

// Cinta con el avance del video del recorrido y aviso de «video listo»: viven en
// el layout de la app, así se ven en cualquier pantalla mientras el video se
// genera en segundo plano (ver videoRecorridoTrabajo.ts).
export function CintaVideoRecorrido({ ocultarCinta = false }: { ocultarCinta?: boolean }) {
  const trabajo = useTrabajoVideo();
  const ventanaCerrada = !trabajo.modalVisible;

  const mostrarCinta = !ocultarCinta && ventanaCerrada && trabajo.estado === "generando";
  const mostrarAviso =
    ventanaCerrada && trabajo.avisoListo && (trabajo.estado === "listo" || trabajo.estado === "error");
  const mostrarVentana = trabajo.abrirGlobal && trabajo.contexto !== null;

  return (
    <>
      {mostrarCinta && (
        <button
          type="button"
          onClick={pedirAbrirResultadoVideo}
          aria-label={`Generando tu video, ${trabajo.porcentaje} por ciento. Toca para ver`}
          className="mx-2 mb-1 flex shrink-0 items-center gap-2 rounded-app border border-border-accent bg-surface-2 px-3 py-2 text-left"
        >
          <IconMovie size={18} className="shrink-0 text-text-accent" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-baseline justify-between text-[11px] text-text-primary">
              <span>Generando tu video</span>
              <span className="text-text-accent">{trabajo.porcentaje} %</span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-surface-1">
              <span className="block h-1.5 rounded-full bg-fill-primary" style={{ width: `${trabajo.porcentaje}%` }} />
            </span>
          </span>
        </button>
      )}

      {mostrarAviso &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-0 z-[70] mx-auto flex w-full max-w-md justify-center px-3"
            style={{ top: "max(8px, env(safe-area-inset-top))" }}
          >
            <div className="flex w-full items-center gap-2 rounded-app border border-border-accent bg-surface-2 px-3 py-2 shadow-lg">
              {trabajo.estado === "listo" ? (
                <IconCircleCheck size={22} className="shrink-0 text-text-accent" />
              ) : (
                <IconAlertTriangle size={22} className="shrink-0 text-fill-warning" />
              )}
              <span className="min-w-0 flex-1 text-xs leading-snug text-text-primary">
                {trabajo.estado === "listo" ? "Tu video está listo" : "No se pudo generar el video"}
                <span className="block text-[11px] text-text-secondary">
                  {trabajo.estado === "listo" ? "Toca Ver para compartirlo" : "Toca Ver para intentarlo de nuevo"}
                </span>
              </span>
              <button
                type="button"
                onClick={pedirAbrirResultadoVideo}
                className="btn-hero rounded-app px-3 py-1.5 text-xs"
              >
                Ver
              </button>
              <button
                type="button"
                onClick={ocultarAvisoVideoListo}
                aria-label="Cerrar aviso"
                className="shrink-0 p-1 text-text-secondary"
              >
                <IconX size={16} />
              </button>
            </div>
          </div>,
          document.body,
        )}

      {mostrarVentana && trabajo.contexto && (
        <CompartirRecorridoModal
          token={trabajo.contexto.token}
          recorridoId={trabajo.contexto.recorridoId}
          datos={trabajo.contexto.datos}
          distanciaMaximaPreviaKm={trabajo.contexto.distanciaMaximaPreviaKm}
          tabInicial="video"
          onClose={cerrarResultadoVideoGlobal}
        />
      )}
    </>
  );
}
