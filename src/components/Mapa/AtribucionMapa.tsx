"use client";

// Créditos del mapa Estándar y Satélite en un circulito ⓘ: al tocarlo se abre el
// texto (la licencia de OpenStreetMap lo exige) y se cierra solo. Es un elemento
// propio de la pantalla: NO toca el control de Leaflet (solo se oculta con CSS en
// atribucion.css), así que no interviene en el mapa Roller ni en el 3D.
import { useEffect, useState } from "react";
import { IconInfoCircle } from "@tabler/icons-react";

const SEGUNDOS_ABIERTO = 8;

export function AtribucionMapa({ html, ampliado }: { html: string; ampliado: boolean }) {
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    if (!abierta) return;
    const t = setTimeout(() => setAbierta(false), SEGUNDOS_ABIERTO * 1000);
    return () => clearTimeout(t);
  }, [abierta]);

  // En pantalla completa se baja un poco para no quedar pegado al borde del sistema.
  const arriba = ampliado ? "top-[calc(0.75rem+env(safe-area-inset-top))]" : "top-2";

  return (
    <div className={`absolute right-2 ${arriba} z-[998] flex flex-col items-end gap-1.5`}>
      <button
        type="button"
        aria-label="Créditos del mapa"
        aria-expanded={abierta}
        onClick={() => setAbierta((v) => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 transition active:scale-90"
        style={{ background: "rgba(15, 24, 36, 0.6)", color: "#e7c168" }}
      >
        <IconInfoCircle size={18} />
      </button>
      {abierta && (
        <div
          role="status"
          className="atribucion-propia max-w-[min(70vw,16rem)] rounded-lg px-2.5 py-1.5 text-right text-[11px] leading-snug"
          style={{ background: "rgba(15, 24, 36, 0.85)", color: "rgba(242, 234, 216, 0.9)" }}
          // Texto fijo escrito en este mismo proyecto (CAPAS_MAPA), no viene de afuera.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </div>
  );
}
