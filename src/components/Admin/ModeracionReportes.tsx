"use client";

// Moderación de los reportes del mapa (solo Admin): denunciados y archivados.
import { useCallback, useEffect, useState } from "react";
import {
  autorReporte,
  CATEGORIAS,
  colaModeracion,
  GRAVEDADES,
  historialReporte,
  mensajeDe,
  moderarReporte,
  type EventoReporte,
  type ReporteModeracion,
} from "@/lib/reportes";

const CAUSAS = {
  vencido: "venció su vigencia",
  resuelto: "marcado «ya no está»",
  autor: "retirado por su autor",
  moderacion: "ocultado por moderación",
};
const BOTON = "flex-1 rounded-app border border-border-accent px-2 py-2 text-xs text-text-primary disabled:opacity-50";

function Ficha({ r, token, onCambio }: { r: ReporteModeracion; token: string; onCambio: () => Promise<void> }) {
  const [autor, setAutor] = useState<string | null>(null);
  const [historial, setHistorial] = useState<EventoReporte[] | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const fuera = r.estado === "archivado" || r.estado === "oculto";

  async function hacer(accion: () => Promise<void>) {
    setAviso(null);
    try {
      await accion();
    } catch (error) {
      setAviso(mensajeDe(error));
    }
  }
  const moderar = (accion: "ocultar" | "restaurar" | "mantener") =>
    hacer(async () => {
      await moderarReporte(r.id, accion, token, motivo ?? undefined);
      setMotivo(null);
      await onCambio();
    });

  return (
    <article className="card flex flex-col gap-1.5 px-3 py-3">
      <p className="text-sm font-semibold text-text-primary">
        {CATEGORIAS[r.tipo]?.nombre ?? r.tipo}
        {r.gravedad ? ` · ${GRAVEDADES[r.gravedad].nombre}` : ""}
      </p>
      <p className="text-xs text-text-secondary">
        {fuera ? `Fuera del mapa: ${r.causaArchivo ? CAUSAS[r.causaArchivo] : r.estado}. ` : "Visible en el mapa. "}
        Reportado {r.hace}, {r.confirmaciones} confirmaciones.
      </p>
      {r.comentario && <p className="text-xs text-text-secondary">“{r.comentario}”</p>}
      {r.fotoMini && r.foto && (
        <a href={r.foto} target="_blank" rel="noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.fotoMini} alt="Foto del reporte" loading="lazy" className="h-28 rounded-lg border border-border-accent object-cover" />
        </a>
      )}
      {r.denuncias.length > 0 && (
        <p className="text-xs text-fill-warning">
          {r.denuncias.length} denuncia{r.denuncias.length > 1 ? "s" : ""}: {[...new Set(r.denuncias)].join(" · ")}
        </p>
      )}
      <a
        className="text-xs text-text-accent underline"
        href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=18/${r.lat}/${r.lon}`}
        target="_blank"
        rel="noreferrer"
      >
        Ver el lugar
      </a>
      <p className="text-xs text-text-secondary">
        Autor:{" "}
        {autor ?? (
          <button
            type="button"
            className="underline"
            onClick={() => void hacer(async () => setAutor((await autorReporte(r.id, token)).nombre))}
          >
            Ver autor (queda registrado)
          </button>
        )}
      </p>
      {motivo !== null && (
        <input
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          maxLength={200}
          placeholder="Motivo para ocultarlo"
          className="rounded-app border border-border-accent bg-surface-2 px-2 py-2 text-xs text-text-primary"
        />
      )}
      <div className="flex gap-2">
        {fuera ? (
          <button type="button" className={BOTON} onClick={() => void moderar("restaurar")}>
            Restaurar
          </button>
        ) : (
          <>
            <button type="button" className={BOTON} onClick={() => void moderar("mantener")}>
              Mantener
            </button>
            <button
              type="button"
              className={BOTON}
              onClick={() => (motivo === null ? setMotivo("") : void moderar("ocultar"))}
            >
              {motivo === null ? "Ocultar" : "Confirmar ocultar"}
            </button>
          </>
        )}
        <button
          type="button"
          className={BOTON}
          onClick={() =>
            historial ? setHistorial(null) : void hacer(async () => setHistorial(await historialReporte(r.id, token)))
          }
        >
          Historial
        </button>
      </div>
      {historial && (
        <ul className="list-disc pl-4 text-xs text-text-secondary">
          {historial.map((e, i) => (
            <li key={i}>
              {new Date(e.fecha).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })} ·{" "}
              {e.accion.replaceAll("_", " ")}
              {e.motivo ? ` (${e.motivo})` : ""}
              {e.sistema ? " · sistema" : ""}
            </li>
          ))}
        </ul>
      )}
      {aviso && <p className="text-xs text-fill-warning">{aviso}</p>}
    </article>
  );
}

export function ModeracionReportes({ token }: { token: string }) {
  const [cola, setCola] = useState<{ denunciados: ReporteModeracion[]; archivados: ReporteModeracion[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setCola(await colaModeracion(token));
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }, [token]);

  useEffect(() => {
    colaModeracion(token).then(setCola, (e) => setError(mensajeDe(e)));
  }, [token]);

  if (error) return <p className="text-xs text-fill-warning">{error}</p>;
  if (!cola) return <p className="text-xs text-text-secondary">Cargando…</p>;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-text-primary">Denunciados ({cola.denunciados.length})</h2>
      {cola.denunciados.length === 0 && <p className="text-xs text-text-secondary">No hay denuncias pendientes.</p>}
      {cola.denunciados.map((r) => (
        <Ficha key={r.id} r={r} token={token} onCambio={cargar} />
      ))}
      {/* El historial va plegado: lo urgente son los denunciados de arriba. */}
      <button
        type="button"
        aria-expanded={verHistorial}
        onClick={() => setVerHistorial((v) => !v)}
        className="flex items-center justify-between rounded-app border border-dashed border-border px-3 py-2.5 text-sm text-text-secondary"
      >
        <span>Historial ({cola.archivados.length})</span>
        <span aria-hidden>{verHistorial ? "▾" : "▸"}</span>
      </button>
      {verHistorial && (
        <>
          <p className="text-xs text-text-secondary">
            Retirados por su autor, vencidos y ocultos. Se pueden restaurar.
          </p>
          {cola.archivados.map((r) => (
            <Ficha key={`${r.id}-${r.estado}`} r={r} token={token} onCambio={cargar} />
          ))}
        </>
      )}
    </div>
  );
}
