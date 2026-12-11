"use client";

// Hojas que suben desde abajo: normas, nuevo reporte, detalle y denuncia.
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  CATEGORIAS,
  COLOR_BUENO,
  colorDe,
  GRAVEDADES,
  MOTIVOS_DENUNCIA,
  svgDe,
  TIPOS,
  type Gravedad,
  type Reporte,
  type TipoReporte,
} from "@/lib/reportes";

const PRINCIPAL = "mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black disabled:opacity-50";
const SECUNDARIO = "w-full py-2.5 text-xs text-text-secondary";
const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary";

const conColor = (c: string) => ({ "--c": c }) as CSSProperties;

export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center" data-no-swipe>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/40" onClick={onCerrar} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="relative max-h-[84dvh] w-full max-w-md overflow-y-auto rounded-t-[20px] border-t border-border-accent bg-surface-1 px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-2.5"
      >
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-border" />
        {children}
      </section>
    </div>
  );
}

export function Normas({ onAceptar, onCerrar }: { onAceptar: () => void; onCerrar: () => void }) {
  return (
    <>
      <h2 className="text-base font-bold text-text-primary">Antes de tu primer reporte</h2>
      <p className="text-xs text-text-secondary">Se muestra una sola vez.</p>
      <ul className="mt-2 list-disc pl-5 text-sm leading-relaxed text-text-primary">
        <li>Reporta solo lo que viste, en el lugar donde está.</li>
        <li>No uses el teléfono mientras patinas.</li>
        <li>Sin insultos ni datos de otras personas.</li>
        <li>Tu nombre no se muestra. El equipo moderador sí puede verlo.</li>
        <li>Un reporte es orientativo: no garantiza que una vía sea segura.</li>
      </ul>
      <button type="button" className={PRINCIPAL} onClick={onAceptar}>
        Acepto las normas de la comunidad
      </button>
      <button type="button" className={SECUNDARIO} onClick={onCerrar}>
        Ahora no
      </button>
    </>
  );
}

export interface Formulario {
  tipo: TipoReporte;
  gravedad: Gravedad;
  comentario: string;
}

export function NuevoReporte({
  valor,
  lugar,
  enviando,
  aviso,
  onCambiar,
  onElegirEnMapa,
  onPublicar,
  onCerrar,
}: {
  valor: Formulario;
  lugar: string;
  enviando: boolean;
  aviso: string | null;
  onCambiar: (valor: Formulario) => void;
  onElegirEnMapa: () => void;
  onPublicar: () => void;
  onCerrar: () => void;
}) {
  return (
    <>
      <h2 className="text-base font-bold text-text-primary">¿Qué hay en este lugar?</h2>
      <p className="text-xs text-text-secondary">
        {lugar} ·{" "}
        <button type="button" className="py-1 font-bold text-text-accent underline" onClick={onElegirEnMapa}>
          Cambiar en el mapa
        </button>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {TIPOS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={valor.tipo === t}
            onClick={() => onCambiar({ ...valor, tipo: t })}
            className={`rep-categoria flex min-h-12 items-center gap-2 px-2.5 py-2 text-left leading-tight ${OPCION} ${t === "excelente" ? "col-span-2 justify-center" : ""} ${valor.tipo === t ? "!border-text-accent bg-surface-2 font-bold" : ""}`}
            style={conColor(t === "excelente" ? COLOR_BUENO : "#e7c168")}
          >
            <span className="contents" dangerouslySetInnerHTML={{ __html: svgDe(t) }} />
            <span>{CATEGORIAS[t].nombre}</span>
          </button>
        ))}
      </div>
      {valor.tipo !== "excelente" && (
        <>
          <h3 className="pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary">¿Qué tan grave?</h3>
          <div className="flex gap-1.5">
            {(Object.keys(GRAVEDADES) as Gravedad[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={valor.gravedad === g}
                onClick={() => onCambiar({ ...valor, gravedad: g })}
                className={`min-h-11 flex-1 px-1 py-2 ${OPCION} ${valor.gravedad === g ? "!border-text-accent bg-surface-2 font-bold" : ""}`}
              >
                <i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: GRAVEDADES[g].color }} />
                {GRAVEDADES[g].nombre}
              </button>
            ))}
          </div>
        </>
      )}
      <textarea
        rows={2}
        maxLength={140}
        value={valor.comentario}
        onChange={(e) => onCambiar({ ...valor, comentario: e.target.value })}
        placeholder="Un detalle corto, opcional (máx. 140)"
        className="mt-3 w-full resize-none rounded-xl border border-border-accent bg-surface-2 px-3 py-2 text-[13px] text-text-primary"
      />
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <button type="button" className={PRINCIPAL} disabled={enviando} onClick={onPublicar}>
        {enviando ? "Publicando…" : "Publicar reporte"}
      </button>
      <button type="button" className={SECUNDARIO} onClick={onCerrar}>
        Cancelar
      </button>
    </>
  );
}

export function Detalle({
  reporte,
  repetido,
  enviando,
  aviso,
  onConfirmar,
  onYaNoEsta,
  onDenunciar,
  onOcultar,
  onRetirar,
}: {
  reporte: Reporte;
  repetido: boolean;
  enviando: boolean;
  aviso: string | null;
  onConfirmar: () => void;
  onYaNoEsta: () => void;
  onDenunciar: () => void;
  onOcultar: () => void;
  onRetirar: () => void;
}) {
  const [porRetirar, setPorRetirar] = useState(false);
  const c = CATEGORIAS[reporte.tipo];
  const bueno = reporte.tipo === "excelente";
  const color = colorDe(reporte);
  const etiqueta = "mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold";
  return (
    <>
      {repetido && (
        <p className="mb-2 rounded-xl border border-text-accent px-3 py-2 text-xs text-text-primary">
          <b>Ya hay un reporte igual en este lugar.</b> No se creó otro.
        </p>
      )}
      <div className="flex items-center gap-3">
        <div
          className={`rep shrink-0 ${reporte.confirmado ? "" : "sin-confirmar"}`}
          style={conColor(color)}
          dangerouslySetInnerHTML={{ __html: svgDe(reporte.tipo) }}
        />
        <div>
          <h2 className="text-base font-bold text-text-primary">{c.nombre}</h2>
          <span className={etiqueta} style={{ color, borderColor: color }}>
            {bueno ? "Recomendado" : GRAVEDADES[reporte.gravedad ?? "cuidado"].nombre}
          </span>{" "}
          {!reporte.confirmado && <span className={`${etiqueta} border-border text-text-secondary`}>Sin confirmar</span>}
        </div>
      </div>
      {reporte.comentario && <p className="pt-2.5 text-xs text-text-secondary">“{reporte.comentario}”</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pt-2.5 text-xs">
        <dt className="text-text-secondary">Reportado</dt>
        <dd className="text-text-primary">
          {reporte.hace} · por {reporte.propio ? "ti" : "un patinador"}
        </dd>
        <dt className="text-text-secondary">Confirmado</dt>
        <dd className="text-text-primary">
          {reporte.confirmaciones
            ? `por ${reporte.confirmaciones} patinador${reporte.confirmaciones > 1 ? "es" : ""}`
            : "todavía por nadie"}
        </dd>
        <dt className="text-text-secondary">Vigencia</dt>
        <dd className="text-text-primary">{c.vigencia} desde la última confirmación</dd>
      </dl>
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}

      {!reporte.propio && (
        <div className="flex gap-2 pt-3">
          <button
            type="button"
            disabled={enviando || reporte.confirmeYo || reporte.marqueYaNo}
            onClick={onConfirmar}
            className="flex-1 rounded-xl border bg-surface-2 py-3 text-[13.5px] font-bold text-text-primary disabled:opacity-50"
            style={{ borderColor: COLOR_BUENO }}
          >
            {reporte.confirmeYo ? "✓ Ya confirmaste" : bueno ? "✓ Sigue excelente" : "✓ Sigue ahí"}
          </button>
          <button
            type="button"
            disabled={enviando || reporte.marqueYaNo}
            onClick={onYaNoEsta}
            className="flex-1 rounded-xl border border-border-accent py-3 text-[13.5px] font-bold text-text-primary disabled:opacity-50"
          >
            {reporte.marqueYaNo ? "Marcaste que ya no" : bueno ? "✕ Ya no" : "✕ Ya no está"}
          </button>
        </div>
      )}

      {reporte.propio ? (
        <button
          type="button"
          disabled={enviando}
          onClick={() => (porRetirar ? onRetirar() : setPorRetirar(true))}
          className="mt-3 w-full rounded-xl border border-border-accent py-3 text-[13.5px] font-bold text-text-primary"
        >
          {porRetirar ? "Toca otra vez para retirarlo" : "Retirar mi reporte"}
        </button>
      ) : (
        <div className="flex justify-between pt-2 text-xs text-text-secondary">
          <button type="button" className="px-1 py-2 underline" onClick={onDenunciar}>
            Denunciar
          </button>
          <button type="button" className="px-1 py-2 underline" onClick={onOcultar}>
            Ocultar este reporte
          </button>
        </div>
      )}
    </>
  );
}

export function Denuncia({
  enviando,
  aviso,
  onElegir,
  onCerrar,
}: {
  enviando: boolean;
  aviso: string | null;
  onElegir: (motivo: string) => void;
  onCerrar: () => void;
}) {
  return (
    <>
      <h2 className="text-base font-bold text-text-primary">Denunciar reporte</h2>
      <p className="text-xs text-text-secondary">
        Lo revisa un moderador. El reporte sigue visible hasta que decida: una denuncia no oculta ni borra nada por sí
        sola.
      </p>
      {MOTIVOS_DENUNCIA.map((m) => (
        <button key={m} type="button" disabled={enviando} onClick={() => onElegir(m)} className={`mt-2 w-full px-3 py-3 text-left ${OPCION}`}>
          {m}
        </button>
      ))}
      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <button type="button" className={SECUNDARIO} onClick={onCerrar}>
        Cancelar
      </button>
    </>
  );
}
