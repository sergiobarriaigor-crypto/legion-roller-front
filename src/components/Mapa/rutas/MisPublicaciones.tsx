"use client";

// «Mis publicaciones» dentro de Mis rutas: cupos, estado, valoraciones y comentarios.
import { useState } from "react";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import { mensajeDe } from "@/lib/reportes";
import {
  corregirRuta,
  DIFICULTADES,
  ESTADOS,
  nombreDificultad,
  nombreSuperficie,
  retirarRuta,
  SUPERFICIES,
  textoPromedio,
  type Dificultad,
  type PublicacionMia,
  type Superficie,
} from "@/lib/rutasComunidad";

const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";
const ELEGIDA = "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]";
const TITULO = "pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";
const CAMPO = "w-full rounded-xl border border-border-accent bg-surface-2 px-3 py-2 text-[13px] text-text-primary";

function Corregir({ ruta, token, onCerrar, onListo }: { ruta: PublicacionMia; token: string; onCerrar: () => void; onListo: () => void }) {
  const [nombre, setNombre] = useState(ruta.nombre);
  const [descripcion, setDescripcion] = useState(ruta.descripcion);
  const [dificultad, setDificultad] = useState<Dificultad>(ruta.dificultad);
  const [superficie, setSuperficie] = useState<Superficie>(ruta.superficie);
  const [recomendaciones, setRecomendaciones] = useState(ruta.recomendaciones);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const completo = nombre.trim().length >= 3 && descripcion.trim().length >= 10 && recomendaciones.trim().length >= 5;

  async function enviar() {
    setEnviando(true);
    setAviso(null);
    try {
      await corregirRuta(ruta.id, { nombre: nombre.trim(), descripcion: descripcion.trim(), dificultad, superficie, recomendaciones: recomendaciones.trim() }, token);
      onListo();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Hoja titulo="Corregir ruta" onCerrar={onCerrar}>
      <h2 className="text-base font-bold text-text-primary">Corregir tu ruta</h2>
      {ruta.mensajeAdmin && <p className="mt-1 rounded-xl border border-text-accent px-3 py-2 text-xs text-text-primary">Pedido del administrador: {ruta.mensajeAdmin}</p>}
      <h3 className={TITULO}>Nombre</h3>
      <input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} className={CAMPO} />
      <h3 className={TITULO}>Descripción</h3>
      <textarea rows={3} maxLength={600} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className={`${CAMPO} resize-none`} />
      <h3 className={TITULO}>Dificultad</h3>
      <div className="flex gap-1.5">
        {DIFICULTADES.map((d) => (
          <button key={d.valor} type="button" aria-pressed={dificultad === d.valor} onClick={() => setDificultad(d.valor)} className={`min-h-11 flex-1 px-1 py-2 ${OPCION} ${dificultad === d.valor ? ELEGIDA : ""}`}>
            {dificultad === d.valor && <span aria-hidden="true">✓ </span>}
            {d.nombre}
          </button>
        ))}
      </div>
      <h3 className={TITULO}>Superficie</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {SUPERFICIES.map((s) => (
          <button key={s.valor} type="button" aria-pressed={superficie === s.valor} onClick={() => setSuperficie(s.valor)} className={`min-h-11 px-1 py-2 ${OPCION} ${superficie === s.valor ? ELEGIDA : ""}`}>
            {superficie === s.valor && <span aria-hidden="true">✓ </span>}
            {s.nombre}
          </button>
        ))}
      </div>
      <h3 className={TITULO}>Recomendaciones de seguridad</h3>
      <textarea rows={2} maxLength={600} value={recomendaciones} onChange={(e) => setRecomendaciones(e.target.value)} className={`${CAMPO} resize-none`} />
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <button type="button" disabled={enviando || !completo} onClick={() => void enviar()} className="mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black disabled:opacity-50">
        {enviando ? "Enviando…" : "Enviar de nuevo a revisión"}
      </button>
      <button type="button" className="w-full py-2.5 text-xs text-text-secondary" onClick={onCerrar}>
        Cancelar
      </button>
    </Hoja>
  );
}

function Tarjeta({ ruta, token, onCambio }: { ruta: PublicacionMia; token: string; onCambio: () => Promise<void> }) {
  const [comentarios, setComentarios] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const estado = ESTADOS[ruta.estado];
  const activa = ruta.estado === "pendiente" || ruta.estado === "aprobada" || ruta.estado === "correccion";

  async function retirar() {
    setOcupado(true);
    setAviso(null);
    try {
      await retirarRuta(ruta.id, token);
      await onCambio();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  }

  return (
    <li className="flex flex-col gap-1.5 rounded-app border border-border px-3 py-2.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-text-primary">{ruta.nombre}</p>
          <p className="text-xs text-text-secondary">
            {ruta.distanciaKm.toFixed(1).replace(".", ",")} km · {nombreDificultad(ruta.dificultad)} · {nombreSuperficie(ruta.superficie)}
          </p>
        </div>
        <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold" style={{ borderColor: estado.color, color: estado.color }}>
          {estado.nombre}
        </span>
      </div>

      {ruta.mensajeAdmin && (ruta.estado === "correccion" || ruta.estado === "rechazada" || ruta.estado === "retirada") && (
        <p className="rounded-xl border border-border-accent px-2.5 py-1.5 text-xs text-text-primary">Mensaje del administrador: {ruta.mensajeAdmin}</p>
      )}

      {ruta.estado === "aprobada" && (
        <p className="text-xs text-text-primary">
          <b>{textoPromedio(ruta.promedio, ruta.cantidad)}</b>
          {ruta.satisfechos != null && ` · 😊 ${ruta.satisfechos}% satisfechos`}
        </p>
      )}

      {ruta.comentarios.length > 0 && (
        <>
          <button type="button" className="w-fit py-1 text-xs text-text-accent underline" onClick={() => setComentarios((v) => !v)}>
            {comentarios ? "Ocultar comentarios" : `Ver comentarios (${ruta.comentarios.length})`}
          </button>
          {comentarios && (
            <ul className="flex flex-col gap-1.5">
              {ruta.comentarios.map((c, i) => (
                <li key={i} className="rounded-xl bg-surface-2 px-2.5 py-1.5 text-xs text-text-primary">
                  <b>{c.autor}</b> · {"★".repeat(c.estrellas)}
                  <br />
                  {c.comentario}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {activa && (
        <div className="flex gap-1.5 pt-0.5">
          {ruta.estado === "correccion" && (
            <button type="button" className={`min-h-10 flex-1 px-2 py-2 ${OPCION}`} onClick={() => setCorrigiendo(true)}>
              Corregir
            </button>
          )}
          {confirmando ? (
            <>
              <button type="button" disabled={ocupado} className={`min-h-10 flex-1 px-2 py-2 ${OPCION} !border-fill-warning text-fill-warning`} onClick={() => void retirar()}>
                Sí, retirar
              </button>
              <button type="button" className={`min-h-10 flex-1 px-2 py-2 ${OPCION}`} onClick={() => setConfirmando(false)}>
                No
              </button>
            </>
          ) : (
            <button type="button" className={`min-h-10 flex-1 px-2 py-2 ${OPCION}`} onClick={() => setConfirmando(true)}>
              Retirar
            </button>
          )}
        </div>
      )}
      {confirmando && <p className="text-[11px] text-text-secondary">Se saca del mapa y se libera el cupo. Tu recorrido guardado no se borra.</p>}
      {aviso && <p className="text-xs text-fill-warning">{aviso}</p>}

      {corrigiendo && (
        <Corregir
          ruta={ruta}
          token={token}
          onCerrar={() => setCorrigiendo(false)}
          onListo={() => {
            setCorrigiendo(false);
            void onCambio();
          }}
        />
      )}
    </li>
  );
}

export function MisPublicaciones({
  datos,
  token,
  onCambio,
}: {
  datos: { cupos: { usados: number; maximo: number }; rutas: PublicacionMia[] } | null;
  token: string;
  onCambio: () => Promise<void>;
}) {
  if (!datos) return <p className="text-xs text-text-secondary">Cargando…</p>;
  const { usados, maximo } = datos.cupos;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-text-primary">
        Cupos usados: <b>{usados}/{maximo}</b>
        <span className="text-text-secondary"> · las rechazadas y retiradas no ocupan cupo</span>
      </p>
      {datos.rutas.length === 0 && (
        <p className="text-xs text-text-secondary">
          Aún no publicas ninguna ruta. Abre un recorrido y toca «Publicar en Mapa Roller».
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {datos.rutas.map((r) => (
          <Tarjeta key={r.id} ruta={r} token={token} onCambio={onCambio} />
        ))}
      </ul>
    </div>
  );
}
