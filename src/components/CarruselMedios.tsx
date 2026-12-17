"use client";

// Carrusel de fotos y videos mezclados (publicación tipo "carrusel" de Post).
// Se desliza con scroll-snap nativo. La primera foto o video define la forma del
// marco para todos. Los videos parten solos y sin sonido cuando se ven; un botón
// activa el sonido. Contador arriba y puntitos abajo.
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { IconVolume, IconVolumeOff } from "@tabler/icons-react";
import { esVideoUrl } from "@/lib/carrusel";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";

// Formatos que acepta Instagram: de vertical 3:4 a horizontal 1,91:1.
const RATIO_MIN = 3 / 4;
const RATIO_MAX = 1.91;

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

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = !conSonido;
    if (activo && visible) {
      video.play().catch(() => {
        // El sistema no dejó reproducir con sonido sin un toque: sigue en silencio.
        if (!video.muted) return;
        video.muted = true;
        onSonidoBloqueado();
        video.play().catch(() => {});
      });
    } else {
      video.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, visible, conSonido]);

  function alCargarMetadatos(e: SyntheticEvent<HTMLVideoElement>) {
    const v = e.currentTarget;
    if (onProporcion && v.videoWidth && v.videoHeight) onProporcion(v.videoWidth / v.videoHeight);
  }

  return (
    <video
      ref={ref}
      src={urlConPrimerCuadro(url)}
      muted
      loop
      playsInline
      preload={cerca ? "metadata" : "none"}
      onLoadedMetadata={alCargarMetadatos}
      className="h-full w-full shrink-0 snap-center object-cover"
    />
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

export function CarruselMedios({ medios, alt }: { medios: string[]; alt: string }) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  const [ratio, setRatio] = useState<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [conSonido, setConSonido] = useState(false);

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
          data-no-swipe
          className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
        >
          {medios.map((url, i) =>
            esVideoUrl(url) ? (
              <MedioVideo
                key={url}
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
                key={url}
                src={url}
                alt={`${alt} (${i + 1}/${medios.length})`}
                loading={i <= 1 ? "eager" : "lazy"}
                decoding="async"
                onLoad={i === 0 ? alCargarFoto : undefined}
                className="h-full w-full shrink-0 snap-center object-cover"
              />
            ),
          )}
        </div>

        {medios.length > 1 && (
          <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-page-bg/75 px-2.5 py-0.5 text-xs font-semibold text-text-primary">
            {indice + 1}/{medios.length}
          </span>
        )}

        {actualEsVideo && (
          <button
            type="button"
            onClick={() => setConSonido((v) => !v)}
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
