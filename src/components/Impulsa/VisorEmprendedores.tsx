"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandTiktok,
  IconBuildingStore,
  IconChevronLeft,
  IconHeart,
  IconHeartFilled,
  IconMessageCircle2,
  IconPhoto,
  IconShare,
  IconUsers,
} from "@tabler/icons-react";
import type { Emprendedor } from "@/lib/emprendedores";
import { ComentariosEmprendedor } from "@/components/Impulsa/ComentariosEmprendedor";
import { renderizarTextoFormateado } from "@/lib/textoFormateado";

// Máximo de puntitos laterales; con más negocios se muestra "3 / 40".
const MAX_PUNTOS = 12;

interface PanelResenas {
  emprendedorId: number;
  resenaDestacadaId?: number;
}

// Directorio de Impulsa a pantalla completa: un negocio por pantalla (deslizar
// hacia arriba/abajo para cambiar de negocio, a los lados para ver sus fotos),
// con la foto de fondo (misma estética que "Mis rutas") y un panel de vidrio
// abajo. Se abre desde la cuadrícula "Todos" justo en el negocio tocado.
export function VisorEmprendedores({
  lista,
  indiceInicial,
  miId,
  puedeInteractuar,
  misReacciones,
  token,
  resenasIniciales,
  onReaccionar,
  onContactar,
  onCompartir,
  onCompartirAUsuario,
  onEditar,
  onResenasCerradas,
  onCerrar,
}: {
  lista: Emprendedor[];
  indiceInicial: number;
  miId: number | null | undefined;
  puedeInteractuar: boolean;
  misReacciones: number[];
  token: string | null;
  resenasIniciales: PanelResenas | null;
  onReaccionar: (id: number) => void;
  onContactar: (e: Emprendedor) => void;
  onCompartir: (e: Emprendedor) => void;
  onCompartirAUsuario: (e: Emprendedor) => void;
  onEditar: () => void;
  onResenasCerradas: () => void;
  onCerrar: () => void;
}) {
  const pagerRef = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(indiceInicial);
  const [panelResenas, setPanelResenas] = useState<PanelResenas | null>(resenasIniciales);

  useLayoutEffect(() => {
    const el = pagerRef.current;
    if (!el) return;
    el.scrollTop = indiceInicial * el.clientHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alDeslizar() {
    const el = pagerRef.current;
    if (!el || el.clientHeight === 0) return;
    setActual(Math.round(el.scrollTop / el.clientHeight));
  }

  const emprendedorResenas = panelResenas
    ? lista.find((e) => e.id === panelResenas.emprendedorId)
    : undefined;

  return (
    <div data-no-swipe className="siempre-oscuro fixed inset-0 z-50 overflow-hidden bg-black">
      <div
        ref={pagerRef}
        onScroll={alDeslizar}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {lista.map((e) => (
          <PaginaEmprendedor
            key={e.id}
            e={e}
            esDuenio={miId === e.miembroId}
            yaReaccione={misReacciones.includes(e.id)}
            puedeInteractuar={puedeInteractuar}
            puedeContactar={puedeInteractuar && miId != null}
            onReaccionar={() => onReaccionar(e.id)}
            onResenas={() => setPanelResenas({ emprendedorId: e.id })}
            onContactar={() => onContactar(e)}
            onCompartir={() => onCompartir(e)}
            onCompartirAUsuario={() => onCompartirAUsuario(e)}
            onEditar={onEditar}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onCerrar}
        aria-label="Volver al listado"
        className="absolute left-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 28px)" }}
      >
        <IconChevronLeft size={22} />
      </button>

      {lista.length > 1 &&
        (lista.length <= MAX_PUNTOS ? (
          <div className="pointer-events-none absolute left-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5">
            {lista.map((e, i) => (
              <span
                key={e.id}
                className={`w-1.5 rounded-full transition-all ${
                  i === actual ? "h-4 bg-white" : "h-1.5 bg-white/40"
                }`}
              />
            ))}
          </div>
        ) : (
          <span
            className="pointer-events-none absolute right-3 z-10 rounded-full bg-black/50 px-3 py-1 text-xs text-white backdrop-blur-sm"
            style={{ top: "calc(env(safe-area-inset-top, 0px) + 32px)" }}
          >
            {actual + 1} / {lista.length}
          </span>
        ))}

      {panelResenas && emprendedorResenas && (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/60">
          <button
            type="button"
            aria-label="Cerrar reseñas"
            onClick={() => {
              setPanelResenas(null);
              onResenasCerradas();
            }}
            className="flex-1"
          />
          <div className="max-h-[70%] overflow-y-auto rounded-t-2xl border-t border-border bg-surface-1 p-4">
            <ComentariosEmprendedor
              emprendedorId={emprendedorResenas.id}
              fichaDuenioId={emprendedorResenas.miembroId}
              resenaDestacadaId={panelResenas.resenaDestacadaId}
              token={token}
              onCerrar={() => {
                setPanelResenas(null);
                onResenasCerradas();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PaginaEmprendedor({
  e,
  esDuenio,
  yaReaccione,
  puedeInteractuar,
  puedeContactar,
  onReaccionar,
  onResenas,
  onContactar,
  onCompartir,
  onCompartirAUsuario,
  onEditar,
}: {
  e: Emprendedor;
  esDuenio: boolean;
  yaReaccione: boolean;
  puedeInteractuar: boolean;
  puedeContactar: boolean;
  onReaccionar: () => void;
  onResenas: () => void;
  onContactar: () => void;
  onCompartir: () => void;
  onCompartirAUsuario: () => void;
  onEditar: () => void;
}) {
  const fotosRef = useRef<HTMLDivElement>(null);
  const [foto, setFoto] = useState(0);
  const [expandida, setExpandida] = useState(false);

  function alDeslizarFotos() {
    const el = fotosRef.current;
    if (!el || el.clientWidth === 0) return;
    setFoto(Math.round(el.scrollLeft / el.clientWidth));
  }

  // Tocar el tercio izquierdo/derecho de la foto cambia de foto (además de
  // deslizar de lado, que no se nota a simple vista).
  function alTocarFoto(ev: React.MouseEvent<HTMLDivElement>) {
    const el = fotosRef.current;
    if (!el || e.fotos.length < 2) return;
    const caja = el.getBoundingClientRect();
    const x = (ev.clientX - caja.left) / caja.width;
    const actual = Math.round(el.scrollLeft / el.clientWidth);
    const destino = x < 0.35 ? actual - 1 : x > 0.65 ? actual + 1 : actual;
    if (destino === actual || destino < 0 || destino >= e.fotos.length) return;
    el.scrollTo({ left: destino * el.clientWidth, behavior: "smooth" });
  }

  const descripcionLarga = e.descripcion.length > 120 || e.descripcion.includes("\n");
  const subtitulo = [e.rubro, e.nombreDuenio, e.ubicacion].filter(Boolean).join(" · ");

  return (
    <section className="relative h-full w-full snap-start snap-always overflow-hidden bg-surface-2">
      {e.fotos.length > 0 ? (
        <div
          ref={fotosRef}
          onScroll={alDeslizarFotos}
          onClick={alTocarFoto}
          className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {e.fotos.map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={url}
              alt={e.fotos.length > 1 ? `${e.nombreNegocio} (${i + 1}/${e.fotos.length})` : e.nombreNegocio}
              className="h-full w-full shrink-0 snap-center object-cover"
            />
          ))}
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-surface-2 to-page-bg">
          <IconBuildingStore size={110} className="text-text-accent/25" />
        </div>
      )}

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(5,9,15,0.6) 0%, rgba(5,9,15,0) 22%, rgba(5,9,15,0) 40%, rgba(5,9,15,0.93) 82%)",
        }}
      />

      {e.fotos.length > 1 && (
        <div
          className="pointer-events-none absolute inset-x-3 z-10 flex gap-1"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
        >
          {e.fotos.map((url, i) => (
            <span
              key={url}
              className={`h-[3px] flex-1 rounded-full ${i === foto ? "bg-white" : "bg-white/35"}`}
            />
          ))}
        </div>
      )}

      {e.fotos.length > 1 && (
        <span
          className="pointer-events-none absolute left-14 z-10 flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-xs text-white backdrop-blur-sm"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 33px)" }}
        >
          <IconPhoto size={14} />
          {foto + 1} / {e.fotos.length}
        </span>
      )}

      <div className="absolute right-3 top-24 z-10 flex flex-col gap-3 text-center text-[10px] text-white">
        <div className="flex flex-col items-center gap-0.5">
          {puedeInteractuar ? (
            <button
              type="button"
              onClick={onReaccionar}
              aria-label="Me gusta"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm"
            >
              {yaReaccione ? (
                <IconHeartFilled size={20} className="text-text-accent" />
              ) : (
                <IconHeart size={20} />
              )}
            </button>
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm">
              <IconHeart size={20} />
            </span>
          )}
          {e.reaccionesCount}
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button
            type="button"
            onClick={onResenas}
            aria-label="Ver reseñas"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm"
          >
            <IconMessageCircle2 size={20} />
          </button>
          {e.resenasCount}
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button
            type="button"
            onClick={onCompartir}
            aria-label="Compartir"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm"
          >
            <IconShare size={20} />
          </button>
          Enviar
        </div>
        {puedeInteractuar && (
          <div className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={onCompartirAUsuario}
              aria-label="Compartir a un usuario"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm"
            >
              <IconUsers size={20} />
            </button>
            Usuario
          </div>
        )}
      </div>

      <div className="absolute inset-x-3 bottom-4 z-10 flex flex-col gap-2 rounded-2xl border border-white/10 bg-black/45 p-3 backdrop-blur-md">
        {e.anuncios.length > 0 && (
          <div className="flex flex-col items-start gap-1.5">
            {e.anuncios.map((a) => (
              <p
                key={a.id}
                className="rounded-2xl bg-fill-primary px-3 py-1 text-xs font-bold text-on-primary"
              >
                📣 {a.texto}
              </p>
            ))}
          </div>
        )}

        <div>
          <h2 className="text-xl font-bold leading-tight text-white">{e.nombreNegocio}</h2>
          <p className="text-xs text-white/70">{subtitulo}</p>
        </div>

        <div>
          <p
            className={`whitespace-pre-wrap text-sm text-white/85 ${
              expandida ? "max-h-40 overflow-y-auto" : "line-clamp-3"
            }`}
          >
            {renderizarTextoFormateado(e.descripcion)}
          </p>
          {descripcionLarga && (
            <button
              type="button"
              onClick={() => setExpandida((v) => !v)}
              className="mt-0.5 text-xs font-semibold text-text-accent"
            >
              {expandida ? "ver menos" : "ver más"}
            </button>
          )}
        </div>

        {e.contacto && <p className="text-xs text-white/85">Contacto: {e.contacto}</p>}

        {(e.instagram || e.facebook || e.tiktok) && (
          <div className="flex flex-wrap gap-2">
            {e.instagram && (
              <EnlaceRed href={e.instagram} etiqueta="Instagram" icono={<IconBrandInstagram size={14} />} />
            )}
            {e.facebook && (
              <EnlaceRed href={e.facebook} etiqueta="Facebook" icono={<IconBrandFacebook size={14} />} />
            )}
            {e.tiktok && (
              <EnlaceRed href={e.tiktok} etiqueta="TikTok" icono={<IconBrandTiktok size={14} />} />
            )}
          </div>
        )}

        {esDuenio ? (
          <button
            type="button"
            onClick={onEditar}
            className="btn-hero rounded-app px-4 py-2.5 text-sm font-semibold"
          >
            Editar mi afiche
          </button>
        ) : (
          puedeContactar && (
            <button
              type="button"
              onClick={onContactar}
              className="btn-hero rounded-app px-4 py-2.5 text-sm font-semibold"
            >
              Contáctame
            </button>
          )
        )}
      </div>
    </section>
  );
}

function EnlaceRed({
  href,
  etiqueta,
  icono,
}: {
  href: string;
  etiqueta: string;
  icono: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-1.5 rounded-full border border-white/25 px-3 py-1 text-xs text-white"
    >
      {icono}
      {etiqueta}
    </a>
  );
}
