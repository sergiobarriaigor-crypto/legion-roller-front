"use client";

// Revisión de las Rutas de la comunidad (solo Admin): aprobar, pedir correcciones,
// rechazar, retirar y moderar comentarios. Nada es público sin pasar por aquí.
import { useCallback, useEffect, useState } from "react";
import { TrazadoSvg } from "@/components/Mapa/rutas/TrazadoSvg";
import { mensajeDe } from "@/lib/reportes";
import {
  colaRutas,
  colorDificultad,
  moderarComentarioRuta,
  nombreDificultad,
  nombreSuperficie,
  resolverDenunciaRuta,
  revisarRuta,
  type ColaRutas,
  type ComentarioModeracion,
  type DenunciaRuta,
  type RutaRevision,
} from "@/lib/rutasComunidad";

const BOTON = "flex-1 rounded-app border border-border-accent px-2 py-2 text-xs text-text-primary disabled:opacity-50";
const CAMPO = "rounded-app border border-border-accent bg-surface-2 px-2 py-2 text-xs text-text-primary";

type Accion = "aprobar" | "correccion" | "rechazar" | "retirar";
const ETIQUETA: Record<Accion, string> = {
  aprobar: "Aprobar",
  correccion: "Pedir corrección",
  rechazar: "Rechazar",
  retirar: "Retirar",
};

function FichaRuta({ r, token, onCambio }: { r: RutaRevision; token: string; onCambio: () => Promise<void> }) {
  const [pendiente, setPendiente] = useState<Accion | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const acciones: Accion[] = r.estado === "pendiente" ? ["aprobar", "correccion", "rechazar"] : r.estado === "correccion" ? ["rechazar"] : ["retirar"];

  async function ejecutar(accion: Accion) {
    if (accion !== "aprobar" && pendiente !== accion) {
      setPendiente(accion);
      setMotivo("");
      return;
    }
    if (accion !== "aprobar" && motivo.trim().length < 3) {
      setAviso("Escribe el motivo (al menos 3 letras). Se le muestra a la persona.");
      return;
    }
    setOcupado(true);
    setAviso(null);
    try {
      await revisarRuta(r.id, accion, token, motivo.trim() || undefined);
      setPendiente(null);
      await onCambio();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <article className="card flex flex-col gap-1.5 px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text-primary">{r.nombre}</p>
          <p className="text-xs text-text-secondary">
            Por {r.autor} · {r.distanciaKm.toFixed(1).replace(".", ",")} km · {nombreSuperficie(r.superficie)}
          </p>
        </div>
        <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold" style={{ borderColor: colorDificultad(r.dificultad), color: colorDificultad(r.dificultad) }}>
          {nombreDificultad(r.dificultad)}
        </span>
      </div>
      <TrazadoSvg visible={r.puntos} color={colorDificultad(r.dificultad)} />
      <p className="text-[11px] text-text-secondary">
        Se ocultaron {r.ocultoInicioM} m al inicio y {r.ocultoFinM} m al final. Verde = inicio visible, rojo = final visible.
      </p>
      <p className="whitespace-pre-line text-xs text-text-primary">{r.descripcion}</p>
      <p className="whitespace-pre-line text-xs text-text-secondary">
        <b>Seguridad:</b> {r.recomendaciones}
      </p>
      {r.fotoMini && r.foto && (
        <a href={r.foto} target="_blank" rel="noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.fotoMini} alt="Foto de la ruta" loading="lazy" className="h-28 rounded-lg border border-border-accent object-cover" />
        </a>
      )}
      {r.estado === "aprobada" && (
        <p className="text-xs text-text-secondary">
          {r.promedio == null ? "Sin valoraciones aún" : `${r.promedio.toFixed(1).replace(".", ",")} ★ (${r.cantidad})`}
        </p>
      )}
      {r.mensajeAdmin && <p className="text-xs text-fill-warning">Mensaje enviado: {r.mensajeAdmin}</p>}

      {pendiente && (
        <input
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          maxLength={300}
          placeholder={pendiente === "correccion" ? "Qué debe corregir" : pendiente === "retirar" ? "Motivo del retiro" : "Motivo del rechazo"}
          className={CAMPO}
        />
      )}
      <div className="flex gap-2">
        {acciones.map((a) => (
          <button key={a} type="button" disabled={ocupado} className={BOTON} onClick={() => void ejecutar(a)}>
            {pendiente === a ? `Confirmar: ${ETIQUETA[a].toLowerCase()}` : ETIQUETA[a]}
          </button>
        ))}
        {pendiente && (
          <button type="button" className={BOTON} onClick={() => setPendiente(null)}>
            Cancelar
          </button>
        )}
      </div>
      {aviso && <p className="text-xs text-fill-warning">{aviso}</p>}
    </article>
  );
}

// «Se cierra sola en 2 días», a partir de la fecha en que se cierra.
function diasRestantes(cierraEn?: string | null): string {
  if (!cierraEn) return "";
  const ms = new Date(cierraEn).getTime() - Date.now();
  if (ms <= 0) return "Se cierra sola en unos minutos.";
  const horas = Math.ceil(ms / 3_600_000);
  if (horas < 24) return `Se cierra sola en ${horas} ${horas === 1 ? "hora" : "horas"}.`;
  const dias = Math.ceil(horas / 24);
  return `Se cierra sola en ${dias} ${dias === 1 ? "día" : "días"}.`;
}

function FichaDenuncia({ d, token, onCambio }: { d: DenunciaRuta; token: string; onCambio: () => Promise<void> }) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function hacer(accion: () => Promise<unknown>) {
    setOcupado(true);
    setAviso(null);
    try {
      await accion();
      await onCambio();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setOcupado(false);
    }
  }

  const ocultar = () => {
    if (motivo === null) return setMotivo("");
    if (motivo.trim().length < 3) return setAviso("Escribe el motivo (al menos 3 letras).");
    void hacer(() =>
      d.tipo === "comentario"
        ? moderarComentarioRuta(d.contenidoId, "ocultar", token, motivo.trim())
        : revisarRuta(d.contenidoId, "retirar", token, motivo.trim()),
    );
  };

  return (
    <article className="card flex flex-col gap-1.5 px-3 py-3">
      <p className="text-sm font-semibold text-text-primary">
        {d.tipo === "ruta" ? "Ruta denunciada" : "Comentario denunciado"}
        {d.ruta ? ` · ${d.ruta}` : ""}
      </p>
      <p className="text-xs text-fill-warning">Motivo: {d.motivo}</p>
      {d.retiradaPorAutor && (
        <p className="text-xs text-text-secondary">
          {d.autorDenunciado} retiró esta ruta. {diasRestantes(d.cierraEn)}
        </p>
      )}
      {d.texto && <p className="text-xs text-text-secondary">“{d.texto}” — {d.autorDenunciado}</p>}
      {motivo !== null && <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Motivo" className={CAMPO} />}
      <div className="flex gap-2">
        <button type="button" disabled={ocupado} className={BOTON} onClick={() => void hacer(() => resolverDenunciaRuta(d.id, token))}>
          {d.retiradaPorAutor ? "Cerrar" : "Mantener"}
        </button>
        {/* Una ruta que ya retiró su autor no se puede retirar de nuevo. */}
        {!d.retiradaPorAutor && (
          <button type="button" disabled={ocupado} className={BOTON} onClick={ocultar}>
            {motivo === null ? (d.tipo === "ruta" ? "Retirar ruta" : "Ocultar") : "Confirmar"}
          </button>
        )}
      </div>
      {aviso && <p className="text-xs text-fill-warning">{aviso}</p>}
    </article>
  );
}

function FilaComentario({ c, token, onCambio }: { c: ComentarioModeracion; token: string; onCambio: () => Promise<void> }) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function aplicar(accion: "ocultar" | "mostrar", texto?: string) {
    setAviso(null);
    try {
      await moderarComentarioRuta(c.id, accion, token, texto);
      setMotivo(null);
      await onCambio();
    } catch (error) {
      setAviso(mensajeDe(error));
    }
  }

  return (
    <li className="flex flex-col gap-1 rounded-app border border-border px-3 py-2">
      <p className="text-xs text-text-secondary">
        {c.ruta} · {c.autor} · {"★".repeat(c.estrellas)}
        {c.oculto ? " · oculto" : ""}
      </p>
      <p className="text-xs text-text-primary">{c.comentario}</p>
      {motivo !== null && <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Motivo para ocultarlo" className={CAMPO} />}
      <div className="flex gap-2">
        {c.oculto ? (
          <button type="button" className={BOTON} onClick={() => void aplicar("mostrar")}>
            Volver a mostrar
          </button>
        ) : (
          <button
            type="button"
            className={BOTON}
            onClick={() => (motivo === null ? setMotivo("") : motivo.trim().length >= 3 ? void aplicar("ocultar", motivo.trim()) : setAviso("Escribe el motivo."))}
          >
            {motivo === null ? "Ocultar" : "Confirmar ocultar"}
          </button>
        )}
      </div>
      {aviso && <p className="text-xs text-fill-warning">{aviso}</p>}
    </li>
  );
}

export function ModeracionRutas({ token }: { token: string }) {
  const [cola, setCola] = useState<ColaRutas | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setCola(await colaRutas(token));
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }, [token]);

  useEffect(() => {
    colaRutas(token).then(setCola, (e) => setError(mensajeDe(e)));
  }, [token]);

  if (error) return <p className="text-xs text-fill-warning">{error}</p>;
  if (!cola) return <p className="text-xs text-text-secondary">Cargando…</p>;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-text-primary">Por revisar ({cola.pendientes.length})</h2>
      {cola.pendientes.length === 0 && <p className="text-xs text-text-secondary">No hay solicitudes pendientes.</p>}
      {cola.pendientes.map((r) => (
        <FichaRuta key={r.id} r={r} token={token} onCambio={cargar} />
      ))}

      <h2 className="text-sm font-semibold text-text-primary">Esperando corrección ({cola.correcciones.length})</h2>
      {cola.correcciones.map((r) => (
        <FichaRuta key={r.id} r={r} token={token} onCambio={cargar} />
      ))}

      <h2 className="text-sm font-semibold text-text-primary">Denuncias ({cola.denuncias.length})</h2>
      {cola.denuncias.length === 0 && <p className="text-xs text-text-secondary">No hay denuncias pendientes.</p>}
      {cola.denuncias.map((d) => (
        <FichaDenuncia key={d.id} d={d} token={token} onCambio={cargar} />
      ))}

      <h2 className="text-sm font-semibold text-text-primary">Comentarios recientes ({cola.comentarios.length})</h2>
      <ul className="flex flex-col gap-2">
        {cola.comentarios.map((c) => (
          <FilaComentario key={c.id} c={c} token={token} onCambio={cargar} />
        ))}
      </ul>

      <h2 className="text-sm font-semibold text-text-primary">Publicadas ({cola.publicadas.length})</h2>
      <p className="text-xs text-text-secondary">Puedes retirarlas en cualquier momento.</p>
      {cola.publicadas.map((r) => (
        <FichaRuta key={r.id} r={r} token={token} onCambio={cargar} />
      ))}
    </div>
  );
}
