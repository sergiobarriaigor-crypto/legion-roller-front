"use client";

// Carrusel de fotos y videos mezclados (publicación tipo "carrusel" de Post).
// Se desliza con scroll-snap nativo. La primera foto o video define la forma del
// marco para todos. Los videos parten solos y sin sonido cuando se ven; un botón
// activa el sonido. Contador arriba y puntitos abajo. Gestos: pellizcar con dos
// dedos agranda la foto o el video y al soltar vuelve a su tamaño; doble toque
// da "me gusta" (con un corazón animado). Puede llevar personas etiquetadas (al
// tocar el nombre se abre su perfil) y una canción de fondo (con un botón para
// escucharla: el teléfono no deja que suene sola).
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import Link from "next/link";
import {
  IconHeartFilled,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconVolume,
  IconVolumeOff,
} from "@tabler/icons-react";
import { SEG_MUSICA_CARRUSEL, esVideoUrl, textoDuracion } from "@/lib/carrusel";
import { CANCIONES_HISTORIA } from "@/lib/musicaHistorias";
import type { EtiquetaPost } from "@/lib/posts";
import { useEnSegundoPlano } from "@/lib/segundoPlano";
import { reclamarSonido, soltarSonido } from "@/lib/sonidoUnico";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";

// Formatos que acepta Instagram: de vertical 3:4 a horizontal 1,91:1.
const RATIO_MIN = 3 / 4;
const RATIO_MAX = 1.91;
// Zoom máximo del pellizco y tiempos del doble toque.
const ZOOM_MAXIMO = 4;
const MS_DOBLE_TOQUE = 320;
const PX_DOBLE_TOQUE = 40;


function MedioVideo({
  url,
  activo,
  cerca,
  visible,
  conSonido,
  onSonidoBloqueado,
  onProporcion,
}: {
  url: string;
  activo: boolean;
  cerca: boolean;
  visible: boolean;
  conSonido: boolean;
  onSonidoBloqueado: () => void;
  onProporcion?: (ratio: number) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  // Igual que VideoPortada: el video se oculta hasta tener su primer cuadro (sin él,
  // Android dibuja un cuadro gris gigante) y, mientras no se reproduce, muestra el
  // botón de play y la duración.
  const [conImagen, setConImagen] = useState(false);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [duracion, setDuracion] = useState<number | null>(null);
  // Con la app en segundo plano el video se detiene; al volver retoma solo, como al abrirse.
  const enSegundoPlano = useEnSegundoPlano();

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = !conSonido;
    if (activo && visible && !enSegundoPlano) {
      video.play().then(
        () => {
          // Con sonido: lo que sonaba antes (otro video, otra música) se detiene o se silencia.
          if (!video.muted) reclamarSonido(video, onSonidoBloqueado);
        },
        () => {
          // El sistema no dejó reproducir con sonido sin un toque: sigue en silencio.
          if (!video.muted) return;
          video.muted = true;
          onSonidoBloqueado();
          video.play().catch(() => {});
        },
      );
    } else {
      video.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, visible, conSonido, enSegundoPlano]);

  function alCargarMetadatos(e: SyntheticEvent<HTMLVideoElement>) {
    const v = e.currentTarget;
    if (onProporcion && v.videoWidth && v.videoHeight) onProporcion(v.videoWidth / v.videoHeight);
    if (Number.isFinite(v.duration)) setDuracion(v.duration);
  }

  return (
    <>
      <video
        ref={ref}
        src={urlConPrimerCuadro(url)}
        muted
        loop
        playsInline
        preload={cerca ? "metadata" : "none"}
        onLoadedMetadata={alCargarMetadatos}
        onLoadedData={() => setConImagen(true)}
        onSeeked={() => setConImagen(true)}
        onError={() => setConImagen(true)}
        onPlaying={() => setReproduciendo(true)}
        onPause={() => setReproduciendo(false)}
        className={`h-full w-full object-cover ${conImagen ? "" : "opacity-0"}`}
      />
      {!reproduciendo && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-text-accent bg-black/55 text-text-accent">
            <IconPlayerPlayFilled size={24} aria-hidden="true" />
          </span>
          {duracion !== null && (
            <span className="absolute left-2.5 top-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-white">
              {textoDuracion(duracion)}
            </span>
          )}
        </div>
      )}
    </>
  );
}

function Puntos({ total, activo }: { total: number; activo: number }) {
  if (total <= 1) return null;
  const MAX_PUNTOS = 7;
  let desde = 0;
  let hasta = total;
  if (total > MAX_PUNTOS) {
    desde = Math.min(Math.max(activo - 2, 0), total - 5);
    hasta = desde + 5;
  }
  const lista = [];
  for (let i = desde; i < hasta; i++) lista.push(i);
  return (
    <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
      {desde > 0 && <span className="h-1 w-1 rounded-full bg-border" />}
      {lista.map((i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full transition ${i === activo ? "bg-fill-primary" : "bg-border"}`}
        />
      ))}
      {hasta < total && <span className="h-1 w-1 rounded-full bg-border" />}
    </div>
  );
}

export function CarruselMedios({
  medios,
  alt,
  onDobleToque,
  etiquetas,
  musicaId,
  musicaInicioSeg,
}: {
  medios: string[];
  alt: string;
  // Con un doble toque. Sin esta función, el doble toque no hace nada.
  onDobleToque?: () => void;
  etiquetas?: EtiquetaPost[];
  musicaId?: string | null;
  musicaInicioSeg?: number | null;
}) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  const [ratio, setRatio] = useState<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [conSonido, setConSonido] = useState(false);
  const corazonRef = useRef<HTMLDivElement>(null);
  const dobleToqueRef = useRef(onDobleToque);
  const ultimoDisparoRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [sonandoMusica, setSonandoMusica] = useState(false);
  const cancion = musicaId ? CANCIONES_HISTORIA.find((c) => c.id === musicaId) : undefined;
  const inicioMusica = musicaInicioSeg ?? 0;

  // La canción se detiene si el carrusel sale de la pantalla o se cierra.
  useEffect(() => {
    if (!visible) audioRef.current?.pause();
  }, [visible]);
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
      if (audio) soltarSonido(audio);
    };
  }, []);

  function alternarMusica() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    // Empieza esta canción: lo que sonaba antes (otra música, un video) se detiene.
    reclamarSonido(audio, () => audio.pause());
    if (audio.currentTime < inicioMusica || audio.currentTime >= inicioMusica + SEG_MUSICA_CARRUSEL) {
      audio.currentTime = inicioMusica;
    }
    setConSonido(false);
    audio.play().catch(() => {
      soltarSonido(audio);
      setSonandoMusica(false);
    });
  }

  // Suena un fragmento de la canción y vuelve a empezar desde el segundo elegido.
  function alAvanzarMusica() {
    const audio = audioRef.current;
    if (audio && audio.currentTime >= inicioMusica + SEG_MUSICA_CARRUSEL) audio.currentTime = inicioMusica;
  }
  function alTerminarMusica() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = inicioMusica;
    audio.play().catch(() => {});
  }

  useEffect(() => {
    dobleToqueRef.current = onDobleToque;
  }, [onDobleToque]);

  function dispararDobleToque() {
    // El doble clic del mouse y el doble toque pueden llegar los dos: cuenta uno.
    const ahora = Date.now();
    if (ahora - ultimoDisparoRef.current < 600) return;
    ultimoDisparoRef.current = ahora;
    if (!dobleToqueRef.current) return;
    dobleToqueRef.current();
    corazonRef.current?.animate(
      [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 1, transform: "scale(1.15)", offset: 0.3 },
        { opacity: 1, transform: "scale(1)", offset: 0.6 },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: 800, easing: "ease-out" }
    );
  }

  // Pellizco con dos dedos y doble toque, con eventos táctiles propios (los de
  // React son pasivos y no dejarían frenar el desplazamiento mientras se pellizca).
  useEffect(() => {
    const el = contenedorRef.current;
    if (!el) return;
    type Pellizco = {
      dist0: number;
      mx: number;
      my: number;
      objetivo: HTMLElement;
    };
    let pellizco: Pellizco | null = null;
    let inicio: { x: number; y: number; t: number } | null = null;
    let ultimo: { x: number; y: number; t: number } | null = null;

    const distancia = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const medio = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    });

    const alEmpezar = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (pellizco) return;
        const objetivo = el.children[Math.round(el.scrollLeft / el.clientWidth)] as HTMLElement | undefined;
        if (!objetivo) return;
        const m = medio(e.touches);
        const caja = objetivo.getBoundingClientRect();
        objetivo.style.transition = "none";
        objetivo.style.transformOrigin = `${m.x - caja.left}px ${m.y - caja.top}px`;
        objetivo.style.position = "relative";
        objetivo.style.zIndex = "5";
        pellizco = { dist0: distancia(e.touches), mx: m.x, my: m.y, objetivo };
        inicio = null;
        ultimo = null;
        if (e.cancelable) e.preventDefault();
      } else if (e.touches.length === 1 && !pellizco) {
        inicio = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          t: Date.now(),
        };
      }
    };

    const alMover = (e: TouchEvent) => {
      if (pellizco && e.touches.length >= 2) {
        const escala = Math.min(ZOOM_MAXIMO, Math.max(1, distancia(e.touches) / pellizco.dist0));
        const m = medio(e.touches);
        pellizco.objetivo.style.transform = `translate(${m.x - pellizco.mx}px, ${
          m.y - pellizco.my
        }px) scale(${escala})`;
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (inicio && Math.hypot(e.touches[0].clientX - inicio.x, e.touches[0].clientY - inicio.y) > 10) {
        inicio = null;
        ultimo = null;
      }
    };

    const soltarPellizco = () => {
      if (!pellizco) return;
      const { objetivo } = pellizco;
      pellizco = null;
      objetivo.style.transition = "transform 220ms ease-out";
      objetivo.style.transform = "none";
      setTimeout(() => {
        objetivo.style.transition = "";
        objetivo.style.transform = "";
        objetivo.style.transformOrigin = "";
        objetivo.style.position = "";
        objetivo.style.zIndex = "";
      }, 240);
    };

    const alTerminar = (e: TouchEvent) => {
      if (pellizco) {
        if (e.touches.length < 2) soltarPellizco();
        inicio = null;
        ultimo = null;
        return;
      }
      if (e.touches.length > 0 || !inicio) return;
      const t = e.changedTouches[0];
      const ahora = Date.now();
      if (ahora - inicio.t > 300) {
        inicio = null;
        return;
      }
      const toque = { x: t.clientX, y: t.clientY, t: ahora };
      inicio = null;
      if (
        ultimo &&
        ahora - ultimo.t < MS_DOBLE_TOQUE &&
        Math.hypot(toque.x - ultimo.x, toque.y - ultimo.y) < PX_DOBLE_TOQUE
      ) {
        ultimo = null;
        dispararDobleToque();
      } else {
        ultimo = toque;
      }
    };

    const alCancelar = () => {
      soltarPellizco();
      inicio = null;
      ultimo = null;
    };

    el.addEventListener("touchstart", alEmpezar, { passive: false });
    el.addEventListener("touchmove", alMover, { passive: false });
    el.addEventListener("touchend", alTerminar);
    el.addEventListener("touchcancel", alCancelar);
    return () => {
      el.removeEventListener("touchstart", alEmpezar);
      el.removeEventListener("touchmove", alMover);
      el.removeEventListener("touchend", alTerminar);
      el.removeEventListener("touchcancel", alCancelar);
      soltarPellizco();
    };
  }, []);

  // Los videos solo corren mientras el carrusel está a la vista.
  useEffect(() => {
    const marco = marcoRef.current;
    if (!marco || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(([entrada]) => setVisible(entrada.intersectionRatio >= 0.5), {
      threshold: [0, 0.5, 1],
    });
    observador.observe(marco);
    return () => observador.disconnect();
  }, []);

  function alDeslizar() {
    const el = contenedorRef.current;
    if (!el || el.clientWidth === 0) return;
    setIndice(Math.round(el.scrollLeft / el.clientWidth));
  }

  function definirRatio(real: number) {
    setRatio((previo) => previo ?? Math.min(RATIO_MAX, Math.max(RATIO_MIN, real)));
  }

  function alCargarFoto(e: SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) definirRatio(img.naturalWidth / img.naturalHeight);
  }

  if (medios.length === 0) return null;
  const actualEsVideo = esVideoUrl(medios[indice] ?? "");

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={marcoRef}
        className="relative overflow-hidden rounded-app bg-surface-2"
        style={{ aspectRatio: ratio ?? 4 / 5 }}
      >
        <div
          ref={contenedorRef}
          onScroll={alDeslizar}
          onDoubleClick={dispararDobleToque}
          style={{ touchAction: "pan-x pan-y" }}
          data-no-swipe
          className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
        >
          {medios.map((url, i) => (
            <div key={url} className="relative h-full w-full shrink-0 snap-center">
              {esVideoUrl(url) ? (
                <MedioVideo
                  url={url}
                  activo={i === indice}
                  cerca={Math.abs(i - indice) <= 1}
                  visible={visible}
                  conSonido={conSonido}
                  onSonidoBloqueado={() => setConSonido(false)}
                  onProporcion={i === 0 ? definirRatio : undefined}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  alt={`${alt} (${i + 1}/${medios.length})`}
                  loading={i <= 1 ? "eager" : "lazy"}
                  decoding="async"
                  onLoad={i === 0 ? alCargarFoto : undefined}
                  className="h-full w-full object-cover"
                />
              )}
              {(etiquetas ?? [])
                .filter((e) => e.indice === i)
                .map((e) => (
                  <Link
                    key={e.miembroId}
                    href={`/perfil/${e.miembroId}`}
                    className="absolute max-w-[60%] truncate rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white"
                    style={{
                      left: `${Math.min(88, Math.max(12, e.x * 100))}%`,
                      top: `${e.y * 100}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    @{e.nombre}
                  </Link>
                ))}
            </div>
          ))}
        </div>

        {onDobleToque && (
          <div
            ref={corazonRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center opacity-0"
          >
            <IconHeartFilled size={96} className="text-white drop-shadow-lg" />
          </div>
        )}

        {medios.length > 1 && (
          <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-page-bg/75 px-2.5 py-0.5 text-xs font-semibold text-text-primary">
            {indice + 1}/{medios.length}
          </span>
        )}

        {cancion && (
          <>
            <audio
              ref={audioRef}
              src={cancion.archivo}
              preload="none"
              onPlay={() => setSonandoMusica(true)}
              onPause={() => setSonandoMusica(false)}
              onTimeUpdate={alAvanzarMusica}
              onEnded={alTerminarMusica}
            />
            <button
              type="button"
              data-no-swipe
              onClick={alternarMusica}
              aria-label={sonandoMusica ? `Pausar ${cancion.nombre}` : `Escuchar ${cancion.nombre}`}
              className="absolute bottom-2.5 left-2.5 flex h-8 max-w-[65%] items-center gap-1.5 rounded-full bg-page-bg/75 pl-2 pr-3 text-xs font-semibold text-text-primary"
            >
              {sonandoMusica ? <IconPlayerPauseFilled size={14} /> : <IconPlayerPlayFilled size={14} />}
              <span className="truncate">{cancion.nombre}</span>
            </button>
          </>
        )}

        {actualEsVideo && (
          <button
            type="button"
            onClick={() => {
              if (!conSonido) audioRef.current?.pause();
              setConSonido((v) => !v);
            }}
            aria-label={conSonido ? "Silenciar video" : "Activar sonido"}
            className="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-page-bg/75 text-text-primary"
          >
            {conSonido ? <IconVolume size={17} /> : <IconVolumeOff size={17} />}
          </button>
        )}
      </div>
      <Puntos total={medios.length} activo={indice} />
    </div>
  );
}
