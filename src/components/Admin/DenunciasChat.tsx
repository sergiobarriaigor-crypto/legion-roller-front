"use client";

// Cola de denuncias del chat grupal (solo Admin). Una denuncia nunca sanciona
// sola: aquí una persona del equipo revisa y decide.
import { useCallback, useEffect, useState } from "react";
import { PanelModeracionMensaje } from "@/components/Admin/PanelModeracionMensaje";
import {
  colaConvivencia,
  mensajeDeError,
  MOTIVOS,
  type MensajeDenunciado,
  type MotivoId,
} from "@/lib/convivencia";

function fecha(iso: string) {
  return new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" });
}

// El motivo que más personas marcaron, para preseleccionarlo.
function motivoMasDenunciado(m: MensajeDenunciado): MotivoId {
  const cuenta = new Map<string, number>();
  for (const d of m.denuncias) cuenta.set(d.motivo, (cuenta.get(d.motivo) ?? 0) + 1);
  const [mejor] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["insultos"];
  return (MOTIVOS.find((x) => x.id === mejor)?.id ?? "insultos") as MotivoId;
}

function Ficha({
  m,
  token,
  onResuelta,
}: {
  m: MensajeDenunciado;
  token: string;
  onResuelta: (resumen: string) => void;
}) {
  const [abierta, setAbierta] = useState(false);

  return (
    <article className="card flex flex-col gap-2 px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-text-accent">{m.autorNombre}</p>
        <span className="shrink-0 text-xs text-fill-warning">
          {m.denuncias.length} {m.denuncias.length === 1 ? "denuncia" : "denuncias"}
        </span>
      </div>
      <p className="text-xs text-text-secondary">
        {m.historial.advertencias} advertencias · {m.historial.suspensiones} suspensiones
        {m.autorSuspendido ? " · suspendido ahora" : ""}
        {m.autorEliminado ? " · cuenta eliminada" : ""}
      </p>

      <p className="rounded-app border border-border bg-black/20 px-3 py-2 text-sm text-text-primary">
        {m.texto || (m.adjuntoTipo ? `[${m.adjuntoTipo}]` : "")}
      </p>
      {m.adjuntoUrl && m.mensajeExiste && (
        <a href={m.adjuntoUrl} target="_blank" rel="noreferrer" className="text-xs text-text-accent underline">
          Ver el adjunto
        </a>
      )}
      <p className="text-xs text-text-muted">
        Escrito {fecha(m.creadoEn)}
        {m.mensajeExiste ? "" : " · el mensaje ya no está en el chat (se guardó una copia)"}
      </p>

      <ul className="flex flex-col gap-1 text-xs text-text-secondary">
        {m.denuncias.map((d) => (
          <li key={d.id}>
            <span className="text-text-primary">{d.etiqueta}</span>
            {d.detalle ? `: «${d.detalle}»` : ""} — {d.denunciante}
            {d.descartadasAntes > 0 && (
              <span className="text-fill-warning">
                {" "}
                (le han descartado {d.descartadasAntes} {d.descartadasAntes === 1 ? "denuncia" : "denuncias"} antes)
              </span>
            )}
          </li>
        ))}
      </ul>

      {abierta ? (
        <PanelModeracionMensaje
          token={token}
          mensajeId={m.mensajeId}
          autorId={m.autorId}
          autorNombre={m.autorNombre}
          motivoInicial={motivoMasDenunciado(m)}
          conDescartar
          onListo={onResuelta}
        />
      ) : (
        <button type="button" onClick={() => setAbierta(true)} className="btn-hero rounded-app px-3 py-2.5 text-sm">
          Revisar y decidir
        </button>
      )}
    </article>
  );
}

export function DenunciasChat({ token }: { token: string }) {
  const [pendientes, setPendientes] = useState<MensajeDenunciado[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setPendientes((await colaConvivencia(token)).pendientes);
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [token]);

  useEffect(() => {
    colaConvivencia(token).then(
      (r) => setPendientes(r.pendientes),
      (e) => setError(mensajeDeError(e)),
    );
  }, [token]);

  if (error) return <p className="text-xs text-fill-warning">{error}</p>;
  if (!pendientes) return <p className="text-xs text-text-secondary">Cargando…</p>;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-text-primary">Denuncias del chat grupal ({pendientes.length})</h2>
      <p className="text-xs text-text-secondary">
        Ninguna denuncia sanciona sola. Primero van los mensajes que más personas denunciaron.
      </p>
      {aviso && <p className="rounded-app border border-border-accent px-3 py-2 text-xs text-text-accent">{aviso}</p>}
      {pendientes.length === 0 && <p className="text-xs text-text-secondary">No hay denuncias pendientes.</p>}
      {pendientes.map((m) => (
        <Ficha
          key={m.mensajeId}
          m={m}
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
