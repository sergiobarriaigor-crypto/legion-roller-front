"use client";

// GPS-06 -- botón «Descanso» del panel «Compartir mi ubicación». Va en la
// misma fila que el botón de terminar, que llega como children.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { IconCoffee, IconPlayerPlay } from "@tabler/icons-react";
import { BotonRecorrido } from "./BotonRecorrido";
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

// `vertical`: apilados, con «Descanso» arriba (panel del mapa ampliado).
export function ControlDescanso({ children, vertical }: { children: ReactNode; vertical?: boolean }) {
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
      <div className={vertical ? "flex flex-col-reverse gap-2" : "grid grid-cols-[1fr_1.15fr] gap-2.5"}>
        {children}
        <BotonRecorrido
          variante={desde === null ? "descanso" : "continuar"}
          onClick={() => (desde === null ? iniciarDescanso() : terminarDescanso())}
        >
          {desde === null ? (
            <IconCoffee size={20} aria-hidden="true" />
          ) : (
            <IconPlayerPlay size={20} aria-hidden="true" />
          )}
          {desde === null ? "Descanso" : "Continuar"}
        </BotonRecorrido>
      </div>
    </>
  );
}
