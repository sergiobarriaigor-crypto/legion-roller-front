"use client";

// Moderación: Rutas, Reportes del mapa y Chat en una sola pestaña, con un filtro arriba.
// Cada cola es la misma de antes; aquí solo se elige cuál mirar.
import { DenunciasChat } from "@/components/Admin/DenunciasChat";
import { DenunciasContenido } from "@/components/Admin/DenunciasContenido";
import { ModeracionReportes } from "@/components/Admin/ModeracionReportes";
import { ModeracionRutas } from "@/components/Admin/ModeracionRutas";
import type { PendientesAdmin } from "@/components/Admin/usePendientesAdmin";

export type FiltroModeracion = "rutas" | "reportes" | "chat" | "contenido";

export function ModeracionAdmin({
  token,
  pendientes,
  filtro,
  onFiltro,
}: {
  token: string;
  pendientes: PendientesAdmin;
  filtro: FiltroModeracion;
  onFiltro: (f: FiltroModeracion) => void;
}) {
  const opciones: { id: FiltroModeracion; texto: string; cuenta: number }[] = [
    { id: "rutas", texto: "Rutas", cuenta: pendientes.rutasPorRevisar + pendientes.denunciasRutas },
    { id: "reportes", texto: "Reportes", cuenta: pendientes.reportesDenunciados },
    { id: "chat", texto: "Chat", cuenta: pendientes.denunciasChat },
    { id: "contenido", texto: "Contenido", cuenta: pendientes.denunciasContenido },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1.5" role="tablist" aria-label="Qué moderar">
        {opciones.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={filtro === o.id}
            onClick={() => onFiltro(o.id)}
            className={`flex flex-auto items-center justify-center gap-1.5 rounded-app border px-2 py-1.5 text-xs ${
              filtro === o.id
                ? "border-text-accent bg-surface-2 font-semibold text-text-accent"
                : "border-border text-text-secondary"
            }`}
          >
            {o.texto}
            <span
              className={`min-w-5 rounded-full px-1.5 text-[11px] font-bold ${
                o.cuenta > 0 ? "bg-red-600 text-white" : "bg-surface-2 text-text-muted"
              }`}
            >
              {o.cuenta}
            </span>
          </button>
        ))}
      </div>
      {filtro === "rutas" && <ModeracionRutas token={token} />}
      {filtro === "reportes" && <ModeracionReportes token={token} />}
      {filtro === "chat" && <DenunciasChat token={token} />}
      {filtro === "contenido" && <DenunciasContenido token={token} />}
    </div>
  );
}
