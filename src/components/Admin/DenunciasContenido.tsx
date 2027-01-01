"use client";

// Cola de denuncias de publicaciones, comentarios, historias y perfiles (solo
// Admin). Igual que en el chat: una denuncia nunca sanciona sola, una persona del
// equipo revisa y decide.
import { useCallback, useEffect, useState } from "react";
import { PanelModeracionMensaje } from "@/components/Admin/PanelModeracionMensaje";
import {
  colaContenido,
  mensajeDeError,
  moderarContenido,
  MOTIVOS,
  type ContenidoDenunciado,
  type MotivoId,
} from "@/lib/convivencia";

function fecha(iso: string) {
  return new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" });
}

// El motivo que más personas marcaron, para preseleccionarlo.
function motivoMasDenunciado(c: ContenidoDenunciado): MotivoId {
  const cuenta = new Map<string, number>();
  for (const d of c.denuncias) cuenta.set(d.motivo, (cuenta.get(d.motivo) ?? 0) + 1);
  const [mejor] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["insultos"];
  return (MOTIVOS.find((x) => x.id === mejor)?.id ?? "insultos") as MotivoId;
}

function Ficha({
  c,
  token,
  onResuelta,
}: {
  c: ContenidoDenunciado;
  token: string;
  onResuelta: (resumen: string) => void;
}) {
  const [abierta, setAbierta] = useState(false);

  return (
    <article className="card flex flex-col gap-2 px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="w-fit rounded-md bg-fill-warning/15 px-2 py-0.5 text-[11px] font-bold uppercase text-fill-warning">
            {c.etiquetaTipo}
          </span>
          <p className="text-sm font-semibold text-text-accent">{c.autorNombre}</p>
        </div>
        <span className="shrink-0 text-xs text-fill-warning">
          {c.denuncias.length} {c.denuncias.length === 1 ? "denuncia" : "denuncias"}
        </span>
      </div>
      <p className="text-xs text-text-secondary">
        {c.historial.advertencias} advertencias · {c.historial.suspensiones} suspensiones
        {c.autorSuspendido ? " · suspendido ahora" : ""}
        {c.autorEliminado ? " · cuenta eliminada" : ""}
      </p>

      <p className="rounded-app border border-border bg-black/20 px-3 py-2 text-sm text-text-primary">
        {c.texto || (c.adjuntoTipo ? `[${c.adjuntoTipo}]` : "(sin texto)")}
      </p>
      {c.adjuntoUrl && c.contenidoExiste && (
        <a href={c.adjuntoUrl} target="_blank" rel="noreferrer" className="text-xs text-text-accent underline">
          Ver el archivo
        </a>
      )}
      {c.insigniaUrl && (
        <a href={c.insigniaUrl} target="_blank" rel="noreferrer" className="text-xs text-text-accent underline">
          Ver la insignia del grupo
        </a>
      )}
      <p className="text-xs text-text-muted">
        Publicado {fecha(c.creadoEn)}
        {c.contenidoExiste ? "" : " · ya no está en la app (se guardó una copia)"}
      </p>

      <ul className="flex flex-col gap-1 text-xs text-text-secondary">
        {c.denuncias.map((d) => (
          <li key={d.id}>
            <span className="text-text-primary">{d.etiqueta}</span>
            {d.detalle ? `: «${d.detalle}»` : ""} — {d.denunciante}
          </li>
        ))}
      </ul>

      {abierta ? (
        <PanelModeracionMensaje
          token={token}
          mensajeId={c.contenidoId}
          autorId={c.autorId}
          autorNombre={c.autorNombre}
          motivoInicial={motivoMasDenunciado(c)}
          conDescartar
          onListo={onResuelta}
          ejecutar={(datos) => moderarContenido(c.tipo, c.contenidoId, datos, token)}
          contenido={{
            puedeOcultar: c.puedeOcultar && c.contenidoExiste,
            // En un perfil lo único que se puede quitar es la insignia del grupo.
            esInsignia: c.tipo === "perfil",
          }}
        />
      ) : (
        <button type="button" onClick={() => setAbierta(true)} className="btn-hero rounded-app px-3 py-2.5 text-sm">
          Revisar y decidir
        </button>
      )}
    </article>
  );
}

export function DenunciasContenido({ token }: { token: string }) {
  const [pendientes, setPendientes] = useState<ContenidoDenunciado[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setPendientes((await colaContenido(token)).pendientes);
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [token]);

  useEffect(() => {
    colaContenido(token).then(
      (r) => setPendientes(r.pendientes),
      (e) => setError(mensajeDeError(e)),
    );
  }, [token]);

  if (error) return <p className="text-xs text-fill-warning">{error}</p>;
  if (!pendientes) return <p className="text-xs text-text-secondary">Cargando…</p>;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-text-primary">Denuncias de contenido ({pendientes.length})</h2>
      <p className="text-xs text-text-secondary">
        Publicaciones, comentarios, historias y perfiles. Ninguna denuncia sanciona sola. Primero van los que más
        personas denunciaron.
      </p>
      {aviso && <p className="rounded-app border border-border-accent px-3 py-2 text-xs text-text-accent">{aviso}</p>}
      {pendientes.length === 0 && <p className="text-xs text-text-secondary">No hay denuncias pendientes.</p>}
      {pendientes.map((c) => (
        <Ficha
          key={`${c.tipo}:${c.contenidoId}`}
          c={c}
          token={token}
          onResuelta={(resumen) => {
            setAviso(resumen);
            void cargar();
          }}
        />
      ))}
    </div>
  );
}
