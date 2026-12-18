"use client";

// Inicio del panel: qué espera al administrador, de un vistazo.
import type { PendientesAdmin } from "@/components/Admin/usePendientesAdmin";
import type { EmergenciaActiva } from "@/lib/emergencias";

export interface DestinoAdmin {
  pestana: "gente" | "moderacion";
  filtro?: "rutas" | "reportes" | "chat" | "contenido";
}

function Fila({ texto, cuenta, onClick }: { texto: string; cuenta: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-t border-border px-1 py-3 text-left first:border-t-0"
    >
      <span className="flex-1 text-sm text-text-primary">{texto}</span>
      <span
        className={`min-w-6 rounded-full px-2 text-center text-xs font-bold ${
          cuenta > 0 ? "bg-red-600 text-white" : "bg-surface-2 text-text-muted"
        }`}
      >
        {cuenta}
      </span>
      <span aria-hidden className="text-text-muted">
        ›
      </span>
    </button>
  );
}

export function InicioAdmin({
  pendientes,
  solicitudesRegistro,
  solicitudesImpulsa,
  emergencias,
  onIr,
  onCancelarSos,
  onNuevaPublicacion,
}: {
  pendientes: PendientesAdmin;
  solicitudesRegistro: number;
  solicitudesImpulsa: number;
  emergencias: EmergenciaActiva[];
  onIr: (destino: DestinoAdmin) => void;
  onCancelarSos: (id: number) => void;
  onNuevaPublicacion: () => void;
}) {
  const total =
    solicitudesRegistro +
    solicitudesImpulsa +
    pendientes.rutasPorRevisar +
    pendientes.denunciasRutas +
    pendientes.denunciasChat +
    pendientes.denunciasContenido +
    pendientes.reportesDenunciados;

  return (
    <div className="flex flex-col gap-3">
      {emergencias.map((e) => (
        <div
          key={e.id}
          className="flex items-center justify-between gap-3 rounded-app border border-red-700 bg-red-950/40 px-3 py-3"
        >
          <p className="text-sm text-text-primary">
            🚨 <strong>SOS activo</strong> · {e.nombre}
          </p>
          <button
            type="button"
            onClick={() => onCancelarSos(e.id)}
            className="shrink-0 text-xs text-text-accent underline"
          >
            Cancelar SOS
          </button>
        </div>
      ))}

      <div className="card -mx-4 flex flex-col px-3 py-3">
        <h2 className="pb-1 text-xs font-semibold uppercase tracking-wide text-text-muted">Por atender</h2>
        <Fila texto="Solicitudes de registro" cuenta={solicitudesRegistro} onClick={() => onIr({ pestana: "gente" })} />
        <Fila texto="Solicitudes de Impulsa" cuenta={solicitudesImpulsa} onClick={() => onIr({ pestana: "gente" })} />
        <Fila
          texto="Rutas por revisar"
          cuenta={pendientes.rutasPorRevisar}
          onClick={() => onIr({ pestana: "moderacion", filtro: "rutas" })}
        />
        <Fila
          texto="Denuncias de rutas"
          cuenta={pendientes.denunciasRutas}
          onClick={() => onIr({ pestana: "moderacion", filtro: "rutas" })}
        />
        <Fila
          texto="Reportes denunciados"
          cuenta={pendientes.reportesDenunciados}
          onClick={() => onIr({ pestana: "moderacion", filtro: "reportes" })}
        />
        <Fila
          texto="Denuncias del chat"
          cuenta={pendientes.denunciasChat}
          onClick={() => onIr({ pestana: "moderacion", filtro: "chat" })}
        />
        <Fila
          texto="Denuncias de contenido"
          cuenta={pendientes.denunciasContenido}
          onClick={() => onIr({ pestana: "moderacion", filtro: "contenido" })}
        />
        {total === 0 && emergencias.length === 0 && (
          <p className="pt-2 text-center text-xs text-fill-success">Todo al día ✓</p>
        )}
      </div>

      <button type="button" onClick={onNuevaPublicacion} className="btn-hero rounded-app px-4 py-2.5 text-sm">
        ＋ Nueva publicación
      </button>
    </div>
  );
}
