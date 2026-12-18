import { comprimirFotoChat } from "@/lib/comprimirImagen";

// Carrusel: una publicación aparte con fotos y videos mezclados, en orden.
// Los topes son los mismos que valida el servidor (backend/src/posts/carrusel.ts).
export const MIN_ELEMENTOS_CARRUSEL = 2;
export const MAX_ELEMENTOS_CARRUSEL = 20;
export const MAX_VIDEOS_CARRUSEL = 10;
export const MAX_SEG_VIDEO_CARRUSEL = 60;

// Lo que acepta el servidor por video (backend/src/uploads/uploads.controller.ts).
const MAX_BYTES_VIDEO_SERVIDOR = 40 * 1024 * 1024;
// Lado más corto de un video ya reducido (720p) y calidad de salida.
const LADO_CORTO_VIDEO = 720;
const BITRATE_VIDEO = 2_000_000;
const BITRATE_AUDIO = 128_000;
// Un video que ya es liviano y corto se sube tal cual, sin volver a codificarlo.
const PESO_VIDEO_LIVIANO = 6 * 1024 * 1024;

const LADO_MAX_FOTO_CARRUSEL = 1440;
const CALIDAD_FOTO_CARRUSEL = 0.82;

const EXTENSION_DE_VIDEO = /\.(mp4|mov|webm|3gp|m4v)$/i;

export function esVideoUrl(url: string): boolean {
  return EXTENSION_DE_VIDEO.test(url.split(/[?#]/)[0]);
}

export function esVideoArchivo(archivo: File): boolean {
  return archivo.type.startsWith("video/") || EXTENSION_DE_VIDEO.test(archivo.name);
}

export function textoDuracion(segundos: number): string {
  const total = Math.max(1, Math.round(segundos));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Un momento dentro de una canción (0:00 es el comienzo).
export function textoMomento(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Foto de cámara de 12 MP o más: se achica y se reencoda, para que no viaje ni se
// guarde entera. Si el formato no se puede leer en el navegador se sube como está.
export async function prepararFotoCarrusel(archivo: File): Promise<Blob> {
  try {
    return await comprimirFotoChat(archivo, {
      ladoMax: LADO_MAX_FOTO_CARRUSEL,
      calidad: CALIDAD_FOTO_CARRUSEL,
    });
  } catch {
    return archivo;
  }
}

export interface VideoPreparado {
  blob: Blob;
  duracionSeg: number;
  // El video era más largo que el máximo y se usó solo el comienzo.
  recortado: boolean;
}

const par = (n: number) => Math.max(2, 2 * Math.round(n / 2));

// Reduce el video en el propio teléfono: 720p, 2 Mbps y hasta 60 segundos. Si el
// teléfono no sabe codificar, se sube el original solo cuando el servidor lo
// admite; si no, se avisa. Nunca se recorta ni se baja de calidad en silencio.
export async function prepararVideoCarrusel(
  archivo: File,
  onProgreso?: (porcentaje: number) => void,
  senal?: AbortSignal,
): Promise<VideoPreparado> {
  const { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget, Conversion, canEncodeVideo } =
    await import("mediabunny");
  const entrada = new Input({ source: new BlobSource(archivo), formats: ALL_FORMATS });
  try {
    const pista = await entrada.getPrimaryVideoTrack();
    if (!pista) throw new Error("El archivo no tiene video.");
    const duracion = await entrada.computeDuration();
    const recortar = duracion > MAX_SEG_VIDEO_CARRUSEL;
    const duracionFinal = recortar ? MAX_SEG_VIDEO_CARRUSEL : duracion;
    const escala = Math.min(1, LADO_CORTO_VIDEO / Math.min(pista.displayWidth, pista.displayHeight));

    if (!recortar && escala === 1 && archivo.size <= PESO_VIDEO_LIVIANO && /^video\/(mp4|webm)$/.test(archivo.type)) {
      return { blob: archivo, duracionSeg: duracion, recortado: false };
    }

    const ancho = par(pista.displayWidth * escala);
    const alto = par(pista.displayHeight * escala);

    const sinReducir = (): VideoPreparado => {
      if (recortar || archivo.size > MAX_BYTES_VIDEO_SERVIDOR) {
        throw new Error(
          "Este teléfono no puede preparar este video. Prueba con uno más corto o más liviano.",
        );
      }
      return { blob: archivo, duracionSeg: duracion, recortado: false };
    };

    const puede =
      typeof VideoEncoder !== "undefined" &&
      (await canEncodeVideo("avc", { width: ancho, height: alto, bitrate: BITRATE_VIDEO }));
    if (!puede) return sinReducir();

    const salida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input: entrada,
      output: salida,
      video: { codec: "avc", width: ancho, height: alto, fit: "fill", bitrate: BITRATE_VIDEO },
      audio: { codec: "aac", bitrate: BITRATE_AUDIO },
      ...(recortar ? { trim: { start: 0, end: MAX_SEG_VIDEO_CARRUSEL } } : {}),
    });
    if (!conversion.isValid) return sinReducir();

    conversion.onProgress = (avance) => onProgreso?.(Math.round(avance * 100));
    const cancelar = () => void conversion.cancel();
    senal?.addEventListener("abort", cancelar);
    try {
      await conversion.execute();
    } catch (error) {
      senal?.throwIfAborted();
      console.warn("No se pudo reducir el video", error);
      return sinReducir();
    } finally {
      senal?.removeEventListener("abort", cancelar);
    }
    const datos = salida.target.buffer;
    if (!datos) return sinReducir();
    return { blob: new Blob([datos], { type: "video/mp4" }), duracionSeg: duracionFinal, recortado: recortar };
  } finally {
    entrada.dispose();
  }
}

// Dirección del video que sirve de miniatura de una publicación: el video del
// post, o el primer elemento de un carrusel cuando abre con un video.
export function miniaturaVideo(p: { tipo: string; videoUrl: string | null; fotos: string[] }): string | null {
  if (p.tipo === "video") return p.videoUrl;
  if (p.tipo === "carrusel" && p.fotos[0] && esVideoUrl(p.fotos[0])) return p.fotos[0];
  return null;
}

// Etiquetas y música (iguales a las que valida el servidor).
export const MAX_ETIQUETAS_CARRUSEL = 20;
// De cada canción suena un fragmento de este largo, desde el segundo elegido.
export const SEG_MUSICA_CARRUSEL = 30;

// Formatos del marco del carrusel: de vertical 3:4 a horizontal 1,91:1.
export const RATIO_MARCO_MIN = 3 / 4;
export const RATIO_MARCO_MAX = 1.91;
export const limitarRatioMarco = (real: number) => Math.min(RATIO_MARCO_MAX, Math.max(RATIO_MARCO_MIN, real));

// Proporción de una foto o video (ancho/alto), ya limitada a los formatos del marco.
export function medirProporcion(url: string, esVideo: boolean): Promise<number | null> {
  return new Promise((resolver) => {
    if (esVideo) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () =>
        resolver(v.videoWidth && v.videoHeight ? limitarRatioMarco(v.videoWidth / v.videoHeight) : null);
      v.onerror = () => resolver(null);
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () =>
        resolver(img.naturalWidth && img.naturalHeight ? limitarRatioMarco(img.naturalWidth / img.naturalHeight) : null);
      img.onerror = () => resolver(null);
      img.src = url;
    }
  });
}