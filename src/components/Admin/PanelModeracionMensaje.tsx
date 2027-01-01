"use client";

// Decisión de un moderador sobre un mensaje del chat grupal: la usa la cola de
// denuncias del Admin y el menú del propio chat (acción directa, sin denuncia).
import { useEffect, useState } from "react";
import {
  ADVERTENCIAS_ANTES_DE_SUSPENDER,
  DIAS_SUSPENSION,
  historialConvivencia,
  mensajeDeError,
  moderarMensaje,
  MOTIVOS,
  type AccionModeracion,
  type DatosModeracion,
  type HistorialConvivencia,
  type MotivoId,
} from "@/lib/convivencia";

const BOTON = "rounded-app border border-border-accent px-3 py-2.5 text-sm text-text-primary disabled:opacity-50";

export function PanelModeracionMensaje({
  token,
  mensajeId,
  autorId,
  autorNombre,
  motivoInicial,
  conDescartar,
  onListo,
  ejecutar,
  contenido,
}: {
  token: string;
  mensajeId: number;
  autorId: number;
  autorNombre: string;
  motivoInicial?: MotivoId;
  // En la cola de denuncias se puede descartar; en el chat no hay denuncia que descartar.
  conDescartar: boolean;
  onListo: (resumen: string) => void;
  // Denuncias de publicaciones, comentarios, historias y perfiles: resuelven por otra ruta
  // y, en un perfil, no hay nada que ocultar (`puedeOcultar: false`).
  ejecutar?: (datos: DatosModeracion) => Promise<unknown>;
  contenido?: { puedeOcultar: boolean; esInsignia?: boolean };
}) {
  const puedeOcultar = contenido?.puedeOcultar ?? true;
  const esContenido = !!ejecutar;
  const [motivo, setMotivo] = useState<MotivoId>(motivoInicial ?? "insultos");
  const [detalle, setDetalle] = useState("");
  const [dias, setDias] = useState<number>(7);
  const [borrar, setBorrar] = useState(false);
  const [historial, setHistorial] = useState<HistorialConvivencia | null>(null);
  const [confirmando, setConfirmando] = useState<"suspender" | "eliminar" | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    historialConvivencia(autorId, token).then(setHistorial, () => setHistorial(null));
  }, [autorId, token]);

  const detalleOk = motivo !== "otro" || detalle.trim().length >= 3;
  const sugiereSuspender = (historial?.advertencias ?? 0) >= ADVERTENCIAS_ANTES_DE_SUSPENDER;
  const proxima = (historial?.advertencias ?? 0) + 1;

  async function aplicar(accion: AccionModeracion, resumen: string) {
    setTrabajando(true);
    setError("");
    try {
      const sanciona = accion === "advertir" || accion === "suspender" || accion === "eliminar";
      const datos: DatosModeracion = {
        accion,
        ...(sanciona ? { motivo, ...(detalle.trim() ? { detalle: detalle.trim() } : {}) } : {}),
        ...(accion === "suspender" ? { dias } : {}),
        ...(sanciona && borrar && puedeOcultar ? { borrarMensaje: true } : {}),
      };
      if (ejecutar) await ejecutar(datos);
      else await moderarMensaje(mensajeId, datos, token);
      onListo(resumen);
    } catch (e) {
      setError(mensajeDeError(e));
      setConfirmando(null);
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-xs text-text-secondary">
        {autorNombre}: {historial ? `${historial.advertencias} advertencias · ${historial.suspensiones} suspensiones` : "…"}
      </p>
      {sugiereSuspender && (
        <p className="text-xs text-fill-warning">
          Ya tiene {historial?.advertencias} advertencias: la norma sugiere suspender.
        </p>
      )}

      <label className="flex flex-col gap-1 text-xs text-text-secondary">
        Motivo
        <select
          value={motivo}
          onChange={(e) => setMotivo(e.target.value as MotivoId)}
          className="rounded-app border border-border bg-surface-2 px-2 py-2 text-sm text-text-primary"
        >
          {MOTIVOS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre}
            </option>
          ))}
        </select>
      </label>
      {motivo === "otro" && (
        <input
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          maxLength={200}
          placeholder="Cuenta brevemente qué pasó"
          className="rounded-app border border-border bg-surface-2 px-2 py-2 text-sm text-text-primary"
        />
      )}

      {puedeOcultar && (
        <label className="flex items-center gap-2 text-xs text-text-secondary">
          <input type="checkbox" checked={borrar} onChange={(e) => setBorrar(e.target.checked)} />
          {contenido?.esInsignia
            ? "También quitar la insignia de su grupo"
            : esContenido
              ? "También ocultar el contenido (se borra)"
              : "También borrar el mensaje para todos"}
        </label>
      )}

      {confirmando === null ? (
        <div className="flex flex-col gap-2">
          {conDescartar && (
            <button
              type="button"
              className={BOTON}
              disabled={trabajando}
              onClick={() => void aplicar("descartar", "Denuncia descartada.")}
            >
              Descartar denuncia
            </button>
          )}
          {puedeOcultar && (
            <button
              type="button"
              className={BOTON}
              disabled={trabajando}
              onClick={() =>
                void aplicar(
                  "solo_borrar",
                  contenido?.esInsignia ? "Insignia quitada." : esContenido ? "Contenido ocultado." : "Mensaje borrado.",
                )
              }
            >
              {contenido?.esInsignia
                ? "Quitar la insignia del grupo"
                : esContenido
                  ? "Ocultar el contenido"
                  : "Solo borrar el mensaje"}
            </button>
          )}
          <button
            type="button"
            className="btn-hero rounded-app px-3 py-2.5 text-sm disabled:opacity-50"
            disabled={trabajando || !detalleOk}
            onClick={() => void aplicar("advertir", `Advertencia enviada a ${autorNombre}.`)}
          >
            Enviar advertencia (n.º {proxima} de {ADVERTENCIAS_ANTES_DE_SUSPENDER})
          </button>
          <div className="flex gap-2">
            <select
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
              aria-label="Días de suspensión"
              className="rounded-app border border-border bg-surface-2 px-2 py-2 text-sm text-text-primary"
            >
              {DIAS_SUSPENSION.map((d) => (
                <option key={d} value={d}>
                  {d} {d === 1 ? "día" : "días"}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="flex-1 rounded-app bg-amber-700 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              disabled={trabajando || !detalleOk}
              onClick={() => setConfirmando("suspender")}
            >
              Suspender cuenta
            </button>
          </div>
          <button
            type="button"
            className="rounded-app bg-red-800 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            disabled={trabajando || !detalleOk}
            onClick={() => setConfirmando("eliminar")}
          >
            Eliminar de la app
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-app border border-fill-warning/50 bg-fill-warning/10 p-3">
          <p className="text-sm text-text-primary">
            {confirmando === "suspender"
              ? `¿Suspender a ${autorNombre} por ${dias} ${dias === 1 ? "día" : "días"}? No podrá entrar a la app hasta que termine.`
              : `¿Eliminar a ${autorNombre} de la app? Su cuenta queda anonimizada y no se puede deshacer.`}
          </p>
          <div className="flex gap-2">
            <button type="button" className={`${BOTON} flex-1`} onClick={() => setConfirmando(null)} disabled={trabajando}>
              Cancelar
            </button>
            <button
              type="button"
              className="flex-1 rounded-app bg-red-800 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              disabled={trabajando}
              onClick={() =>
                void (confirmando === "suspender"
                  ? aplicar("suspender", `${autorNombre} quedó suspendido por ${dias} ${dias === 1 ? "día" : "días"}.`)
                  : aplicar("eliminar", `${autorNombre} fue eliminado de la app.`))
              }
            >
              {trabajando ? "Aplicando..." : confirmando === "suspender" ? "Sí, suspender" : "Sí, eliminar"}
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-fill-warning">{error}</p>}
    </div>
  );
}
