// Convierte la imagen del recorrido en un video corto con una canción, para
// poder compartirla con música fuera de la app. La grabación es en tiempo
// real (MediaRecorder): un video de 15 s tarda unos 15 s en crearse.
import { forzarHttps } from "./imagenDataUrl";

// MP4 primero: es lo que aceptan Instagram y WhatsApp. WebM de respaldo para
// los teléfonos que no lo graban.
const FORMATOS = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
const ANCHO_VIDEO = 720;
const CUADROS_POR_SEG = 15;
// La canción baja de volumen en el último segundo para no cortarse de golpe.
const FUNDIDO_SEG = 1;

export interface VideoImagen {
  blob: Blob;
  extension: "mp4" | "webm";
}

export async function generarVideoImagenMusica({
  imagen,
  musicaUrl,
  inicioSeg,
  duracionSeg,
  onProgreso,
  senal,
}: {
  imagen: Blob;
  musicaUrl: string;
  inicioSeg: number;
  duracionSeg: number;
  onProgreso?: (segundosRestantes: number) => void;
  senal?: AbortSignal;
}): Promise<VideoImagen> {
  const formato =
    typeof MediaRecorder === "undefined" ? undefined : FORMATOS.find((f) => MediaRecorder.isTypeSupported(f));
  if (!formato) throw new Error("este teléfono no puede grabar video");

  // Se crea antes de cualquier espera: el navegador solo deja activar el audio
  // como respuesta directa al toque del usuario.
  const audio = new AudioContext();
  let cuadro: ImageBitmap | null = null;
  let pistas: MediaStreamTrack[] = [];
  let reloj: ReturnType<typeof setInterval> | null = null;
  try {
    if (audio.state !== "running") await audio.resume();
    const respuesta = await fetch(forzarHttps(musicaUrl), { signal: senal });
    if (!respuesta.ok) throw new Error("no se pudo bajar la canción");
    const cancion = await audio.decodeAudioData(await respuesta.arrayBuffer());
    cuadro = await createImageBitmap(imagen);
    senal?.throwIfAborted();

    const lienzo = document.createElement("canvas");
    lienzo.width = ANCHO_VIDEO;
    // Alto par: el codificador de MP4 no admite medidas impares.
    lienzo.height = 2 * Math.round((ANCHO_VIDEO * cuadro.height) / cuadro.width / 2);
    const ctx = lienzo.getContext("2d");
    if (!ctx) throw new Error("no se pudo preparar el video");
    const imagenLista = cuadro;
    const dibujar = () => ctx.drawImage(imagenLista, 0, 0, lienzo.width, lienzo.height);
    dibujar();

    const destino = audio.createMediaStreamDestination();
    const fuente = audio.createBufferSource();
    fuente.buffer = cancion;
    fuente.loop = true;
    const volumen = audio.createGain();
    fuente.connect(volumen).connect(destino);

    pistas = [...lienzo.captureStream(CUADROS_POR_SEG).getVideoTracks(), ...destino.stream.getAudioTracks()];
    const grabador = new MediaRecorder(new MediaStream(pistas), {
      mimeType: formato,
      videoBitsPerSecond: 2_500_000,
      audioBitsPerSecond: 128_000,
    });
    const partes: Blob[] = [];
    grabador.ondataavailable = (e) => {
      if (e.data.size > 0) partes.push(e.data);
    };

    await new Promise<void>((resolve, reject) => {
      grabador.onstop = () => (senal?.aborted ? reject(senal.reason) : resolve());
      grabador.onerror = () => reject(new Error("falló la grabación"));
      const fin = audio.currentTime + duracionSeg;
      volumen.gain.setValueAtTime(1, fin - FUNDIDO_SEG);
      volumen.gain.linearRampToValueAtTime(0, fin);
      grabador.start();
      fuente.start(0, inicioSeg);
      const inicio = performance.now();
      reloj = setInterval(() => {
        const pasados = (performance.now() - inicio) / 1000;
        // Redibujar mantiene el flujo de cuadros aunque la imagen no cambie.
        dibujar();
        onProgreso?.(Math.max(0, Math.ceil(duracionSeg - pasados)));
        if ((pasados >= duracionSeg || senal?.aborted) && grabador.state !== "inactive") grabador.stop();
      }, 1000 / CUADROS_POR_SEG);
    });

    const tipo = formato.startsWith("video/mp4") ? "video/mp4" : "video/webm";
    return { blob: new Blob(partes, { type: tipo }), extension: tipo === "video/mp4" ? "mp4" : "webm" };
  } finally {
    if (reloj) clearInterval(reloj);
    pistas.forEach((p) => p.stop());
    cuadro?.close();
    await audio.close();
  }
}
