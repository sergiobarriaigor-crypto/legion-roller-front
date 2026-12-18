"use client";

// Trabajo de generación del video del recorrido, FUERA de cualquier pantalla.
//
// Antes el video se generaba dentro de CompartirRecorridoModal (estado local): si
// la persona cerraba esa ventana, el trabajo se perdía. Acá vive a nivel de
// módulo, así sigue corriendo mientras se navega por la app, y la cinta global
// (CintaVideoRecorrido) puede mostrar el avance y avisar cuando termina.
//
// Límite real: el video se graba EN TIEMPO REAL dentro del teléfono (canvas +
// MediaRecorder). Navegar por la app no lo detiene, pero salir de la app o
// apagar la pantalla puede pausarlo. El porcentaje es una estimación por tiempo
// (el motor de grabación está congelado y no informa su avance real).

import { useSyncExternalStore } from "react";
import type { EtapaVideoRecorridoV2 } from "@/lib/video2dV2/generarVideoRecorridoV2";
import type { DatosTarjetaRecorrido } from "@/lib/tarjetaRecorrido";

export type EstadoTrabajoVideo = "inactivo" | "generando" | "listo" | "error";

export interface ContextoTrabajoVideo {
  recorridoId: number;
  token: string | null;
  datos: DatosTarjetaRecorrido;
  distanciaMaximaPreviaKm?: number;
}

export interface TrabajoVideo {
  estado: EstadoTrabajoVideo;
  contexto: ContextoTrabajoVideo | null;
  etapa: EtapaVideoRecorridoV2;
  porcentaje: number;
  blob: Blob | null;
  url: string | null;
  error: string;
  // La ventana de compartir de ESTE recorrido está abierta (la cinta y el aviso se ocultan).
  modalVisible: boolean;
  // Terminó mientras la ventana estaba cerrada: mostrar "Tu video está listo".
  avisoListo: boolean;
  // Pidieron abrir el resultado desde la cinta o el aviso.
  abrirGlobal: boolean;
}

export interface ControlProgresoVideo {
  onEtapa: (etapa: EtapaVideoRecorridoV2) => void;
  onDuracionEsperada: (segundos: number) => void;
}

const INICIAL: TrabajoVideo = {
  estado: "inactivo",
  contexto: null,
  etapa: "preparando",
  porcentaje: 0,
  blob: null,
  url: null,
  error: "",
  modalVisible: false,
  avisoListo: false,
  abrirGlobal: false,
};

// Si el motor no informa la duración (respaldo V1), se asume lo mismo que ya usa la app.
const DURACION_POR_DEFECTO_SEG = 20;
const MAX_PORCENTAJE_ESTIMADO = 97;
const INTERVALO_TICK_MS = 250;

let estadoActual: TrabajoVideo = INICIAL;
const oyentes = new Set<() => void>();

let inicioMs = 0;
let inicioGrabacionMs = 0;
let duracionEsperadaSeg: number | null = null;
let temporizador: ReturnType<typeof setInterval> | null = null;

function emitir(): void {
  for (const oyente of oyentes) oyente();
}

function poner(cambios: Partial<TrabajoVideo>): void {
  estadoActual = { ...estadoActual, ...cambios };
  emitir();
}

function calcularPorcentaje(etapa: EtapaVideoRecorridoV2): number {
  const ahora = Date.now();
  if (etapa === "preparando" || inicioGrabacionMs === 0) {
    const s = (ahora - inicioMs) / 1000;
    return Math.min(10, 10 * (1 - Math.exp(-s / 5)));
  }
  const s = (ahora - inicioGrabacionMs) / 1000;
  const total = (duracionEsperadaSeg ?? DURACION_POR_DEFECTO_SEG) * 1.1 + 2;
  const base = 10 + 86 * Math.min(1, s / total);
  return etapa === "finalizando" ? Math.max(base, 90) : base;
}

function detenerTemporizador(): void {
  if (temporizador) {
    clearInterval(temporizador);
    temporizador = null;
  }
}

function arrancarTemporizador(): void {
  detenerTemporizador();
  temporizador = setInterval(() => {
    if (estadoActual.estado !== "generando") return;
    const nuevo = Math.min(MAX_PORCENTAJE_ESTIMADO, Math.round(calcularPorcentaje(estadoActual.etapa)));
    // Nunca retrocede.
    if (nuevo > estadoActual.porcentaje) poner({ porcentaje: nuevo });
  }, INTERVALO_TICK_MS);
}

function soltarUrl(): void {
  if (estadoActual.url) URL.revokeObjectURL(estadoActual.url);
}

/** Arranca la generación. Devuelve false si ya hay un video generándose. */
export async function iniciarTrabajoVideo(
  contexto: ContextoTrabajoVideo,
  ejecutar: (control: ControlProgresoVideo) => Promise<Blob>,
): Promise<boolean> {
  if (estadoActual.estado === "generando") return false;
  soltarUrl();
  inicioMs = Date.now();
  inicioGrabacionMs = 0;
  duracionEsperadaSeg = null;
  const visible = estadoActual.modalVisible;
  estadoActual = { ...INICIAL, estado: "generando", contexto, modalVisible: visible };
  emitir();
  arrancarTemporizador();

  const control: ControlProgresoVideo = {
    onEtapa: (etapa) => {
      if (etapa !== "preparando" && inicioGrabacionMs === 0) inicioGrabacionMs = Date.now();
      poner({ etapa });
    },
    onDuracionEsperada: (segundos) => {
      if (segundos > 0) duracionEsperadaSeg = segundos;
    },
  };

  try {
    const blob = await ejecutar(control);
    detenerTemporizador();
    const url = URL.createObjectURL(blob);
    poner({
      estado: "listo",
      blob,
      url,
      porcentaje: 100,
      error: "",
      avisoListo: !estadoActual.modalVisible,
    });
  } catch (err) {
    detenerTemporizador();
    console.error("[video-error]", err);
    const detalle = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    poner({
      estado: "error",
      error: `Error al generar video: ${detalle}`,
      porcentaje: 0,
      avisoListo: !estadoActual.modalVisible,
    });
  }
  return true;
}

/** Descarta el video ya generado (o el error) para poder generar otro. No corta uno en curso. */
export function descartarTrabajoVideo(): void {
  if (estadoActual.estado === "generando") return;
  soltarUrl();
  estadoActual = { ...INICIAL, modalVisible: estadoActual.modalVisible };
  emitir();
}

export function marcarModalVideoVisible(visible: boolean): void {
  if (estadoActual.modalVisible === visible && !(visible && estadoActual.avisoListo)) return;
  poner({ modalVisible: visible, ...(visible ? { avisoListo: false } : {}) });
}

export function ocultarAvisoVideoListo(): void {
  if (!estadoActual.avisoListo) return;
  poner({ avisoListo: false });
}

export function pedirAbrirResultadoVideo(): void {
  poner({ abrirGlobal: true, avisoListo: false });
}

export function cerrarResultadoVideoGlobal(): void {
  if (!estadoActual.abrirGlobal) return;
  poner({ abrirGlobal: false });
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function leer(): TrabajoVideo {
  return estadoActual;
}

export function useTrabajoVideo(): TrabajoVideo {
  return useSyncExternalStore(suscribir, leer, () => INICIAL);
}
