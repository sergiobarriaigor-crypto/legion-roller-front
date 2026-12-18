"use client";

// Botón ☰ del Modo Roller, arriba a la izquierda. Reúne en una tarjeta lo que antes
// eran cuatro botones sueltos: vista (Tipo de vía / Pavimento), Leyenda, qué reportes
// ver y Rutas de la comunidad (con sus filtros). Se cierra al tocar el mapa.
import { hayFiltro } from "@/lib/rutasComunidad";
import type { VistaRoller } from "@/lib/mapaRoller/estilo";
import type { EstadoRutas } from "@/components/Mapa/rutas/useRutasComunidad";
import type { FiltroReportes } from "@/lib/reportes";
import { FILTROS_REPORTES, VISTAS } from "./PanelRoller";

const FILA = "flex w-full items-center justify-between rounded-xl px-2.5 py-2.5 text-left text-xs text-text-primary active:bg-surface-2";

export function MenuMapaRoller({
  abierto,
  onAlternar,
  vista,
  onVista,
  onLeyenda,
  filtroReportes,
  onFiltroReportes,
  rutas,
  onFiltros,
}: {
  abierto: boolean;
  onAlternar: () => void;
  vista: VistaRoller;
  onVista: (vista: VistaRoller) => void;
  onLeyenda: () => void;
  filtroReportes: FiltroReportes;
  onFiltroReportes: (filtro: FiltroReportes) => void;
  // Solo con sesión iniciada: sin ella no hay rutas de la comunidad.
  rutas: EstadoRutas | null;
  onFiltros: () => void;
}) {
  const filtrado = rutas ? hayFiltro(rutas.filtro) : false;
  return (
    <>
      {abierto && (
        <button
          type="button"
          aria-label="Cerrar el menú del mapa"
          onClick={onAlternar}
          className="absolute inset-0 z-[996] cursor-default"
        />
      )}
      <button
        type="button"
        aria-label={abierto ? "Cerrar el menú del mapa" : "Menú del mapa"}
        aria-expanded={abierto}
        onClick={onAlternar}
        className={`absolute left-2 top-[calc(0.5rem+env(safe-area-inset-top))] z-[999] flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-border-accent transition active:scale-95 ${abierto ? "bg-text-accent" : "bg-surface-1"}`}
      >
        <svg viewBox="0 0 24 24" className={`h-5 w-5 ${abierto ? "text-black" : "text-text-accent"}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        {!abierto && rutas?.activas && (
          <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border border-surface-1 bg-text-accent" aria-label="Rutas de la comunidad activadas" />
        )}
      </button>

      {abierto && (
        <div
          role="menu"
          aria-label="Opciones del mapa"
          className="absolute left-2 top-[calc(3.2rem+env(safe-area-inset-top))] z-[999] w-[17rem] rounded-2xl border-[1.5px] border-border-accent bg-surface-1 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
        >
          <div role="group" aria-label="Vista del Modo Roller" className="flex gap-0.5 rounded-full border border-border-accent p-0.5">
            {VISTAS.map((v) => (
              <button
                key={v.valor}
                type="button"
                aria-pressed={vista === v.valor}
                onClick={() => onVista(v.valor)}
                className={`flex-1 rounded-full px-2 py-1.5 text-xs ${vista === v.valor ? "bg-text-accent font-bold text-black" : "text-text-primary"}`}
              >
                {v.nombre}
              </button>
            ))}
          </div>
          <button type="button" className={`${FILA} mt-1.5`} onClick={onLeyenda}>
            <span>Leyenda</span>
            <span className="text-text-accent" aria-hidden="true">▸</span>
          </button>
          <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-text-secondary">Reportes en el mapa</p>
          <div role="group" aria-label="Qué reportes ver" className="flex gap-0.5 rounded-full border border-border-accent p-0.5">
            {FILTROS_REPORTES.map((f) => (
              <button
                key={f.valor}
                type="button"
                aria-pressed={filtroReportes === f.valor}
                onClick={() => onFiltroReportes(f.valor)}
                className={`flex-auto whitespace-nowrap rounded-full px-1.5 py-1.5 text-[11px] ${filtroReportes === f.valor ? "bg-text-accent font-bold text-black" : "text-text-primary"}`}
              >
                {f.nombre}
              </button>
            ))}
          </div>          {rutas && (
            <>
              <button type="button" aria-pressed={rutas.activas} className={`${FILA} border-t border-border`} onClick={rutas.alternar}>
                <span>Rutas de la comunidad</span>
                <span className="font-bold text-text-accent" aria-hidden="true">{rutas.activas ? "✓" : ""}</span>
              </button>
              {rutas.activas && (
                <button type="button" aria-label="Filtrar rutas" className={`${FILA} ${filtrado ? "font-bold text-text-accent" : ""}`} onClick={onFiltros}>
                  <span>Filtros{filtrado ? " •" : ""}</span>
                  <span className="text-text-accent" aria-hidden="true">▸</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
