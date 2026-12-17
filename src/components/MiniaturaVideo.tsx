"use client";

// Miniatura de un video (primer cuadro). Queda oculta hasta tener ese cuadro:
// sin él, Android dibuja un cuadro gris con un ícono grande. El contenedor pone el
// fondo (así mientras tanto se ve el fondo y no el gris).
import { useState } from "react";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";

export function MiniaturaVideo({ src, className = "" }: { src: string; className?: string }) {
  const [conImagen, setConImagen] = useState(false);
  return (
    <video
      src={src.startsWith("blob:") ? src : urlConPrimerCuadro(src)}
      muted
      playsInline
      preload="metadata"
      onLoadedData={() => setConImagen(true)}
      onSeeked={() => setConImagen(true)}
      onError={() => setConImagen(true)}
      className={`${className} ${conImagen ? "" : "opacity-0"}`}
    />
  );
}
