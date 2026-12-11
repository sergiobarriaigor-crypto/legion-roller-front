"use client";

// Botones del recorrido sobre el mapa en pantalla completa: abajo a la
// izquierda, y se pueden esconder en una pastilla para no tapar el mapa.
import { useState, type ReactNode } from "react";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";

export function PanelMapaAmpliado({ km, children }: { km: number | null; children: ReactNode }) {
  const [abierto, setAbierto] = useState(true);
  const distancia = km === null ? null : km.toFixed(2);

  if (!abierto) {
    return (
      <button
        type="button"
        aria-label="Mostrar botones"
        onClick={() => setAbierto(true)}
        className="absolute bottom-2 left-2 z-[1000] flex h-11 items-center gap-2 rounded-full border-[1.5px] border-border-accent bg-page-bg px-4 text-sm font-semibold text-text-accent shadow-[0_0_12px_rgba(201,154,61,0.55)] active:scale-95"
      >
        <span className="btn-logo btn-logo-patin" style={{ width: 24, height: 24 }} aria-hidden="true" />
        {distancia === null ? "Patinar" : `${distancia} km`}
        <IconChevronUp size={16} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div className="absolute bottom-2 left-2 z-[1000] flex w-44 flex-col gap-2 rounded-card border border-border bg-page-bg/95 p-2">
      <div className="flex items-center justify-between gap-2">
        {distancia === null ? (
          <span className="pl-1 text-xs text-text-secondary">Compartir ubicación</span>
        ) : (
          <p className="pl-1 text-xl font-bold text-text-accent">
            {distancia} <span className="text-xs font-normal text-text-primary">km</span>
          </p>
        )}
        <button
          type="button"
          aria-label="Esconder botones"
          onClick={() => setAbierto(false)}
          className="flex h-8 w-9 shrink-0 items-center justify-center rounded-app border border-border text-text-accent active:scale-95"
        >
          <IconChevronDown size={18} aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}
