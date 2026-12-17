"use client";

// Botón «Reportar» y bandeja en arco al alcance del pulgar: se toca un ícono y
// el reporte sale en el lugar donde estás. Los íconos son las mismas burbujas
// (color, borde y dibujo) que los reportes ya puestos en el mapa.
import { IconX } from "@tabler/icons-react";
import { CATEGORIAS, colorDe, svgDe, type Gravedad, type TipoReporte } from "@/lib/reportes";

// Gravedad con la que sale un reporte de un toque. «Con detalle» permite cambiarla.
export const GRAVEDAD_RAPIDA: Record<TipoReporte, Gravedad | undefined> = {
  bache: "peligro",
  mojado: "cuidado",
  piedras: "cuidado",
  obstaculo: "cuidado",
  obra: "cuidado",
  rejilla: "leve",
  desnivel: "cuidado",
  excelente: undefined,
};

// Una sola palabra y angosta, para que los nombres vecinos del arco no se pisen.
const NOMBRE_CORTO: Record<TipoReporte, string> = {
  bache: "Bache",
  mojado: "Mojado",
  piedras: "Piedras",
  obstaculo: "Obstáculo",
  obra: "Trabajos",
  rejilla: "Rejilla",
  desnivel: "Desnivel",
  excelente: "Excelente",
};

// «sube»: px que se alejan del botón los íconos alternos del anillo exterior (solo
// con nombres, en pantalla completa), para que el nombre de uno no toque al vecino.
const ANILLOS: { tipos: TipoReporte[]; angulos: number[]; sube?: number[] }[] = [
  { tipos: ["bache", "mojado", "piedras"], angulos: [190, 230, 270] },
  { tipos: ["obstaculo", "obra", "rejilla", "desnivel", "excelente"], angulos: [190, 210, 230, 250, 270], sube: [0, 30, 0, 30, 0] },
];

const MEDIDAS = {
  // tamaño del ícono y radio de cada anillo, en px. En pantalla completa cada
  // nombre cuelga bajo su ícono: los radios dejan aire entre ese nombre y el
  // ícono vecino aunque la letra del teléfono sea más ancha.
  grande: { tam: 46, radios: [126, 225] },
  chico: { tam: 36, radios: [72, 124] },
};

export function BandejaReportar({
  abierta,
  ampliado,
  ocupado,
  cargando,
  onAlternar,
  onElegir,
}: {
  abierta: boolean;
  ampliado: boolean;
  ocupado: boolean;
  cargando: boolean;
  onAlternar: () => void;
  onElegir: (tipo: TipoReporte) => void;
}) {
  const { tam, radios } = ampliado ? MEDIDAS.grande : MEDIDAS.chico;
  return (
    <div
      className={`absolute right-14 z-[998] h-[46px] w-[46px] ${ampliado ? "bottom-14" : "bottom-11"}`}
      data-no-swipe
    >
      {abierta && (
        <div className="absolute left-[23px] top-[23px] h-0 w-0">
          {ANILLOS.map((anillo, n) =>
            anillo.tipos.map((tipo, i) => {
              const ang = (anillo.angulos[i] * Math.PI) / 180;
              const radio = radios[n] + (ampliado ? (anillo.sube?.[i] ?? 0) : 0);
              const x = radio * Math.cos(ang);
              const y = radio * Math.sin(ang);
              return (
                <div key={tipo}>
                  <button
                    type="button"
                    disabled={ocupado}
                    aria-label={`Reportar: ${CATEGORIAS[tipo].nombre}`}
                    onClick={() => onElegir(tipo)}
                    className="rep sin-punta rep-op absolute transition active:scale-90"
                    style={
                      {
                        // .rep fija position: relative; aquí tiene que ser absoluta.
                        position: "absolute",
                        "--c": colorDe({ tipo, gravedad: GRAVEDAD_RAPIDA[tipo] ?? null }),
                        left: x - tam / 2,
                        top: y - tam / 2,
                        width: tam,
                        height: tam,
                      } as React.CSSProperties
                    }
                    dangerouslySetInnerHTML={{ __html: svgDe(tipo) }}
                  />
                  {ampliado && (
                    <span
                      className="pointer-events-none absolute w-16 text-center text-[10px] font-bold leading-none text-white [text-shadow:0_1px_3px_#000,0_0_6px_#000]"
                      style={{ left: x - 32, top: y + tam / 2 + 4 }}
                    >
                      {NOMBRE_CORTO[tipo]}
                    </span>
                  )}
                </div>
              );
            }),
          )}
        </div>
      )}
      <button
        type="button"
        disabled={ocupado}
        aria-label={abierta ? "Cerrar los reportes" : "Reportar"}
        aria-expanded={abierta}
        onClick={onAlternar}
        className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-all disabled:opacity-70 ${
          abierta
            ? "h-9 w-9 border-2 border-text-accent bg-surface-1 text-text-accent"
            : "h-[46px] w-[46px] bg-text-accent text-black shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
        }`}
      >
        {abierta ? (
          <IconX size={18} stroke={2.6} />
        ) : cargando ? (
          <span className="text-[10px] font-extrabold">…</span>
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
            <path d="M12 4v10" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <circle cx="12" cy="19" r="2" fill="currentColor" />
          </svg>
        )}
      </button>
    </div>
  );
}
