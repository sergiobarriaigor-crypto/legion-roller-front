"use client";

// Avisos al terminar un recorrido, sobre cualquier pestaña (ver lib/finRecorrido).
import { useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { AvisoMeta } from "@/components/Mapa/AvisoMeta";
import { VentanaFinPatinada } from "@/components/Mapa/VentanaFinPatinada";
import { useSession } from "@/context/SessionContext";
import { cerrarError, cerrarMeta, cerrarResumen, useFinRecorrido } from "@/lib/finRecorrido";

// Usa el mapa (Leaflet), que solo puede cargarse en el navegador.
const MisRutasPanel = dynamic(() => import("@/components/Mapa/MisRutasPanel").then((m) => m.MisRutasPanel), {
  ssr: false,
});

export function AvisosFinRecorrido() {
  const { sesion } = useSession();
  const { miembroId, resumen, error, meta } = useFinRecorrido();
  const [compartir, setCompartir] = useState<number | null>(null);

  if (!sesion) return null;
  const esMio = miembroId === sesion.id;

  return (
    <>
      {esMio && meta !== null && <AvisoMeta km={meta} onCerrar={cerrarMeta} />}
      {esMio && resumen && (
        <VentanaFinPatinada
          resumen={resumen}
          onCerrar={cerrarResumen}
          onCompartir={(recorridoId) => {
            cerrarResumen();
            setCompartir(recorridoId);
          }}
        />
      )}
      {esMio &&
        error &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-6">
            <div
              role="alertdialog"
              aria-label="No se guardó el recorrido"
              className="flex w-full max-w-sm flex-col items-center gap-3 rounded-card border border-border-accent bg-surface-2 p-5 text-center shadow-2xl"
            >
              <h2 className="text-lg font-semibold text-text-accent">No se guardó tu recorrido</h2>
              <p className="text-sm text-text-primary">{error}</p>
              <button type="button" onClick={cerrarError} className="btn-hero w-full rounded-app px-3 py-3 text-sm">
                Aceptar
              </button>
            </div>
          </div>,
          document.body,
        )}
      {compartir !== null && (
        <MisRutasPanel token={sesion.token} compartirRecorridoId={compartir} onClose={() => setCompartir(null)} />
      )}
    </>
  );
}
