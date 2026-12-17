"use client";

// Ficha de una ruta de la comunidad: datos, valoración, comentarios y acciones.
import { useState } from "react";
import { IconDots, IconInfoCircle, IconShare } from "@tabler/icons-react";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import { compartirConLink } from "@/lib/compartir";
import { mensajeDe } from "@/lib/reportes";
import {
  ASPECTOS,
  ETIQUETAS_RUTA,
  nombreEtiqueta,
  type Aspecto,
  colorDificultad,
  denunciarComentario,
  denunciarRuta,
  marcarFavorita,
  MOTIVOS_DENUNCIA_COMENTARIO,
  MOTIVOS_DENUNCIA_RUTA,
  nombreDificultad,
  nombreSuperficie,
  quitarValoracion,
  SATISFACCION,
  valorarRuta,
  type RutaDetalle,
} from "@/lib/rutasComunidad";

const PRINCIPAL = "mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black disabled:opacity-50";
const SECUNDARIO = "w-full py-2.5 text-xs text-text-secondary";
const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";
const ELEGIDA = "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]";
const ACCION = `min-h-11 flex-1 px-1 py-2 ${OPCION}`;
const PRINCIPAL_FILA = "min-h-11 flex-[2] rounded-xl bg-text-accent px-2 py-2 text-sm font-extrabold text-black active:scale-95";
const FILA = `flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-[13px] ${OPCION}`;
const CHIP = "rounded-full border border-border-accent px-2.5 py-1 text-xs";
const TITULO ="pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";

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
  const [satisfaccion, setSatisfaccion] = useState(ruta.miValoracion?.satisfaccion ?? 0);
  const [comentario, setComentario] = useState(ruta.miValoracion?.comentario ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [denuncia, setDenuncia] = useState<Denuncia>(null);
  const [verFoto, setVerFoto] = useState(false);
  const [vista, setVista] = useState<"ficha" | "valorar">("ficha");
  const [verComentarios, setVerComentarios] = useState(false);
  const [aspectos, setAspectos] = useState<Partial<Record<Aspecto, number>>>({
    pavimento: ruta.miValoracion?.pavimento ?? undefined,
    trafico: ruta.miValoracion?.trafico ?? undefined,
    bajadas: ruta.miValoracion?.bajadas ?? undefined,
  });
  const [etiquetas, setEtiquetas] = useState<string[]>(ruta.miValoracion?.etiquetas ?? []);
  const [verCampoComentario, setVerCampoComentario] = useState(Boolean(ruta.miValoracion?.comentario));
  const [verInfo, setVerInfo] = useState(false);
  const [verMenu, setVerMenu] = useState(false);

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
      // El servidor aún exige estrellas (1 a 5): se derivan de la carita elegida.
      await valorarRuta(
        ruta.id,
        {
          estrellas: satisfaccion,
          satisfaccion,
          comentario: comentario.trim() || undefined,
          pavimento: aspectos.pavimento,
          trafico: aspectos.trafico,
          bajadas: aspectos.bajadas,
          etiquetas: etiquetas.length > 0 ? etiquetas : undefined,
        },
        token,
      );
      await onCambio();
      setVista("ficha");
    }, "Tu valoración quedó guardada.");

  const eliminar = () =>
    hacer(async () => {
      await quitarValoracion(ruta.id, token);
      setSatisfaccion(0);
      setComentario("");
      setAspectos({});
      setEtiquetas([]);
      setVerCampoComentario(false);
      await onCambio();
      setVista("ficha");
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

  if (vista === "valorar") {
    return (
      <Hoja titulo="Valorar" onCerrar={() => setVista("ficha")}>
        <h2 className="text-base font-bold text-text-primary">Valorar esta ruta</h2>
        <p className="text-xs text-text-secondary">{ruta.nombre}</p>
        <h3 className={TITULO}>¿Cómo te fue?</h3>
        <div className="flex gap-1">
          {SATISFACCION.map((s, i) => (
            <button
              key={s.nombre}
              type="button"
              aria-pressed={satisfaccion === i + 1}
              aria-label={s.nombre}
              onClick={() => setSatisfaccion(i + 1)}
              className={`flex-1 py-2.5 ${OPCION} ${satisfaccion === i + 1 ? ELEGIDA : ""}`}
            >
              <span className="block text-xl leading-none">{s.emoji}</span>
              <span className="block pt-0.5 text-[10px] leading-tight">{s.nombre}</span>
            </button>
          ))}
        </div>
        <h3 className={TITULO}>Cuéntanos más · opcional</h3>
        <div className="flex flex-col gap-1.5">
          {ASPECTOS.map((a) => (
            <div key={a.clave} role="group" aria-label={a.nombre} className="flex items-center gap-2">
              <span className="w-[4.5rem] shrink-0 text-xs text-text-primary">{a.nombre}</span>
              <div className="flex flex-1 gap-1">
                {a.opciones.map((o) => (
                  <button
                    key={o.valor}
                    type="button"
                    aria-pressed={aspectos[a.clave] === o.valor}
                    // Tocar la respuesta elegida la quita: contestar es opcional.
                    onClick={() => setAspectos((p) => ({ ...p, [a.clave]: p[a.clave] === o.valor ? undefined : o.valor }))}
                    className={`min-h-9 flex-1 rounded-full px-1 py-1.5 ${OPCION} ${aspectos[a.clave] === o.valor ? ELEGIDA : ""}`}
                  >
                    {o.nombre}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <h3 className={TITULO}>Lo que encontré</h3>
        <div className="flex flex-wrap gap-1.5">
          {ETIQUETAS_RUTA.map((e) => {
            const puesta = etiquetas.includes(e.clave);
            return (
              <button
                key={e.clave}
                type="button"
                aria-pressed={puesta}
                onClick={() => setEtiquetas((p) => (p.includes(e.clave) ? p.filter((x) => x !== e.clave) : [...p, e.clave]))}
                className={`min-h-9 rounded-full px-3 py-1.5 ${OPCION} ${puesta ? ELEGIDA : ""}`}
              >
                {e.nombre}
              </button>
            );
          })}
        </div>
        {verCampoComentario ? (
          <textarea
            rows={3}
            maxLength={500}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="Comenta el recorrido, el pavimento, la seguridad… (opcional)"
            className="mt-3 w-full resize-none rounded-xl border border-border-accent bg-surface-2 px-3 py-2 text-[13px] text-text-primary"
          />
        ) : (
          <button type="button" className={`${FILA} mt-3 text-text-secondary`} onClick={() => setVerCampoComentario(true)}>
            <span>＋ Agregar un comentario</span>
          </button>
        )}
        {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
        <button type="button" className={PRINCIPAL} disabled={ocupado || satisfaccion === 0} onClick={() => void guardar()}>
          {ruta.miValoracion ? "Guardar cambios" : "Enviar valoración"}
        </button>
        {ruta.miValoracion && (
          <button type="button" className={SECUNDARIO} disabled={ocupado} onClick={() => void eliminar()}>
            Eliminar mi valoración
          </button>
        )}
      <div aria-hidden="true" className="h-14" />
      </Hoja>
    );
  }

  const color = colorDificultad(ruta.dificultad);
  const km = ruta.distanciaKm.toFixed(1).replace(".", ",");
  return (
    <Hoja titulo={ruta.nombre} onCerrar={onCerrar}>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-base font-bold leading-tight text-text-primary">{ruta.nombre}</h2>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
          style={{ borderColor: color, color }}
        >
          {nombreDificultad(ruta.dificultad)}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-text-primary">
        <span className={CHIP}>
          <b>{km}</b> km
        </span>
        <span className={CHIP}>{nombreSuperficie(ruta.superficie)}</span>
        <span className={CHIP}>
          {ruta.satisfechos == null ? (
            <span className="text-text-secondary">Sin valoraciones</span>
          ) : (
            <>
              😊 <b>{ruta.satisfechos}%</b> · {ruta.cantidad}
            </>
          )}
        </span>
        <button
          type="button"
          aria-label="Más información de esta ruta"
          aria-expanded={verInfo}
          onClick={() => setVerInfo((v) => !v)}
          className={`flex h-7 w-7 items-center justify-center rounded-full border text-text-secondary ${verInfo ? "border-text-accent text-text-accent" : "border-border-accent"}`}
        >
          <IconInfoCircle size={16} />
        </button>
      </div>
      {verInfo && (
        <p className="mt-2 rounded-xl border border-border px-3 py-2 text-[11px] leading-snug text-text-secondary">
          El inicio y el final de la ruta no se muestran, por privacidad de quien la publicó. Es orientativa: no garantiza que sea segura.
        </p>
      )}

      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-secondary">
        <span
          aria-hidden="true"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-text-accent text-[10px] font-extrabold text-black"
        >
          {(ruta.propia ? "T" : ruta.autor.trim().charAt(0) || "?").toUpperCase()}
        </span>
        <span className="truncate">{ruta.propia ? "Tu ruta" : `Por ${ruta.autor}`}</span>
      </p>

      {ruta.fotoMini && ruta.foto && (
        <>
          <button type="button" className="mt-3 block w-full overflow-hidden rounded-xl border border-border-accent" onClick={() => setVerFoto(true)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ruta.fotoMini} alt="Foto de la ruta" loading="lazy" decoding="async" className="h-28 w-full object-cover" />
          </button>
          {verFoto && (
            <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-black/90 p-3" onClick={() => setVerFoto(false)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ruta.foto} alt="Foto de la ruta ampliada" className="max-h-full max-w-full rounded-lg object-contain" />
            </div>
          )}
        </>
      )}

      <p className="mt-3 whitespace-pre-line text-sm text-text-primary">{ruta.descripcion}</p>

      {ruta.aspectos && ASPECTOS.some((a) => ruta.aspectos?.[a.clave]) && (
        <div className="mt-3 flex gap-1.5" aria-label="Lo que dice la comunidad">
          {ASPECTOS.map((a) => {
            const r = ruta.aspectos?.[a.clave];
            const op = r ? a.opciones.find((o) => o.valor === r.valor) : undefined;
            return (
              <div key={a.clave} className="min-w-0 flex-1 rounded-xl border border-border px-1 py-1.5 text-center">
                <b className="block truncate text-[13px] text-text-primary">
                  {op ? (
                    <>
                      <i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: op.color }} />
                      {op.nombre}
                    </>
                  ) : (
                    <span className="font-normal text-text-secondary">—</span>
                  )}
                </b>
                <span className="block text-[11px] leading-tight text-text-secondary">
                  {a.nombre}
                  {r ? ` (${r.cantidad})` : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {ruta.etiquetas && ruta.etiquetas.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ruta.etiquetas.map((e) => (
            <span key={e.clave} className="rounded-full border border-border px-2.5 py-1 text-[11px] text-text-primary">
              {nombreEtiqueta(e.clave)} <span className="text-text-secondary">· {e.cantidad}</span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 flex gap-1.5">
        <button type="button" onClick={onVerTrazado} className={PRINCIPAL_FILA}>
          Ver trazado
        </button>
        <button
          type="button"
          disabled={ocupado}
          aria-pressed={ruta.favorita}
          aria-label={ruta.favorita ? "Quitar de favoritas" : "Agregar a favoritas"}
          onClick={() => void hacer(async () => { await marcarFavorita(ruta.id, !ruta.favorita, token); await onCambio(); })}
          className={`${ACCION} w-12 flex-none text-base ${ruta.favorita ? ELEGIDA : ""}`}
        >
          {ruta.favorita ? "★" : "☆"}
        </button>
        <button
          type="button"
          disabled={ocupado}
          aria-label="Compartir"
          onClick={() => void compartir()}
          className={`${ACCION} flex w-12 flex-none items-center justify-center`}
        >
          <IconShare size={18} />
        </button>
        {!ruta.propia && (
          <button
            type="button"
            aria-label="Más opciones"
            aria-expanded={verMenu}
            onClick={() => setVerMenu((v) => !v)}
            className={`${ACCION} flex w-12 flex-none items-center justify-center ${verMenu ? ELEGIDA : ""}`}
          >
            <IconDots size={18} />
          </button>
        )}
      </div>
      {verMenu && !ruta.propia && (
        <button
          type="button"
          className={`${FILA} mt-2`}
          onClick={() => {
            setVerMenu(false);
            setDenuncia({ tipo: "ruta" });
          }}
        >
          <span>Reportar un problema con esta ruta</span>
          <span aria-hidden="true" className="text-text-secondary">›</span>
        </button>
      )}

      <button
        type="button"
        aria-expanded={verComentarios}
        onClick={() => setVerComentarios((v) => !v)}
        className={`${FILA} mt-3`}
      >
        <span>
          Comentarios <span className="text-text-secondary">({ruta.comentarios.length})</span>
        </span>
        <span aria-hidden="true" className="text-text-secondary">{verComentarios ? "⌃" : "›"}</span>
      </button>
      {verComentarios && (
        <div className="pt-2">
          {ruta.comentarios.length === 0 && <p className="text-xs text-text-secondary">Aún no hay comentarios.</p>}
          <ul className="flex flex-col gap-2">
            {ruta.comentarios.map((c) => (
              <li key={c.id} className="rounded-xl border border-border px-3 py-2">
                <p className="text-xs text-text-secondary">
                  <b className="text-text-primary">{c.propio ? "Tú" : c.autor}</b> · {SATISFACCION[c.satisfaccion - 1]?.emoji}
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
        </div>
      )}

      {!ruta.propia && (
        <>
          <h3 className={TITULO}>{ruta.miValoracion ? "Tu valoración" : "¿Cómo te fue?"}</h3>
          <div className="flex gap-1">
            {SATISFACCION.map((s, i) => (
              <button
                key={s.nombre}
                type="button"
                aria-label={s.nombre}
                aria-pressed={ruta.miValoracion?.satisfaccion === i + 1}
                onClick={() => {
                  setSatisfaccion(i + 1);
                  setVista("valorar");
                }}
                className={`flex-1 py-2 text-xl leading-none ${OPCION} ${ruta.miValoracion?.satisfaccion === i + 1 ? ELEGIDA : ""}`}
              >
                {s.emoji}
              </button>
            ))}
          </div>
        </>
      )}
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <div aria-hidden="true" className="h-14" />
    </Hoja>
  );
}
