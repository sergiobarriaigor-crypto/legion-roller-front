"use client";

// Botones del recorrido sobre el mapa en pantalla completa, abajo a la
// izquierda. Siempre aparece pequeño para no tapar el mapa: antes de empezar es
// el botón «Patinando»; patinando, una pastilla con los km que se abre al tocarla.
import { useState, type ReactNode } from "react";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";

const POSICION = "panel-ampliado absolute bottom-2 left-2 z-[1000] flex flex-col";

export function PanelMapaAmpliado({ km, children }: { km: number | null; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);

  if (km === null) {
    return <div className={`${POSICION} w-32 gap-1.5`}>{children}</div>;
  }

  const distancia = km.toFixed(2);

  if (!abierto) {
    return (
      <button
        type="button"
        aria-label="Mostrar botones"
        onClick={() => setAbierto(true)}
        className="absolute bottom-2 left-2 z-[1000] flex h-11 items-center gap-2 rounded-full border-[1.5px] border-border-accent bg-page-bg/65 backdrop-blur-sm px-4 text-sm font-semibold text-text-accent shadow-[0_0_12px_rgba(201,154,61,0.55)] active:scale-95"
      >
        <span className="btn-logo btn-logo-patin" style={{ width: 24, height: 24 }} aria-hidden="true" />
        {distancia} km
        <IconChevronUp size={16} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div className={`${POSICION} w-36 gap-1.5 rounded-card border-[1.5px] border-border-accent bg-page-bg/65 p-1.5 backdrop-blur-sm`}>
      <div className="flex items-center justify-between gap-2">
        <p className="pl-1 text-base font-bold text-text-accent">
          {distancia} <span className="text-xs font-normal text-text-primary">km</span>
        </p>
        <button
          type="button"
          aria-label="Esconder botones"
          onClick={() => setAbierto(false)}
          className="flex h-7 w-8 shrink-0 items-center justify-center rounded-app border border-border text-text-accent active:scale-95"
        >
          <IconChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}
