import { aplicarTransformCanvas, dimensionesTransformadas, leerOrientacionExif } from "@/lib/orientacionFoto";

// Compresión genérica para fotos de chat: a diferencia de
// prepararFotoHistoria (FiltrosFoto.tsx), acá NO se recorta a un lienzo fijo
// (la foto de chat debe verse completa, sin perder bordes) — solo se limita
// el lado más largo a ANCHO_MAX_FOTO_CHAT y se reencoda a JPEG, para que una
// foto de cámara de 12MP+ no viaje entera por la red en cada envío. De paso,
// se corrige acá mismo (en la misma pasada de canvas, sin duplicar el
// reencode) la orientación EXIF de fotos que vengan de la cámara nativa del
// celular con el teléfono sostenido en horizontal (ver orientacionFoto.ts) —
// "Captura Express" (canvas propio) no la necesita, ya viene derecha.
const LADO_MAX_FOTO_CHAT = 1600;
const CALIDAD_FOTO_CHAT = 0.82;

export async function comprimirFotoChat(
  archivo: File,
  { ladoMax = LADO_MAX_FOTO_CHAT, calidad = CALIDAD_FOTO_CHAT }: { ladoMax?: number; calidad?: number } = {},
): Promise<Blob> {
  let orientacion = 1;
  try {
    orientacion = leerOrientacionExif(await archivo.arrayBuffer());
  } catch {
    // sigue con orientación normal si el archivo no se puede leer
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Nunca se agranda una foto más chica que el límite, solo se achica
      // (medido sobre las dimensiones ya corregidas por orientación).
      const { ancho: anchoOriginal, alto: altoOriginal } = dimensionesTransformadas(
        orientacion,
        img.naturalWidth,
        img.naturalHeight,
      );
      const escala = Math.min(1, ladoMax / anchoOriginal, ladoMax / altoOriginal);
      const ancho = Math.round(anchoOriginal * escala);
      const alto = Math.round(altoOriginal * escala);
      const canvas = document.createElement("canvas");
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo procesar la imagen"));
        return;
      }
      ctx.scale(escala, escala);
      aplicarTransformCanvas(ctx, orientacion, img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la imagen"))),
        "image/jpeg",
        calidad,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });
}

// Fotos que quedan guardadas en el servidor y no caducan (galería del perfil,
// afiches de Impulsa, publicaciones): se achican antes de subir, para que una
// foto de cámara de varios MB no llene el almacenamiento. Mismo tamaño y
// calidad que las fotos del carrusel (ver prepararFotoCarrusel).
export const LADO_MAX_FOTO_GUARDADA = 1440;
export const CALIDAD_FOTO_GUARDADA = 0.82;

// Devuelve lo que hay que subir y con qué nombre. Se sube el original, sin
// tocarlo, si la foto no se puede leer en el navegador (ej. HEIC), si es un GIF
// (reencodarlo perdería la animación) o si la versión reducida no pesa menos.
export async function prepararFotoParaSubir(archivo: File): Promise<{ blob: Blob; nombre: string }> {
  const original = { blob: archivo as Blob, nombre: archivo.name };
  if (archivo.type === "image/gif") return original;
  try {
    const reducida = await comprimirFotoChat(archivo, {
      ladoMax: LADO_MAX_FOTO_GUARDADA,
      calidad: CALIDAD_FOTO_GUARDADA,
    });
    if (reducida.size >= archivo.size) return original;
    return { blob: reducida, nombre: archivo.name.replace(/\.\w+$/, "") + ".jpg" };
  } catch {
    return original;
  }
}

// Foto de respaldo de un reporte del mapa (Modo Roller): deliberadamente liviana
// para que abra rápido y no sature la red ni el servidor. Salen dos tamaños de la
// misma foto: una miniatura (la que se ve al abrir el reporte) y una ampliada
// (al tocarla). El reencode por canvas descarta el GPS y demás datos EXIF.
const LADO_MINIATURA_REPORTE = 320;
const LADO_AMPLIADA_REPORTE = 960;
const CALIDAD_MINIATURA_REPORTE = 0.6;
// Si la ampliada pesa más de esto se reintenta con menos calidad (fotos muy
// detalladas, p. ej. asfalto con mucha textura).
const PESO_OBJETIVO_AMPLIADA = 120 * 1024;
const CALIDADES_AMPLIADA = [0.6, 0.5, 0.4];

export interface FotoReporte {
  miniatura: Blob;
  ampliada: Blob;
}

export async function comprimirFotoReporte(archivo: File): Promise<FotoReporte> {
  let orientacion = 1;
  try {
    orientacion = leerOrientacionExif(await archivo.arrayBuffer());
  } catch {
    // sigue con orientación normal si el archivo no se puede leer
  }

  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen"));
      el.src = url;
    });
    const { ancho: anchoOriginal, alto: altoOriginal } = dimensionesTransformadas(
      orientacion,
      img.naturalWidth,
      img.naturalHeight,
    );
    const generar = (lado: number, calidad: number) =>
      new Promise<Blob>((resolve, reject) => {
        const escala = Math.min(1, lado / anchoOriginal, lado / altoOriginal);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(anchoOriginal * escala));
        canvas.height = Math.max(1, Math.round(altoOriginal * escala));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen"));
          return;
        }
        ctx.scale(escala, escala);
        aplicarTransformCanvas(ctx, orientacion, img.naturalWidth, img.naturalHeight);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la imagen"))),
          "image/jpeg",
          calidad,
        );
      });

    const miniatura = await generar(LADO_MINIATURA_REPORTE, CALIDAD_MINIATURA_REPORTE);
    let ampliada = await generar(LADO_AMPLIADA_REPORTE, CALIDADES_AMPLIADA[0]);
    for (const calidad of CALIDADES_AMPLIADA.slice(1)) {
      if (ampliada.size <= PESO_OBJETIVO_AMPLIADA) break;
      ampliada = await generar(LADO_AMPLIADA_REPORTE, calidad);
    }
    return { miniatura, ampliada };
  } finally {
    URL.revokeObjectURL(url);
  }
}