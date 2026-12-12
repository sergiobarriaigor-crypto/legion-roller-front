"use client";

import { useLayoutEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { IconAlertTriangle, IconCircleCheck, IconCube3dSphere, IconMovie, IconX } from "@tabler/icons-react";
import {
  cerrarResultadoVideoGlobal,
  ocultarAvisoVideoListo,
  pedirAbrirResultadoVideo,
  useTrabajoVideo,
} from "@/lib/videoRecorridoTrabajo";
import {
  cerrarResultadoFlyoverGlobal,
  flyoverEnCurso,
  ocultarAvisoFlyoverListo,
  pedirAbrirResultadoFlyover,
  useTrabajoFlyover,
} from "@/lib/flyoverTrabajo";

// La ventana de compartir es pesada (mapas, canvas, música): se carga solo si
// hace falta abrirla desde acá, igual que BottomNav hace con Mis rutas.
const CompartirRecorridoModal = dynamic(
  () => import("@/components/Mapa/CompartirRecorridoModal").then((m) => m.CompartirRecorridoModal),
  { ssr: false },
);

// Cinta de avance: el botón redondo del Mapa sobresale del menú y taparía el medio de
// la cinta, así que parte justo donde termina ese botón y llega al borde derecho. La
// posición se mide en pantalla (con o sin «Admin» el botón cambia de lugar).
function CintaAvance({
  etiqueta,
  porcentaje,
  descripcion,
  icono,
  onClick,
}: {
  etiqueta: string;
  porcentaje: number;
  descripcion: string;
  icono: React.ReactNode;
  onClick: () => void;
}) {
  const cintaRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    function acomodar() {
      const cinta = cintaRef.current;
      const boton = document.querySelector("[data-boton-mapa]");
      const contenedor = cinta?.parentElement;
      if (!cinta || !contenedor) return;
      if (!boton) {
        cinta.style.marginLeft = "";
        return;
      }
      const izquierda = boton.getBoundingClientRect().right - contenedor.getBoundingClientRect().left + 6;
      cinta.style.marginLeft = `${Math.max(8, Math.round(izquierda))}px`;
    }
    acomodar();
    window.addEventListener("resize", acomodar);
    return () => window.removeEventListener("resize", acomodar);
  }, []);

  return (
    <button
      ref={cintaRef}
      type="button"
      onClick={onClick}
      aria-label={`${descripcion}, ${porcentaje} por ciento. Toca para ver`}
      className="ml-2 mr-2 mb-1 flex shrink-0 items-center gap-2 rounded-app border border-border-accent bg-surface-2 px-2.5 py-1.5 text-left"
    >
      {icono}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between text-[11px] text-text-primary">
          <span>{etiqueta}</span>
          <span className="text-text-accent">{porcentaje} %</span>
        </span>
        <span className="h-1.5 overflow-hidden rounded-full bg-surface-1">
          <span className="block h-1.5 rounded-full bg-fill-primary" style={{ width: `${porcentaje}%` }} />
        </span>
      </span>
    </button>
  );
}

function AvisoTerminado({
  listo,
  titulo,
  tituloError,
  subtituloListo,
  onVer,
  onCerrar,
}: {
  listo: boolean;
  titulo: string;
  tituloError: string;
  subtituloListo: string;
  onVer: () => void;
  onCerrar: () => void;
}) {
  return (
    <div className="flex w-full items-center gap-2 rounded-app border border-border-accent bg-surface-2 px-3 py-2 shadow-lg">
      {listo ? (
        <IconCircleCheck size={22} className="shrink-0 text-text-accent" />
      ) : (
        <IconAlertTriangle size={22} className="shrink-0 text-fill-warning" />
      )}
      <span className="min-w-0 flex-1 text-xs leading-snug text-text-primary">
        {listo ? titulo : tituloError}
        <span className="block text-[11px] text-text-secondary">
          {listo ? subtituloListo : "Toca Ver para intentarlo de nuevo"}
        </span>
      </span>
      <button type="button" onClick={onVer} className="btn-hero rounded-app px-3 py-1.5 text-xs">
        Ver
      </button>
      <button type="button" onClick={onCerrar} aria-label="Cerrar aviso" className="shrink-0 p-1 text-text-secondary">
        <IconX size={16} />
      </button>
    </div>
  );
}

// Cinta con el avance del video del recorrido y aviso de «video listo»: viven en
// el layout de la app, así se ven en cualquier pantalla mientras el video se
// genera en segundo plano (ver videoRecorridoTrabajo.ts y flyoverTrabajo.ts).
export function CintaVideoRecorrido({ ocultarCinta = false }: { ocultarCinta?: boolean }) {
  const trabajo = useTrabajoVideo();
  const flyover = useTrabajoFlyover();

  const mostrarCinta = !ocultarCinta && !trabajo.modalVisible && trabajo.estado === "generando";
  const mostrarAviso =
    !trabajo.modalVisible && trabajo.avisoListo && (trabajo.estado === "listo" || trabajo.estado === "error");
  const mostrarVentana = trabajo.abrirGlobal && trabajo.contexto !== null;

  const estadoFlyover = flyover.estadoFlyover?.estado;
  const mostrarCinta3d = !ocultarCinta && !flyover.modalVisible && flyoverEnCurso(flyover);
  const mostrarAviso3d =
    !flyover.modalVisible && flyover.avisoListo && (estadoFlyover === "listo" || estadoFlyover === "error");
  const mostrarVentana3d = flyover.abrirGlobal && flyover.contexto !== null;

  return (
    <>
      {mostrarCinta && (
        <CintaAvance
          etiqueta="Video"
          porcentaje={trabajo.porcentaje}
          descripcion="Generando tu video"
          icono={<IconMovie size={18} className="shrink-0 text-text-accent" />}
          onClick={pedirAbrirResultadoVideo}
        />
      )}
      {mostrarCinta3d && (
        <CintaAvance
          etiqueta="Video 3D"
          porcentaje={flyover.porcentaje}
          descripcion="Generando tu video 3D"
          icono={<IconCube3dSphere size={18} className="shrink-0 text-text-accent" />}
          onClick={pedirAbrirResultadoFlyover}
        />
      )}

      {(mostrarAviso || mostrarAviso3d) &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-0 z-[70] mx-auto flex w-full max-w-md flex-col gap-2 px-3"
            style={{ top: "max(8px, env(safe-area-inset-top))" }}
          >
            {mostrarAviso && (
              <AvisoTerminado
                listo={trabajo.estado === "listo"}
                titulo="Tu video está listo"
                tituloError="No se pudo generar el video"
                subtituloListo="Toca Ver para compartirlo"
                onVer={pedirAbrirResultadoVideo}
                onCerrar={ocultarAvisoVideoListo}
              />
            )}
            {mostrarAviso3d && (
              <AvisoTerminado
                listo={estadoFlyover === "listo"}
                titulo="Tu video 3D está listo"
                tituloError="No se pudo generar el video 3D"
                subtituloListo="Toca Ver para compartirlo"
                onVer={pedirAbrirResultadoFlyover}
                onCerrar={ocultarAvisoFlyoverListo}
              />
            )}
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
      {mostrarVentana3d && flyover.contexto && (
        <CompartirRecorridoModal
          token={flyover.contexto.token}
          recorridoId={flyover.contexto.recorridoId}
          datos={flyover.contexto.datos}
          distanciaMaximaPreviaKm={flyover.contexto.distanciaMaximaPreviaKm}
          tabInicial="video3d"
          onClose={cerrarResultadoFlyoverGlobal}
        />
      )}
    </>
  );
}
