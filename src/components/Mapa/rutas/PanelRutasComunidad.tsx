"use client";

// Controles de «Rutas de la comunidad» en el mapa Roller: se activa y desactiva por
// su cuenta, sin tocar las demás capas ni sus controles.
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

// El interruptor de la capa y «Filtros» están en la tarjeta del botón ☰
// (MenuMapaRoller); aquí quedan la barra de la ruta elegida, la ficha y los filtros.
export function PanelRutasComunidad({
  token,
  rutas,
  filtrando,
  onFiltrando,
}: {
  token: string;
  rutas: EstadoRutas;
  filtrando: boolean;
  onFiltrando: (abierto: boolean) => void;
}) {
  // La barra de la ruta elegida va bajo el botón ☰: abajo la taparía «Reportar».
  const barra = "top-[calc(3.6rem+env(safe-area-inset-top))]";

  return (
    <>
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

      {filtrando && <Filtros filtro={rutas.filtro} onCambiar={rutas.setFiltro} onCerrar={() => onFiltrando(false)} />}
    </>
  );
}
