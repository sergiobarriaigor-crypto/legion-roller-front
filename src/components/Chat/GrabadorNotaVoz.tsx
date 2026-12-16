"use client";

import { useEffect, useRef, useState } from "react";

const MS_MAX_NOTA_VOZ = 120_000; // 2 minutos, tope duro — corta y envía automático
const TIPOS_AUDIO_CANDIDATOS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const MENSAJE_PERMISO_DENEGADO =
  "Para enviar mensajes de audio, debes permitir el acceso al micrófono desde la configuración de tu dispositivo.";

export function soportaGrabarAudio(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

// Botón inteligente estilo WhatsApp: a diferencia de la versión anterior
// (mantener presionado), acá se toca una vez para empezar a grabar y la
// grabación sigue en curso hasta que el usuario decide cancelarla (papelera)
// o enviarla (botón enviar) — mismo patrón getUserMedia+MediaRecorder ya
// usado en CamaraHistoria.tsx (fallback de mimeType vía isTypeSupported).
export function useGrabadorAudio({
  onGrabada,
  onError,
}: {
  onGrabada: (archivo: File, duracionSeg: number) => void;
  onError: (mensaje: string) => void;
}) {
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [pausado, setPausado] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const grabadoraRef = useRef<MediaRecorder | null>(null);
  const fragmentosRef = useRef<Blob[]>([]);
  // El tiempo grabado se lleva en tramos para descontar las pausas.
  const inicioTramoRef = useRef(0);
  const acumuladoRef = useRef(0);
  const duracionCorteRef = useRef(0);
  const audioRef = useRef<AudioContext | null>(null);
  const analizadorRef = useRef<AnalyserNode | null>(null);
  const muestrasRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const idIntervaloRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const idLimiteRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canceladaRef = useRef(false);

  function limpiar() {
    if (idIntervaloRef.current) clearInterval(idIntervaloRef.current);
    if (idLimiteRef.current) clearTimeout(idLimiteRef.current);
    audioRef.current?.close().catch(() => {});
    audioRef.current = null;
    analizadorRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    idIntervaloRef.current = null;
    idLimiteRef.current = null;
  }

  function detener() {
    if (!grabadoraRef.current || grabadoraRef.current.state === "inactive") return;
    duracionCorteRef.current = msGrabados();
    grabadoraRef.current.stop();
  }

  function msGrabados(): number {
    const enCurso = grabadoraRef.current?.state === "paused" ? 0 : Date.now() - inicioTramoRef.current;
    return acumuladoRef.current + enCurso;
  }

  // Reloj visible y tope de 2 minutos: corren solo mientras no está en pausa.
  function arrancarRelojes() {
    idIntervaloRef.current = setInterval(() => {
      setSegundos(Math.round(msGrabados() / 1000));
    }, 200);
    idLimiteRef.current = setTimeout(detener, MS_MAX_NOTA_VOZ - acumuladoRef.current);
  }

  // Solo sirve para dibujar la onda: si el navegador no lo permite, se graba igual.
  function escucharNivel(stream: MediaStream) {
    try {
      const audio = new AudioContext();
      const analizador = audio.createAnalyser();
      analizador.fftSize = 512;
      audio.createMediaStreamSource(stream).connect(analizador);
      audio.resume().catch(() => {});
      audioRef.current = audio;
      analizadorRef.current = analizador;
      muestrasRef.current = new Uint8Array(analizador.fftSize);
    } catch {
      analizadorRef.current = null;
    }
  }

  // Volumen actual del micrófono, de 0 (silencio) a 1.
  function leerNivel(): number {
    const analizador = analizadorRef.current;
    const muestras = muestrasRef.current;
    if (!analizador || !muestras) return 0;
    analizador.getByteTimeDomainData(muestras);
    let suma = 0;
    for (const m of muestras) suma += ((m - 128) / 128) ** 2;
    const rms = Math.sqrt(suma / muestras.length);
    return Math.min(1, Math.max(0, rms - 0.008) * 6) ** 0.7;
  }

  function pausar() {
    const grabadora = grabadoraRef.current;
    if (!grabadora || grabadora.state !== "recording") return;
    acumuladoRef.current += Date.now() - inicioTramoRef.current;
    grabadora.pause();
    if (idIntervaloRef.current) clearInterval(idIntervaloRef.current);
    if (idLimiteRef.current) clearTimeout(idLimiteRef.current);
    setSegundos(Math.round(acumuladoRef.current / 1000));
    setPausado(true);
  }

  function continuar() {
    const grabadora = grabadoraRef.current;
    if (!grabadora || grabadora.state !== "paused") return;
    inicioTramoRef.current = Date.now();
    grabadora.resume();
    arrancarRelojes();
    setPausado(false);
  }

  async function iniciar() {
    if (grabando) return;
    canceladaRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType =
        TIPOS_AUDIO_CANDIDATOS.find((t) => MediaRecorder.isTypeSupported(t)) ?? "audio/webm";
      const grabadora = new MediaRecorder(stream, { mimeType });
      fragmentosRef.current = [];
      grabadora.ondataavailable = (e) => {
        if (e.data.size > 0) fragmentosRef.current.push(e.data);
      };
      grabadora.onstop = () => {
        const duracionSeg = Math.round(duracionCorteRef.current / 1000);
        limpiar();
        setGrabando(false);
        setPausado(false);
        setSegundos(0);
        // Cancelada o menos de 1s (toque accidental): se descarta en silencio.
        if (canceladaRef.current || duracionSeg < 1) return;
        // El Blob final se declara "audio/webm" liso (sin ";codecs=...") —
        // mismo motivo que VideoTrimmer.tsx: el mimeType con coma rompe el
        // parseo de Content-Type en multer/busboy al subir.
        const blob = new Blob(fragmentosRef.current, { type: "audio/webm" });
        const archivo = new File([blob], "nota-voz.webm", { type: "audio/webm" });
        onGrabada(archivo, duracionSeg);
      };
      grabadoraRef.current = grabadora;
      acumuladoRef.current = 0;
      inicioTramoRef.current = Date.now();
      grabadora.start();
      escucharNivel(stream);
      setGrabando(true);
      setPausado(false);
      setSegundos(0);
      arrancarRelojes();
    } catch (err) {
      const nombre = err instanceof Error ? err.name : "";
      onError(
        nombre === "NotAllowedError" || nombre === "SecurityError"
          ? MENSAJE_PERMISO_DENEGADO
          : "No se pudo acceder al micrófono.",
      );
    }
  }

  function cancelar() {
    if (!grabando) return;
    canceladaRef.current = true;
    detener();
  }

  function enviar() {
    if (!grabando) return;
    canceladaRef.current = false;
    detener();
  }

  // Si la pantalla se desmonta con la grabación en curso (el usuario navega a
  // otra conversación), se descarta en vez de quedar un MediaRecorder vivo.
  useEffect(() => {
    return () => {
      canceladaRef.current = true;
      detener();
      limpiar();
    };
     
  }, []);

  return {
    grabando,
    pausado,
    segundos,
    iniciar,
    pausar,
    continuar,
    cancelar,
    enviar,
    leerNivel,
    puedePausar: typeof MediaRecorder !== "undefined" && "pause" in MediaRecorder.prototype,
  };
}
