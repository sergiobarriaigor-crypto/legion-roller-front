"use client";

// Video de la app (Post, chat y álbum del chat): portada con el primer cuadro,
// botón de reproducir y duración. Los controles aparecen recién al tocarlo.
import { useRef, useState } from "react";
import { IconPlayerPlayFilled } from "@tabler/icons-react";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";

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

  const forma = proporcion ?? 3 / 4;
  const estilo = llenar
    ? undefined
    : altoMaximo
      ? { aspectRatio: forma, width: Math.round(altoMaximo * forma), maxWidth: "100%" }
      : { aspectRatio: proporcion ?? 16 / 9 };

  return (
    <div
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
