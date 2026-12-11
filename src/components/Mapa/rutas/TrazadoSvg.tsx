"use client";

// Dibuja un trazado sin mapa de fondo (liviano y sin dependencias). `ocultos` son
// los tramos que no se publican: se ven en gris y punteados.
import type { PuntoRuta } from "@/lib/rutasComunidad";

const ANCHO = 300;
const ALTO = 150;
const MARGEN = 14;

export function TrazadoSvg({
  visible,
  ocultos = [],
  color = "#e6b85c",
  className = "",
}: {
  visible: PuntoRuta[];
  ocultos?: PuntoRuta[][];
  color?: string;
  className?: string;
}) {
  const todos = [...visible, ...ocultos.flat()];
  if (todos.length < 2) return null;
  let s = 90;
  let n = -90;
  let o = 180;
  let e = -180;
  for (const [lat, lon] of todos) {
    s = Math.min(s, lat);
    n = Math.max(n, lat);
    o = Math.min(o, lon);
    e = Math.max(e, lon);
  }
  // A esta latitud un grado de longitud mide menos que uno de latitud.
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const anchoGeo = Math.max((e - o) * k, 1e-6);
  const altoGeo = Math.max(n - s, 1e-6);
  const escala = Math.min((ANCHO - 2 * MARGEN) / anchoGeo, (ALTO - 2 * MARGEN) / altoGeo);
  const x0 = (ANCHO - anchoGeo * escala) / 2;
  const y0 = (ALTO - altoGeo * escala) / 2;
  const proyectar = ([lat, lon]: PuntoRuta) => `${(x0 + (lon - o) * k * escala).toFixed(1)},${(y0 + (n - lat) * escala).toFixed(1)}`;
  const linea = (pts: PuntoRuta[]) => pts.map(proyectar).join(" ");
  const primero = visible[0];
  const ultimo = visible[visible.length - 1];

  return (
    <svg
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      role="img"
      aria-label="Vista previa del trazado"
      className={`w-full rounded-xl border border-border-accent bg-surface-2 ${className}`}
    >
      {ocultos.map((tramo, i) =>
        tramo.length > 1 ? (
          <polyline
            key={i}
            points={linea(tramo)}
            fill="none"
            stroke="#8a8a8a"
            strokeWidth="3"
            strokeDasharray="2 5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null,
      )}
      {visible.length > 1 && (
        <polyline points={linea(visible)} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {primero && <circle cx={proyectar(primero).split(",")[0]} cy={proyectar(primero).split(",")[1]} r="5" fill="#5dcaa5" stroke="#171008" strokeWidth="1.5" />}
      {ultimo && <circle cx={proyectar(ultimo).split(",")[0]} cy={proyectar(ultimo).split(",")[1]} r="5" fill="#e24b4a" stroke="#171008" strokeWidth="1.5" />}
    </svg>
  );
}
