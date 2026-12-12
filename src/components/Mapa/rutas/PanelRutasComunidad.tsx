"use client";

// Controles de «Rutas de la comunidad» en el mapa Roller: se activa y desactiva por
// su cuenta, sin tocar las demás capas ni sus controles.
import { useState } from "react";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import {
  DIFICULTADES,
  FILTRO_RUTAS_INICIAL,
  hayFiltro,
  MINIMOS_VALORACION,
  RANGOS_DISTANCIA,
  type FiltroRutas,
} from "@/lib/rutasComunidad";
import { FichaRuta } from "./FichaRuta";
import type { EstadoRutas } from "./useRutasComunidad";

const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";
const ELEGIDA = "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]";
const TITULO = "pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";

function Filtros({
  filtro,
  onCambiar,
  onCerrar,
}: {
  filtro: FiltroRutas;
  onCambiar: (f: FiltroRutas) => void;
  onCerrar: () => void;
}) {
  return (
    <Hoja titulo="Filtrar rutas" onCerrar={onCerrar}>
      <h2 className="text-base font-bold text-text-primary">Filtrar rutas</h2>
      <h3 className={TITULO}>Distancia</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {RANGOS_DISTANCIA.map((r) => (
          <button
            key={r.valor}
            type="button"
            aria-pressed={filtro.distancia === r.valor}
            onClick={() => onCambiar({ ...filtro, distancia: r.valor })}
            className={`min-h-11 px-2 py-2 ${OPCION} ${filtro.distancia === r.valor ? ELEGIDA : ""}`}
          >
            {r.nombre}
          </button>
        ))}
      </div>
      <h3 className={TITULO}>Dificultad</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {[{ valor: "todas" as const, nombre: "Todas", color: "" }, ...DIFICULTADES].map((d) => (
          <button
            key={d.valor}
            type="button"
            aria-pressed={filtro.dificultad === d.valor}
            onClick={() => onCambiar({ ...filtro, dificultad: d.valor })}
            className={`min-h-11 px-2 py-2 ${OPCION} ${filtro.dificultad === d.valor ? ELEGIDA : ""}`}
          >
            {d.color && <i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: d.color }} />}
            {d.nombre}
          </button>
        ))}
      </div>
      <h3 className={TITULO}>Valoración</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {MINIMOS_VALORACION.map((v) => (
          <button
            key={v.valor}
            type="button"
            aria-pressed={filtro.valoracion === v.valor}
            onClick={() => onCambiar({ ...filtro, valoracion: v.valor })}
            className={`min-h-11 px-2 py-2 ${OPCION} ${filtro.valoracion === v.valor ? ELEGIDA : ""}`}
          >
            {v.nombre}
          </button>
        ))}
      </div>
      <button type="button" className="mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black" onClick={onCerrar}>
        Listo
      </button>
      {hayFiltro(filtro) && (
        <button type="button" className="w-full py-2.5 text-xs text-text-secondary" onClick={() => onCambiar(FILTRO_RUTAS_INICIAL)}>
          Quitar filtros
        </button>
      )}
    </Hoja>
  );
}

export function PanelRutasComunidad({
  token,
  rutas,
  ampliado,
}: {
  token: string;
  rutas: EstadoRutas;
  ampliado: boolean;
}) {
  const [filtrando, setFiltrando] = useState(false);
  const filtrado = hayFiltro(rutas.filtro);
  // Bajo el selector de vista; en pantalla completa se corre para no pisar «Leyenda».
  const arriba = ampliado ? "top-[calc(6rem+env(safe-area-inset-top))]" : "top-[calc(3.3rem+env(safe-area-inset-top))]";
  // La barra de la ruta elegida va debajo de esos botones: abajo la taparía «Reportar».
  const barra = ampliado ? "top-[calc(8.8rem+env(safe-area-inset-top))]" : "top-[calc(6.2rem+env(safe-area-inset-top))]";

  return (
    <>
      <div className={`absolute left-2 ${arriba} z-[998] flex gap-1.5`}>
        <button
          type="button"
          aria-pressed={rutas.activas}
          onClick={rutas.alternar}
          className={`rounded-full border border-border-accent bg-surface-1 px-3 py-1.5 text-xs transition active:scale-95 ${rutas.activas ? "!border-text-accent bg-surface-2 font-bold text-text-accent shadow-[0_0_0_1px_var(--text-accent)]" : "text-text-primary"}`}
        >
          {rutas.activas ? "✓ " : ""}Rutas de la comunidad
        </button>
        {rutas.activas && (
          <button
            type="button"
            aria-label="Filtrar rutas"
            onClick={() => setFiltrando(true)}
            className={`rounded-full border bg-surface-1 px-3 py-1.5 text-xs ${filtrado ? "border-text-accent font-bold text-text-accent" : "border-border-accent text-text-primary"}`}
          >
            Filtros{filtrado ? " •" : ""}
          </button>
        )}
      </div>

      {rutas.activas && rutas.seleccionada && !rutas.fichaAbierta && (
        <div className={`absolute inset-x-2 ${barra} z-[998] mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-border-accent bg-surface-1 px-3 py-2`}>
          <span className="min-w-0 flex-1 truncate text-xs font-bold text-text-primary">{rutas.seleccionada.nombre}</span>
          <button type="button" className="rounded-full border border-border-accent px-3 py-1.5 text-xs text-text-primary" onClick={() => rutas.setFichaAbierta(true)}>
            Ver ficha
          </button>
          <button type="button" aria-label="Quitar selección" className="px-2 py-1.5 text-xs text-text-secondary" onClick={rutas.limpiar}>
            ✕
          </button>
        </div>
      )}

      {rutas.activas && rutas.seleccionada && rutas.fichaAbierta && (
        <FichaRuta
          key={rutas.seleccionada.id}
          ruta={rutas.seleccionada}
          token={token}
          onCerrar={() => rutas.setFichaAbierta(false)}
          onVerTrazado={rutas.verTrazado}
          onCambio={rutas.refrescar}
        />
      )}

      {filtrando && <Filtros filtro={rutas.filtro} onCambiar={rutas.setFiltro} onCerrar={() => setFiltrando(false)} />}
    </>
  );
}
