"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconX } from "@tabler/icons-react";
import { META_EPICA_DESDE_KM, MENSAJES_META } from "@/lib/metasDistancia";
import { reproducirSonidoMeta } from "@/lib/sonidoMeta";

// Aviso flotante de celebración al cruzar una meta de distancia: tarjeta con
// el emoji dentro de una rueda de patín que gira, confeti, patines que cruzan
// la pantalla y sonido rock. Las metas desde 100 km son la versión grande
// (borde dorado brillante, más confeti, sonido largo). Se cierra solo o al
// tocarlo.

const COLORES = ["#e7c168", "#ff8a2a", "#ffffff", "#e5484d", "#ffd98a"];

interface Pieza {
  tipo: "papel" | "patin" | "rueda";
  color: string;
  izq: number;
  dx: number;
  rot: number;
  dur: number;
  retraso: number;
  tam: number;
}

function crearPiezas(cantidad: number, epico: boolean): Pieza[] {
  return Array.from({ length: cantidad }, (_, i) => {
    const r = Math.random();
    const tipo: Pieza["tipo"] = r < 0.18 ? "patin" : epico && r < 0.34 ? "rueda" : "papel";
    return {
      tipo,
      color: COLORES[i % COLORES.length],
      izq: Math.random() * 96,
      dx: Math.random() * 120 - 60,
      rot: Math.random() * 900 - 450,
      dur: 2.2 + Math.random() * 1.4,
      retraso: Math.random() * 0.7,
      tam: 18 + Math.random() * 10,
    };
  });
}

export function AvisoMeta({ km, onCerrar }: { km: number; onCerrar: () => void }) {
  const datos = MENSAJES_META[km];
  const epico = km >= META_EPICA_DESDE_KM;
  const [piezas] = useState(() => crearPiezas(epico ? 46 : 20, epico));
  const [patines] = useState(() => Array.from({ length: epico ? 3 : 1 }, (_, i) => i));

  // El callback va en una ref para que un re-render del padre (función nueva
  // en cada render) no repita el sonido ni reinicie el temporizador.
  const onCerrarRef = useRef(onCerrar);
  useEffect(() => {
    onCerrarRef.current = onCerrar;
  });

  useEffect(() => {
    reproducirSonidoMeta(epico);
    const id = window.setTimeout(() => onCerrarRef.current(), epico ? 7000 : 5000);
    return () => window.clearTimeout(id);
  }, [epico]);

  if (!datos) return null;

  // En un portal: así ningún ancestro con transform o recorte afecta al "fixed".
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-live="polite">
      {piezas.map((p, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="meta-confeti"
          style={
            {
              left: `${p.izq}%`,
              animationDuration: `${p.dur}s`,
              animationDelay: `${p.retraso}s`,
              "--dx": `${p.dx}px`,
              "--rot": `${p.rot}deg`,
              ...(p.tipo === "papel"
                ? { width: 8, height: 14, borderRadius: 2, background: p.color }
                : { fontSize: p.tam, lineHeight: 1 }),
            } as unknown as React.CSSProperties
          }
        >
          {p.tipo === "patin" && "🛼"}
          {p.tipo === "rueda" && (
            <svg width="18" height="18" viewBox="0 0 18 18">
              <circle cx="9" cy="9" r="8" fill="#e7c168" stroke="#7a5a14" strokeWidth="1" />
              <circle cx="9" cy="9" r="3" fill="#0a101c" />
              <path d="M9 1v16M1 9h16" stroke="#7a5a14" strokeWidth="1" />
            </svg>
          )}
        </span>
      ))}

      {patines.map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className="meta-patin"
          style={{ top: `${44 + 250 + i * 70}px`, animationDelay: `${0.25 + i * 0.45}s` }}
        >
          🛼
        </span>
      ))}

      <button
        type="button"
        onClick={onCerrar}
        aria-label={`Meta de ${km} kilómetros lograda. Cerrar aviso`}
        className={`meta-entrada pointer-events-auto absolute inset-x-3 mx-auto flex max-w-md items-center gap-3 rounded-[20px] border bg-surface-2 py-3.5 pl-3 pr-7 text-left shadow-2xl ${
          epico ? "border-2 border-fill-primary" : "border-fill-primary/50"
        }`}
        style={{
          top: "max(44px, calc(env(safe-area-inset-top) + 12px))",
          boxShadow: epico
            ? "0 0 0 3px rgba(201,154,61,0.18), 0 0 36px rgba(201,154,61,0.45), 0 12px 34px rgba(0,0,0,0.6)"
            : undefined,
        }}
      >
        <span className="relative flex h-[62px] w-[62px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className={`meta-rueda absolute inset-0 h-full w-full text-fill-primary ${epico ? "meta-rueda-epica" : ""}`}
          >
            <circle cx="32" cy="32" r="29" fill="#0a101c" stroke="currentColor" strokeWidth="2.5" strokeDasharray="6 4" />
            <circle cx="32" cy="32" r="23" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" />
          </svg>
          <span className="relative text-[32px] leading-none">{datos.emoji}</span>
        </span>
        <span className="min-w-0">
          <span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-text-accent">
            ¡Meta de {km} km lograda!
          </span>
          <span className="block text-sm font-semibold leading-snug text-text-primary">{datos.mensaje}</span>
        </span>
        <IconX size={16} aria-hidden="true" className="absolute right-2.5 top-2 text-text-muted" />
      </button>
    </div>,
    document.body,
  );
}
