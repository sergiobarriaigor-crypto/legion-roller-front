// Convierte la imagen del recorrido en un video corto con una canción, para
// poder compartirla con música fuera de la app.
//
// Camino rápido: codificar con el chip de video del teléfono (WebCodecs), en
// pocos segundos. Si el teléfono no lo permite, se graba en tiempo real con
// MediaRecorder: ahí un video de 15 s tarda 15 s.
import { forzarHttps } from "./imagenDataUrl";

const ANCHO_VIDEO = 720;
const BITRATE_VIDEO = 2_500_000;
// La imagen no se mueve: en el camino rápido basta con menos, y el archivo se
// sube antes.
const BITRATE_VIDEO_RAPIDO = 900_000;
const SEG_ENTRE_CUADROS_CLAVE = 5;
const BITRATE_AUDIO = 128_000;
const MUESTRAS_POR_SEG = 48_000;
const CUADROS_POR_SEG_RAPIDO = 30;
const CUADROS_POR_SEG_GRABADO = 15;
// La canción baja de volumen en el último segundo para no cortarse de golpe.
const FUNDIDO_SEG = 1;

// MP4 primero: es lo que aceptan Instagram y WhatsApp. WebM de respaldo para
// los teléfonos que no lo graban.
const FORMATOS_GRABACION = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

export interface VideoImagen {
  blob: Blob;
  extension: "mp4" | "webm";
}

interface Montaje {
  lienzo: HTMLCanvasElement;
  cancion: AudioBuffer;
  inicioSeg: number;
  duracionSeg: number;
  // Avance de 0 a 100.
  onProgreso?: (porcentaje: number) => void;
  senal?: AbortSignal;
}

// Canción en bucle con el fundido final; quien llama decide cuándo arranca.
function conectarCancion(
  contexto: BaseAudioContext,
  destino: AudioNode,
  { cancion, duracionSeg }: Montaje,
): AudioBufferSourceNode {
  const fuente = contexto.createBufferSource();
  fuente.buffer = cancion;
  fuente.loop = true;
  const volumen = contexto.createGain();
  const fin = contexto.currentTime + duracionSeg;
  volumen.gain.setValueAtTime(1, fin - FUNDIDO_SEG);
  volumen.gain.linearRampToValueAtTime(0, fin);
  fuente.connect(volumen).connect(destino);
  return fuente;
}

// Devuelve null si el teléfono no sabe codificar H.264 y AAC.
async function codificarRapido(montaje: Montaje): Promise<VideoImagen | null> {
  const { lienzo, inicioSeg, duracionSeg, onProgreso, senal } = montaje;
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") return null;
  // Se carga solo al crear un video, para no pesar en el resto de la app.
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, canEncodeVideo, canEncodeAudio } =
    await import("mediabunny");
  const puede =
    (await canEncodeVideo("avc", { width: lienzo.width, height: lienzo.height, bitrate: BITRATE_VIDEO_RAPIDO })) &&
    (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: MUESTRAS_POR_SEG, bitrate: BITRATE_AUDIO }));
  if (!puede) return null;

  // El tramo de canción ya recortado y con el fundido.
  const mezcla = new OfflineAudioContext(2, duracionSeg * MUESTRAS_POR_SEG, MUESTRAS_POR_SEG);
  conectarCancion(mezcla, mezcla.destination, montaje).start(0, inicioSeg);
  const tramo = await mezcla.startRendering();

  const salida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const video = new CanvasSource(lienzo, {
    codec: "avc",
    bitrate: BITRATE_VIDEO_RAPIDO,
    keyFrameInterval: SEG_ENTRE_CUADROS_CLAVE,
  });
  const audio = new AudioBufferSource({ codec: "aac", bitrate: BITRATE_AUDIO });
  salida.addVideoTrack(video, { frameRate: CUADROS_POR_SEG_RAPIDO });
  salida.addAudioTrack(audio);
  try {
    await salida.start();
    await audio.add(tramo);
    const total = duracionSeg * CUADROS_POR_SEG_RAPIDO;
    for (let i = 0; i < total; i++) {
      senal?.throwIfAborted();
      await video.add(i / CUADROS_POR_SEG_RAPIDO, 1 / CUADROS_POR_SEG_RAPIDO);
      if (i % CUADROS_POR_SEG_RAPIDO === 0) onProgreso?.(Math.round((100 * i) / total));
    }
    await salida.finalize();
  } catch (error) {
    await salida.cancel();
    throw error;
  }
  const datos = salida.target.buffer;
  if (!datos) return null;
  return { blob: new Blob([datos], { type: "video/mp4" }), extension: "mp4" };
}

async function grabarEnTiempoReal(montaje: Montaje): Promise<VideoImagen> {
  const { lienzo, inicioSeg, duracionSeg, onProgreso, senal } = montaje;
  const formato =
    typeof MediaRecorder === "undefined"
      ? undefined
      : FORMATOS_GRABACION.find((f) => MediaRecorder.isTypeSupported(f));
  const ctx = lienzo.getContext("2d");
  if (!formato || !ctx) throw new Error("este teléfono no puede grabar video");

  const audio = new AudioContext();
  let pistas: MediaStreamTrack[] = [];
  let reloj: ReturnType<typeof setInterval> | null = null;
  try {
    if (audio.state !== "running") await audio.resume();
    const destino = audio.createMediaStreamDestination();
    pistas = [...lienzo.captureStream(CUADROS_POR_SEG_GRABADO).getVideoTracks(), ...destino.stream.getAudioTracks()];
    const grabador = new MediaRecorder(new MediaStream(pistas), {
      mimeType: formato,
      videoBitsPerSecond: BITRATE_VIDEO,
      audioBitsPerSecond: BITRATE_AUDIO,
    });
    const partes: Blob[] = [];
    grabador.ondataavailable = (e) => {
      if (e.data.size > 0) partes.push(e.data);
    };

    await new Promise<void>((resolve, reject) => {
      grabador.onstop = () => (senal?.aborted ? reject(senal.reason) : resolve());
      grabador.onerror = () => reject(new Error("falló la grabación"));
      const fuente = conectarCancion(audio, destino, montaje);
      grabador.start();
      fuente.start(0, inicioSeg);
      const inicio = performance.now();
      reloj = setInterval(() => {
        const pasados = (performance.now() - inicio) / 1000;
        // Redibujar sobre sí mismo mantiene el flujo de cuadros aunque la
        // imagen no cambie.
        ctx.drawImage(lienzo, 0, 0);
        onProgreso?.(Math.min(100, Math.round((100 * pasados) / duracionSeg)));
        if ((pasados >= duracionSeg || senal?.aborted) && grabador.state !== "inactive") grabador.stop();
      }, 1000 / CUADROS_POR_SEG_GRABADO);
    });

    const tipo = formato.startsWith("video/mp4") ? "video/mp4" : "video/webm";
    return { blob: new Blob(partes, { type: tipo }), extension: tipo === "video/mp4" ? "mp4" : "webm" };
  } finally {
    if (reloj) clearInterval(reloj);
    pistas.forEach((p) => p.stop());
    await audio.close();
  }
}

async function dibujarLienzo(imagen: Blob): Promise<HTMLCanvasElement> {
  const cuadro = await createImageBitmap(imagen);
  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = ANCHO_VIDEO;
    // Alto par: el codificador de MP4 no admite medidas impares.
    lienzo.height = 2 * Math.round((ANCHO_VIDEO * cuadro.height) / cuadro.width / 2);
    const ctx = lienzo.getContext("2d");
    if (!ctx) throw new Error("no se pudo preparar el video");
    ctx.drawImage(cuadro, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
  } finally {
    cuadro.close();
  }
}

export async function generarVideoImagenMusica({
  imagen,
  musicaUrl,
  ...opciones
}: Omit<Montaje, "lienzo" | "cancion"> & { imagen: Blob; musicaUrl: string }): Promise<VideoImagen> {
  const respuesta = await fetch(forzarHttps(musicaUrl), { signal: opciones.senal });
  if (!respuesta.ok) throw new Error("no se pudo bajar la canción");
  const decodificador = new OfflineAudioContext(2, 1, MUESTRAS_POR_SEG);
  const montaje: Montaje = {
    ...opciones,
    cancion: await decodificador.decodeAudioData(await respuesta.arrayBuffer()),
    lienzo: await dibujarLienzo(imagen),
  };
  opciones.senal?.throwIfAborted();

  try {
    const video = await codificarRapido(montaje);
    if (video) return video;
  } catch (error) {
    opciones.senal?.throwIfAborted();
    console.warn("La codificación rápida falló, se graba en tiempo real", error);
  }
  return grabarEnTiempoReal(montaje);
}
