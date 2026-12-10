"use client";

// GPS-06 -- botón «Descanso» del panel «Compartir mi ubicación». Va en la
// misma fila que el botón de terminar, que llega como children.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  iniciarDescanso,
  obtenerEstadoDescanso,
  suscribirDescanso,
  terminarDescanso,
} from "@/lib/descanso";

function formatearDuracion(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const horas = Math.floor(total / 3600);
  const minutos = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const segundos = String(total % 60).padStart(2, "0");
  return horas > 0 ? `${horas}:${minutos}:${segundos}` : `${minutos}:${segundos}`;
}

// Se calcula con la hora de inicio, no contando: un teléfono que frena los
// temporizadores en segundo plano igual muestra la duración exacta.
function TiempoEnDescanso({ desde }: { desde: number }) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, []);
  return (
    <p className="text-center text-xs text-text-secondary">
      En descanso · {formatearDuracion(ahora - desde)}
    </p>
  );
}

export function ControlDescanso({ children }: { children: ReactNode }) {
  const { desde, reanudadoEn } = useSyncExternalStore(
    suscribirDescanso,
    obtenerEstadoDescanso,
    obtenerEstadoDescanso,
  );

  return (
    <>
      {desde !== null && <TiempoEnDescanso key={desde} desde={desde} />}
      {desde === null && reanudadoEn !== null && (
        <p className="text-center text-xs text-text-secondary">
          Reanudado a las{" "}
          {new Date(reanudadoEn).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => (desde === null ? iniciarDescanso() : terminarDescanso())}
          className="card rounded-app px-4 py-2 text-sm text-text-accent"
        >
          {desde === null ? "Descanso" : "Continuar patinando"}
        </button>
        {children}
      </div>
    </>
  );
}
