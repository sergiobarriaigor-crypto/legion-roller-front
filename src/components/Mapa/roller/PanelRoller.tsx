"use client";

import { useState } from "react";
import { COLORES, seccionesLeyenda, type Simbolo, type VistaRoller } from "@/lib/mapaRoller/estilo";

const VISTAS: { valor: VistaRoller; nombre: string }[] = [
  { valor: "vias", nombre: "Tipo de vía" },
  { valor: "pavimento", nombre: "Pavimento" },
];

// Controles del Modo Roller sobre el mapa: vista y leyenda (diseño del prototipo).
export function PanelRoller({
  vista,
  ocultas,
  onVista,
  onOcultas,
  ampliado,
}: {
  vista: VistaRoller;
  ocultas: ReadonlySet<Simbolo>;
  onVista: (vista: VistaRoller) => void;
  onOcultas: (ocultas: ReadonlySet<Simbolo>) => void;
  ampliado: boolean;
}) {
  const [leyendaAbierta, setLeyendaAbierta] = useState(false);

  function alternar(k: Simbolo) {
    const nuevas = new Set(ocultas);
    if (!nuevas.delete(k)) nuevas.add(k);
    onOcultas(nuevas);
  }

  return (
    <>
      <div
        role="group"
        aria-label="Vista del Modo Roller"
        className="absolute left-2 top-[calc(0.5rem+env(safe-area-inset-top))] z-[998] flex gap-0.5 rounded-full border border-border-accent bg-surface-1 p-0.5"
      >
        {VISTAS.map((v) => (
          <button
            key={v.valor}
            type="button"
            aria-pressed={vista === v.valor}
            onClick={() => onVista(v.valor)}
            className={`rounded-full px-3 py-1.5 text-xs ${vista === v.valor ? "bg-surface-2 font-bold text-text-accent" : "text-text-primary"}`}
          >
            {v.nombre}
          </button>
        ))}
      </div>

      {!leyendaAbierta && (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setLeyendaAbierta(true)}
          // En pantalla completa, abajo a la izquierda van los botones del recorrido.
          className={`absolute left-2 ${ampliado ? "top-[calc(3.25rem+env(safe-area-inset-top))]" : "bottom-11"} z-[998] rounded-full border border-border-accent bg-surface-1 px-3 py-1.5 text-xs font-bold text-text-primary`}
        >
          Leyenda {ampliado ? "▾" : "▴"}
        </button>
      )}

      {leyendaAbierta && (
        <section className="absolute inset-x-0 bottom-0 z-[1001] max-h-[75%] overflow-y-auto rounded-t-2xl border-t border-border-accent bg-surface-1 px-3 pb-3">
          <button
            type="button"
            aria-expanded
            onClick={() => setLeyendaAbierta(false)}
            className="sticky top-0 flex w-full items-center justify-between bg-surface-1 py-2 text-xs font-bold text-text-primary"
          >
            <span>Leyenda</span>
            <span>▾</span>
          </button>
          {seccionesLeyenda(vista).map((s) => (
            <div key={s.titulo}>
              <h3 className="pb-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-text-secondary">{s.titulo}</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {s.entradas.map(([k, def]) => {
                  const activa = !ocultas.has(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => alternar(k)}
                      className={`flex items-center gap-2 rounded-xl border border-border-accent px-2.5 py-2 text-left text-xs text-text-primary ${activa ? "bg-surface-2" : "opacity-40"}`}
                    >
                      {def.punto ? (
                        <span
                          className="mx-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2"
                          style={{ background: COLORES[k], borderColor: COLORES.borde }}
                        />
                      ) : (
                        <span
                          className="w-7 shrink-0 border-t-[5px]"
                          style={{
                            borderTopColor: COLORES[k],
                            borderTopStyle: def.guion ? (k.startsWith("ado") ? "dotted" : "dashed") : "solid",
                          }}
                        />
                      )}
                      {def.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="pt-2 text-[11px] leading-snug text-text-secondary">
            Orientativo: no indica que una vía sea segura ni apta para patinar. Si un dato no existe en OpenStreetMap se
            muestra como <b>sin dato</b>, nunca se supone. Los obstáculos son solo los que alguien registró: que no
            aparezcan no significa que no existan. Toca una vía para ver lo que se sabe de ella.
          </p>
        </section>
      )}
    </>
  );
}
