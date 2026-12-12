"use client";

// Ficha de una ruta de la comunidad: datos, valoración, comentarios y acciones.
import { useState } from "react";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import { compartirConLink } from "@/lib/compartir";
import { mensajeDe } from "@/lib/reportes";
import {
  colorDificultad,
  denunciarComentario,
  denunciarRuta,
  ESTRELLAS,
  marcarFavorita,
  MOTIVOS_DENUNCIA_COMENTARIO,
  MOTIVOS_DENUNCIA_RUTA,
  nombreDificultad,
  nombreSuperficie,
  quitarValoracion,
  SATISFACCION,
  textoPromedio,
  valorarRuta,
  type RutaDetalle,
} from "@/lib/rutasComunidad";

const PRINCIPAL = "mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black disabled:opacity-50";
const SECUNDARIO = "w-full py-2.5 text-xs text-text-secondary";
const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";
const ELEGIDA = "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]";
const ACCION = `min-h-11 flex-1 px-1 py-2 ${OPCION}`;
const TITULO = "pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";

type Denuncia = { tipo: "ruta" } | { tipo: "comentario"; id: number } | null;

export function FichaRuta({
  ruta,
  token,
  onCerrar,
  onVerTrazado,
  onCambio,
}: {
  ruta: RutaDetalle;
  token: string;
  onCerrar: () => void;
  onVerTrazado: () => void;
  onCambio: () => Promise<void>;
}) {
  const [estrellas, setEstrellas] = useState(ruta.miValoracion?.estrellas ?? 0);
  const [satisfaccion, setSatisfaccion] = useState(ruta.miValoracion?.satisfaccion ?? 0);
  const [comentario, setComentario] = useState(ruta.miValoracion?.comentario ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [denuncia, setDenuncia] = useState<Denuncia>(null);
  const [verFoto, setVerFoto] = useState(false);

  async function hacer(accion: () => Promise<void>, exito?: string) {
    setOcupado(true);
    setAviso(null);
    try {
      await accion();
      if (exito) setAviso(exito);
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setOcupado(false);
    }
  }

  const compartir = () =>
    hacer(async () => {
      const texto = `${ruta.nombre} · ${ruta.distanciaKm.toFixed(1).replace(".", ",")} km · ${nombreDificultad(ruta.dificultad)}. Una ruta de la comunidad de Legión Roller.`;
      try {
        await compartirConLink(ruta.nombre, texto, `${window.location.origin}/mapa`);
      } catch {
        // La persona cerró el selector de compartir: no es un error.
      }
    });

  const guardar = () =>
    hacer(async () => {
      await valorarRuta(
        ruta.id,
        { estrellas, satisfaccion, comentario: comentario.trim() || undefined },
        token,
      );
      await onCambio();
    }, "Tu valoración quedó guardada.");

  const eliminar = () =>
    hacer(async () => {
      await quitarValoracion(ruta.id, token);
      setEstrellas(0);
      setSatisfaccion(0);
      setComentario("");
      await onCambio();
    }, "Se eliminó tu valoración.");

  const enviarDenuncia = (motivo: string) =>
    hacer(async () => {
      if (!denuncia) return;
      if (denuncia.tipo === "ruta") await denunciarRuta(ruta.id, motivo, token);
      else await denunciarComentario(denuncia.id, motivo, token);
      setDenuncia(null);
    }, "Gracias. El equipo moderador lo revisará.");

  if (denuncia) {
    const motivos = denuncia.tipo === "ruta" ? MOTIVOS_DENUNCIA_RUTA : MOTIVOS_DENUNCIA_COMENTARIO;
    return (
      <Hoja titulo="Denunciar" onCerrar={() => setDenuncia(null)}>
        <h2 className="text-base font-bold text-text-primary">
          {denuncia.tipo === "ruta" ? "Denunciar esta ruta" : "Denunciar este comentario"}
        </h2>
        <p className="text-xs text-text-secondary">Elige el motivo. Tu denuncia es anónima para la comunidad.</p>
        <div className="mt-2 flex flex-col gap-1.5">
          {motivos.map((m) => (
            <button key={m} type="button" disabled={ocupado} onClick={() => void enviarDenuncia(m)} className={`min-h-11 px-3 py-2 text-left ${OPCION}`}>
              {m}
            </button>
          ))}
        </div>
        {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
        <button type="button" className={SECUNDARIO} onClick={() => setDenuncia(null)}>
          Cancelar
        </button>
      </Hoja>
    );
  }

  const color = colorDificultad(ruta.dificultad);
  return (
    <Hoja titulo={ruta.nombre} onCerrar={onCerrar}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-tight text-text-primary">{ruta.nombre}</h2>
          <p className="text-xs text-text-secondary">
            {ruta.propia ? "Tu ruta" : `Por ${ruta.autor}`} · {ruta.distanciaKm.toFixed(1).replace(".", ",")} km
          </p>
        </div>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
          style={{ borderColor: color, color }}
        >
          {nombreDificultad(ruta.dificultad)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-primary">
        <span>
          <b>{textoPromedio(ruta.promedio, ruta.cantidad)}</b>
        </span>
        <span>{ruta.satisfechos == null ? "" : `😊 ${ruta.satisfechos}% satisfechos`}</span>
        <span className="text-text-secondary">Superficie: {nombreSuperficie(ruta.superficie)}</span>
      </div>

      {ruta.fotoMini && ruta.foto && (
        <>
          <button type="button" className="mt-2 block w-full overflow-hidden rounded-xl border border-border-accent" onClick={() => setVerFoto(true)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ruta.fotoMini} alt="Foto de la ruta" loading="lazy" decoding="async" className="h-32 w-full object-cover" />
          </button>
          {verFoto && (
            <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-black/90 p-3" onClick={() => setVerFoto(false)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ruta.foto} alt="Foto de la ruta ampliada" className="max-h-full max-w-full rounded-lg object-contain" />
            </div>
          )}
        </>
      )}

      <p className="mt-2 whitespace-pre-line text-sm text-text-primary">{ruta.descripcion}</p>
      <h3 className={TITULO}>Recomendaciones de seguridad</h3>
      <p className="whitespace-pre-line text-sm text-text-primary">{ruta.recomendaciones}</p>
      <p className="pt-2 text-[11px] text-text-secondary">
        El inicio y el final de la ruta no se muestran, por privacidad de quien la publicó. Es orientativa: no garantiza que sea segura.
      </p>

      <div className="mt-3 flex gap-1.5">
        <button
          type="button"
          disabled={ocupado}
          aria-pressed={ruta.favorita}
          onClick={() => void hacer(async () => { await marcarFavorita(ruta.id, !ruta.favorita, token); await onCambio(); })}
          className={`${ACCION} ${ruta.favorita ? ELEGIDA : ""}`}
        >
          {ruta.favorita ? "★ Favorita" : "☆ Favorito"}
        </button>
        <button type="button" disabled={ocupado} onClick={() => void compartir()} className={ACCION}>
          Compartir
        </button>
        <button type="button" onClick={onVerTrazado} className={ACCION}>
          Ver trazado
        </button>
      </div>

      <h3 className={TITULO}>Valoración</h3>
      {ruta.propia ? (
        <p className="text-xs text-text-secondary">No puedes valorar tu propia ruta.</p>
      ) : (
        <>
          <p className="pb-1 text-xs text-text-secondary">Calidad de la ruta</p>
          <div className="flex gap-1">
            {ESTRELLAS.map((nombre, i) => (
              <button
                key={nombre}
                type="button"
                aria-pressed={estrellas === i + 1}
                aria-label={`${i + 1} de 5: ${nombre}`}
                onClick={() => setEstrellas(i + 1)}
                className={`flex-1 py-2 ${OPCION} ${estrellas === i + 1 ? ELEGIDA : ""}`}
              >
                <span className="block text-base leading-none">{estrellas >= i + 1 ? "★" : "☆"}</span>
                <span className="block pt-0.5 text-[10px] leading-tight">{nombre}</span>
              </button>
            ))}
          </div>
          <p className="pb-1 pt-2 text-xs text-text-secondary">Nivel de satisfacción</p>
          <div className="flex gap-1">
            {SATISFACCION.map((s, i) => (
              <button
                key={s.nombre}
                type="button"
                aria-pressed={satisfaccion === i + 1}
                aria-label={s.nombre}
                onClick={() => setSatisfaccion(i + 1)}
                className={`flex-1 py-2 ${OPCION} ${satisfaccion === i + 1 ? ELEGIDA : ""}`}
              >
                <span className="block text-xl leading-none">{s.emoji}</span>
                <span className="block pt-0.5 text-[10px] leading-tight">{s.nombre}</span>
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            maxLength={500}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="Comenta el recorrido, el pavimento, la seguridad… (opcional)"
            className="mt-2 w-full resize-none rounded-xl border border-border-accent bg-surface-2 px-3 py-2 text-[13px] text-text-primary"
          />
          <button type="button" className={PRINCIPAL} disabled={ocupado || estrellas === 0 || satisfaccion === 0} onClick={() => void guardar()}>
            {ruta.miValoracion ? "Guardar cambios" : "Enviar valoración"}
          </button>
          {ruta.miValoracion && (
            <button type="button" className={SECUNDARIO} disabled={ocupado} onClick={() => void eliminar()}>
              Eliminar mi valoración
            </button>
          )}
        </>
      )}
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}

      <h3 className={TITULO}>Comentarios ({ruta.comentarios.length})</h3>
      {ruta.comentarios.length === 0 && <p className="text-xs text-text-secondary">Aún no hay comentarios.</p>}
      <ul className="flex flex-col gap-2">
        {ruta.comentarios.map((c) => (
          <li key={c.id} className="rounded-xl border border-border px-3 py-2">
            <p className="text-xs text-text-secondary">
              <b className="text-text-primary">{c.propio ? "Tú" : c.autor}</b> · {"★".repeat(c.estrellas)} · {SATISFACCION[c.satisfaccion - 1]?.emoji}
            </p>
            <p className="text-sm text-text-primary">{c.comentario}</p>
            {!c.propio && (
              <button type="button" className="py-1 text-[11px] text-text-secondary underline" onClick={() => setDenuncia({ tipo: "comentario", id: c.id })}>
                Denunciar
              </button>
            )}
          </li>
        ))}
      </ul>

      {!ruta.propia && (
        <button type="button" className={`${SECUNDARIO} mt-1`} onClick={() => setDenuncia({ tipo: "ruta" })}>
          Reportar un problema con esta ruta
        </button>
      )}
      <button type="button" className={SECUNDARIO} onClick={onCerrar}>
        Cerrar
      </button>
    </Hoja>
  );
}
