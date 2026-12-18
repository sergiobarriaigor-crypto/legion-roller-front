"use client";

// Video de la app (Post, chat y álbum del chat): portada con el primer cuadro,
// botón de reproducir y duración. Los controles aparecen recién al tocarlo.
import { useEffect, useRef, useState } from "react";
import { IconPlayerPlayFilled } from "@tabler/icons-react";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";
import { reclamarSonido, soltarSonido } from "@/lib/sonidoUnico";

function textoDuracion(segundos: number): string {
  const total = Math.max(1, Math.round(segundos));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function VideoPortada({
  src,
  altoMaximo,
  llenar = false,
  className = "",
  onCargar,
}: {
  src: string;
  // Alto máximo en px: la caja toma la forma del video sin franjas a los lados.
  altoMaximo?: number;
  // Ocupa todo el contenedor (recorta si hace falta).
  llenar?: boolean;
  className?: string;
  // Ya se conoce el tamaño (el chat lo usa para volver a bajar al último mensaje).
  onCargar?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cajaRef = useRef<HTMLDivElement>(null);
  const [iniciado, setIniciado] = useState(false);
  const [conImagen, setConImagen] = useState(false);
  const [duracion, setDuracion] = useState<number | null>(null);
  const [proporcion, setProporcion] = useState<number | null>(null);

  function reproducir() {
    const video = videoRef.current;
    if (!video) return;
    setIniciado(true);
    video.currentTime = 0;
    // Si el teléfono no deja arrancar, quedan los controles a la vista.
    void video.play().catch(() => {});
  }

  // El video se detiene cuando sale de la pantalla (menos de la mitad a la vista) o
  // al cerrarse la pantalla, para que no siga sonando mientras se baja por el feed.
  // En pantalla completa no se toca: ahí el video está a la vista aunque el
  // navegador mida otra cosa.
  useEffect(() => {
    const caja = cajaRef.current;
    const video = videoRef.current;
    if (!caja || !video) return;
    let observador: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      observador = new IntersectionObserver(
        ([entrada]) => {
          if (entrada.intersectionRatio >= 0.5 || video.paused) return;
          if (document.fullscreenElement) return;
          video.pause();
        },
        { threshold: [0, 0.5, 1] },
      );
      observador.observe(caja);
    }
    return () => {
      observador?.disconnect();
      video.pause();
      soltarSonido(video);
    };
  }, []);

  const forma = proporcion ?? 3 / 4;
  const estilo = llenar
    ? undefined
    : altoMaximo
      ? { aspectRatio: forma, width: Math.round(altoMaximo * forma), maxWidth: "100%" }
      : { aspectRatio: proporcion ?? 16 / 9 };

  return (
    <div
      ref={cajaRef}
      className={`relative overflow-hidden rounded-app bg-black ${llenar ? "h-full w-full" : ""} ${className}`}
      style={estilo}
    >
      <video
        ref={videoRef}
        src={urlConPrimerCuadro(src)}
        controls={iniciado}
        preload="metadata"
        playsInline
        onLoadedMetadata={(e) => {
          const { videoWidth, videoHeight, duration } = e.currentTarget;
          if (videoWidth && videoHeight) setProporcion(videoWidth / videoHeight);
          if (Number.isFinite(duration)) setDuracion(duration);
          if (onCargar) requestAnimationFrame(onCargar);
        }}
        // Al empezar (con el botón o con los controles) cede el sonido a este video:
        // lo que sonaba antes se detiene.
        onPlay={(e) => {
          const v = e.currentTarget;
          reclamarSonido(v, () => v.pause());
        }}
        onLoadedData={() => setConImagen(true)}
        onSeeked={() => setConImagen(true)}
        onError={() => {
          setConImagen(true);
          setIniciado(true);
        }}
        // Oculto hasta tener un cuadro: sin él Android dibuja un ícono gris gigante.
        className={`h-full w-full ${llenar && !iniciado ? "object-cover" : "object-contain"} ${
          conImagen || iniciado ? "" : "opacity-0"
        }`}
      />
      {!iniciado && (
        <button
          type="button"
          onClick={reproducir}
          aria-label="Reproducir video"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-text-accent bg-black/55 text-text-accent">
            <IconPlayerPlayFilled size={24} aria-hidden="true" />
          </span>
          {duracion !== null && (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-white">
              {textoDuracion(duracion)}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
