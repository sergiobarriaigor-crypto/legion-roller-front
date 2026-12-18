"use client";

import { useState } from "react";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import { COLORES, seccionesLeyenda, type Simbolo, type VistaRoller } from "@/lib/mapaRoller/estilo";
import type { FiltroReportes } from "@/lib/reportes";

// Qué reportes (gotas) se ven en el mapa: se elige en la tarjeta del botón ☰.
export const FILTROS_REPORTES: { valor: FiltroReportes; nombre: string }[] = [
  { valor: "todo", nombre: "Todo" },
  { valor: "cuidado", nombre: "Precauciones" },
  { valor: "bueno", nombre: "Buen pavimento" },
];

export const VISTAS: { valor: VistaRoller; nombre: string }[] = [
  { valor: "vias", nombre: "Tipo de vía" },
  { valor: "pavimento", nombre: "Pavimento" },
];

// Mismo aspecto que la hoja «Filtrar rutas» (PanelRutasComunidad).
const TITULO = "pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";

// Leyenda del Modo Roller: explica cada línea y punto del mapa y deja ocultar los que
// no interesan. Solo eso: qué reportes ver se elige en el ☰ (MenuMapaRoller).
export function PanelRoller({
  vista,
  ocultas,
  onOcultas,
  leyendaAbierta,
  onLeyenda,
}: {
  vista: VistaRoller;
  ocultas: ReadonlySet<Simbolo>;
  onOcultas: (ocultas: ReadonlySet<Simbolo>) => void;
  leyendaAbierta: boolean;
  onLeyenda: (abierta: boolean) => void;
}) {
  const [verInfo, setVerInfo] = useState(false);

  function alternar(k: Simbolo) {
    const nuevas = new Set(ocultas);
    if (!nuevas.delete(k)) nuevas.add(k);
    onOcultas(nuevas);
  }

  if (!leyendaAbierta) return null;
  return (
    <Hoja titulo="Leyenda" onCerrar={() => onLeyenda(false)}>
      <div className="flex items-center gap-1.5">
        <h2 className="text-base font-bold text-text-primary">Leyenda</h2>
        <button
          type="button"
          aria-label="Más información de la leyenda"
          aria-expanded={verInfo}
          onClick={() => setVerInfo((v) => !v)}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-border-accent text-xs text-text-accent"
        >
          i
        </button>
      </div>
      {verInfo && (
        <p className="mt-1.5 text-[11px] leading-snug text-text-secondary">
          Las gotas son reportes; con borde punteado, sin confirmar. Orientativo: no indica que una vía sea segura ni apta
          para patinar. Si un dato no existe en OpenStreetMap se muestra como <b>sin dato</b>, nunca se supone. Los
          obstáculos son solo los que alguien registró: que no aparezcan no significa que no existan. Toca una vía para ver
          lo que se sabe de ella.
        </p>
      )}
      {seccionesLeyenda(vista).map((s) => (
        <div key={s.titulo}>
          <h3 className={TITULO}>
            {s.titulo} <span className="font-normal normal-case tracking-normal">· toca para ocultar</span>
          </h3>
          <ul>
            {s.entradas.map(([k, def]) => {
              const activa = !ocultas.has(k);
              return (
                <li key={k} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activa}
                    onClick={() => alternar(k)}
                    className={`flex min-h-11 w-full items-center gap-3 px-1 py-2 text-left text-[13px] text-text-primary transition active:bg-surface-2 ${activa ? "" : "opacity-45"}`}
                  >
                    <span className="flex w-8 shrink-0 justify-center">
                      {def.punto ? (
                        <span
                          className="h-3.5 w-3.5 rounded-full border-2"
                          style={{ background: COLORES[k], borderColor: COLORES.borde }}
                        />
                      ) : (
                        <span
                          className="w-7 border-t-[5px]"
                          style={{
                            borderTopColor: COLORES[k],
                            borderTopStyle: def.guion ? (k.startsWith("ado") ? "dotted" : "dashed") : "solid",
                          }}
                        />
                      )}
                    </span>
                    <span className="flex-1">{def.nombre}</span>
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${activa ? "border-text-accent bg-text-accent text-black" : "border-border-accent"}`}
                    >
                      {activa ? "✓" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <button type="button" className="mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black" onClick={() => onLeyenda(false)}>
        Listo
      </button>
      {ocultas.size > 0 && (
        <button type="button" className="w-full py-2.5 text-xs text-text-secondary" onClick={() => onOcultas(new Set())}>
          Mostrar todo
        </button>
      )}
      {/* La barra de abajo de la app tapa el final de la hoja: deja ese espacio libre. */}
      <div aria-hidden="true" className="h-14" />
    </Hoja>
  );
}