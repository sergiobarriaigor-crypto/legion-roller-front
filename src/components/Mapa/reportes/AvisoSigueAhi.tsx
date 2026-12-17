"use client";

// Aviso «¿Sigue ahí?» al acercarte a un reporte. Se cierra solo a los 7 segundos
// sin contar como respuesta, y es más grande con el mapa en pantalla completa.
import { useEffect, useRef, type CSSProperties } from "react";
import { CATEGORIAS, colorDe, svgDe, type Reporte } from "@/lib/reportes";

export const SEGUNDOS_AVISO = 7;

export function AvisoSigueAhi({
  reporte,
  metros,
  grande,
  onResponder,
  onVence,
}: {
  reporte: Reporte;
  metros: number;
  grande: boolean;
  onResponder: (voto: "confirmar" | "ya-no-esta") => void;
  onVence: () => void;
}) {
  const venceRef = useRef(onVence);
  useEffect(() => {
    venceRef.current = onVence;
  });
  useEffect(() => {
    const t = setTimeout(() => venceRef.current(), SEGUNDOS_AVISO * 1000);
    return () => clearTimeout(t);
  }, [reporte.id]);

  const color = colorDe(reporte);
  const bueno = reporte.tipo === "excelente";
  const lado = grande ? 44 : 34;
  return (
    <div
      role="alert"
      className={`relative w-full overflow-hidden border-2 bg-surface-1 shadow-[0_6px_20px_rgba(0,0,0,0.5)] ${
        grande ? "max-w-sm rounded-3xl px-3.5 py-3.5" : "max-w-xs rounded-2xl px-2.5 py-2"
      }`}
      style={{ borderColor: color }}
    >
      <div className="flex items-center gap-2.5">
        <span
          className="rep sin-punta rep-op shrink-0"
          style={{ "--c": color, width: lado, height: lado } as CSSProperties}
          dangerouslySetInnerHTML={{ __html: svgDe(reporte.tipo) }}
        />
        <div className="min-w-0 flex-1 leading-tight">
          <b className={`block text-text-primary ${grande ? "text-[17px]" : "text-[13px]"}`}>
            {CATEGORIAS[reporte.tipo].nombre} a {metros} m
          </b>
          <span className={`block text-text-secondary ${grande ? "text-[14px]" : "text-[11px]"}`}>
            {bueno ? "¿Sigue excelente?" : "¿Sigue ahí?"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onResponder("confirmar")}
          className={`shrink-0 rounded-full bg-text-accent font-extrabold text-black active:scale-95 ${
            grande ? "px-5 py-3 text-[15px]" : "px-3.5 py-2 text-xs"
          }`}
        >
          Sí
        </button>
        <button
          type="button"
          onClick={() => onResponder("ya-no-esta")}
          className={`shrink-0 rounded-full border border-border-accent bg-surface-2 font-bold text-text-primary active:scale-95 ${
            grande ? "px-4 py-3 text-[15px]" : "px-3 py-2 text-xs"
          }`}
        >
          Ya no
        </button>
      </div>
      <span
        aria-hidden="true"
        className="rep-cuenta absolute inset-x-0 bottom-0 h-1 origin-left bg-text-accent"
        style={{ animationDuration: `${SEGUNDOS_AVISO}s` }}
      />
    </div>
  );
}
