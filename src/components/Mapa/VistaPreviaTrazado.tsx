"use client";

import { useMemo } from "react";

// Dibujo liviano del recorrido (sin mapa ni teselas) para el fondo de la
// pestaña «Video» de Compartir recorrido: se ve al instante, sin descargar
// nada. Con `progreso` (0 a 100) pinta en dorado la parte ya «generada».

const ANCHO = 200;
const ALTO = 300;
const MARGEN = 24;
const MAX_PUNTOS = 220;

interface Punto {
  lat: number;
  lon: number;
}

export function VistaPreviaTrazado({ puntos, progreso }: { puntos: Punto[]; progreso?: number }) {
  const trazado = useMemo(() => {
    if (puntos.length < 2) return null;
    const paso = Math.max(1, Math.ceil(puntos.length / MAX_PUNTOS));
    const muestra: Punto[] = [];
    for (let i = 0; i < puntos.length; i += paso) muestra.push(puntos[i]);
    const ultimo = puntos[puntos.length - 1];
    if (muestra[muestra.length - 1] !== ultimo) muestra.push(ultimo);

    const latMedia = muestra.reduce((suma, p) => suma + p.lat, 0) / muestra.length;
    const k = Math.cos((latMedia * Math.PI) / 180);
    const xs = muestra.map((p) => p.lon * k);
    const ys = muestra.map((p) => -p.lat);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const ancho = maxX - minX || 1e-9;
    const alto = maxY - minY || 1e-9;
    const escala = Math.min((ANCHO - 2 * MARGEN) / ancho, (ALTO - 2 * MARGEN) / alto);
    const desdeX = (ANCHO - ancho * escala) / 2;
    const desdeY = (ALTO - alto * escala) / 2;
    const xy = muestra.map((_, i) => [desdeX + (xs[i] - minX) * escala, desdeY + (ys[i] - minY) * escala] as const);
    const d = xy.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    return { d, inicio: xy[0], fin: xy[xy.length - 1] };
  }, [puntos]);

  if (!trazado) return null;

  const generando = progreso !== undefined;
  const avance = generando ? Math.max(0, Math.min(100, progreso)) : 100;

  return (
    <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="h-full w-full" aria-hidden="true">
      <path
        d={trazado.d}
        fill="none"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={generando ? "text-text-muted opacity-50" : "text-text-accent"}
      />
      {generando && (
        <path
          d={trazado.d}
          pathLength={100}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${avance} 100`}
          className="text-text-accent"
        />
      )}
      <circle cx={trazado.inicio[0]} cy={trazado.inicio[1]} r={5} fill="currentColor" className="text-text-primary" />
      <circle cx={trazado.fin[0]} cy={trazado.fin[1]} r={5} fill="currentColor" className="text-text-accent" />
    </svg>
  );
}
