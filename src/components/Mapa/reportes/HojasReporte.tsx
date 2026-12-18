"use client";

// Hojas que suben desde abajo: normas, nuevo reporte, detalle y denuncia.
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Capacitor } from "@capacitor/core";
import { IconX } from "@tabler/icons-react";
import { elegirDeGaleriaNativa, tomarFotoNativa } from "@/lib/camaraNativa";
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
const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";

const conColor = (c: string) => ({ "--c": c }) as CSSProperties;

export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  // Solo en el navegador (las hojas se abren por un toque, nunca en el primer dibujo).
  if (typeof document === "undefined") return null;
  // En un portal al <body>: la tarjeta del mapa recorta y aísla lo que lleva dentro, y así
  // la hoja quedaba por debajo de la barra de abajo (el botón redondo del Mapa se le
  // montaba encima). Fuera de esa tarjeta, la hoja cubre la barra como cualquier modal.
  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end justify-center" data-no-swipe>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/40" onClick={onCerrar} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="relative max-h-[84dvh] w-full max-w-md overflow-y-auto rounded-t-[20px] border-t border-border-accent bg-surface-1 px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-2.5"
      >
        <div className="mb-1 flex justify-end">
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-text-secondary">
            <IconX size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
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
  foto,
  procesandoFoto,
  onCambiar,
  onElegirEnMapa,
  onFoto,
  onQuitarFoto,
  onPublicar,
  onCerrar,
}: {
  valor: Formulario;
  lugar: string;
  enviando: boolean;
  aviso: string | null;
  foto: { vista: string; kb: number } | null;
  procesandoFoto: boolean;
  onCambiar: (valor: Formulario) => void;
  onElegirEnMapa: () => void;
  onFoto: (archivo: File) => void;
  onQuitarFoto: () => void;
  onPublicar: () => void;
  onCerrar: () => void;
}) {
  const camaraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);
  async function elegir(origen: "camara" | "galeria") {
    if (Capacitor.isNativePlatform()) {
      const archivo = origen === "camara" ? await tomarFotoNativa() : await elegirDeGaleriaNativa();
      if (archivo) onFoto(archivo);
      return;
    }
    (origen === "camara" ? camaraRef : galeriaRef).current?.click();
  }
  const alElegirArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (archivo) onFoto(archivo);
  };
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
            className={`rep-categoria flex min-h-12 items-center gap-2 px-2.5 py-2 text-left leading-tight ${OPCION} ${t === "excelente" ? "col-span-2 justify-center" : ""} ${valor.tipo === t ? "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]" : ""}`}
            style={conColor(t === "excelente" ? COLOR_BUENO : "#e7c168")}
          >
            <span className="contents" dangerouslySetInnerHTML={{ __html: svgDe(t) }} />
            <span>{CATEGORIAS[t].nombre}</span>
            {valor.tipo === t && <span aria-hidden="true" className="ml-auto font-extrabold text-text-accent">✓</span>}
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
                className={`min-h-11 flex-1 px-1 py-2 ${OPCION} ${valor.gravedad === g ? "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]" : ""}`}
              >
                <i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: GRAVEDADES[g].color }} />
                {valor.gravedad === g && <span aria-hidden="true">✓ </span>}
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
      <h3 className="pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary">Foto de respaldo (opcional)</h3>
      {foto ? (
        <div className="relative overflow-hidden rounded-xl border border-border-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.vista} alt="Foto del reporte" className="h-36 w-full object-cover" />
          <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white">
            Se enviará como ~{foto.kb} KB
          </span>
          <button
            type="button"
            onClick={onQuitarFoto}
            className="absolute right-2 top-2 rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-bold text-white"
          >
            Quitar foto
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" disabled={procesandoFoto} onClick={() => void elegir("camara")} className={`min-h-11 flex-1 px-2 py-2 ${OPCION} disabled:opacity-50`}>
            {procesandoFoto ? "Preparando…" : "Tomar foto"}
          </button>
          <button type="button" disabled={procesandoFoto} onClick={() => void elegir("galeria")} className={`min-h-11 flex-1 px-2 py-2 ${OPCION} disabled:opacity-50`}>
            Galería
          </button>
        </div>
      )}
      <input ref={camaraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegirArchivo} />
      <input ref={galeriaRef} type="file" accept="image/*" className="hidden" onChange={alElegirArchivo} />      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <button type="button" className={PRINCIPAL} disabled={enviando || procesandoFoto} onClick={onPublicar}>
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
  const [verFoto, setVerFoto] = useState(false);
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
          className={`rep sin-punta shrink-0 ${reporte.confirmado ? "" : "sin-confirmar"}`}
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
      {reporte.fotoMini && reporte.foto && (
        <>
          <button
            type="button"
            onClick={() => setVerFoto(true)}
            aria-label="Ampliar la foto"
            className="relative mt-2.5 block w-full overflow-hidden rounded-xl border border-border-accent"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={reporte.fotoMini} alt="Foto del reporte" loading="lazy" decoding="async" className="h-32 w-full object-cover" />
            <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white">Toca para ampliar</span>
          </button>
          {verFoto && (
            <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-black" data-no-swipe>
              <button type="button" aria-label="Cerrar la foto" onClick={() => setVerFoto(false)} className="absolute inset-0" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={reporte.foto} alt="Foto del reporte, ampliada" className="pointer-events-none relative max-h-full max-w-full object-contain" />
              <span className="pointer-events-none absolute bottom-6 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white">Toca para cerrar</span>
            </div>
          )}
        </>
      )}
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
