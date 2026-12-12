"use client";

// Seguimiento del video 3D (flyover) FUERA de cualquier pantalla.
//
// El video 3D se arma en el servidor (1 a 3 min). Antes el seguimiento vivía dentro de
// CompartirRecorridoModal y se cortaba al cerrar esa ventana. Acá vive a nivel de módulo,
// igual que videoRecorridoTrabajo.ts con el video normal: sigue consultando mientras se
// navega por la app, y la cinta global (CintaVideoRecorrido) muestra el avance y avisa
// cuando termina. El aviso por notificación del sistema lo sigue mandando el servidor.
//
// Límite real: el servidor solo informa pendiente / procesando / listo / error, así que el
// porcentaje es una estimación por tiempo (sube rápido al principio y se frena en 95 hasta
// que termina). Si la app se cierra del todo, el seguimiento se pierde (queda la
// notificación del servidor y el video, que se ve al volver a abrir Compartir → 3D).

import { useSyncExternalStore } from "react";
import { ApiError } from "@/lib/api";
import {
  estadoFlyoverPorId,
  estadoFlyoverPorRecorrido,
  solicitarFlyover,
  type EstadoFlyover,
  type EstiloFlyover,
} from "@/lib/flyover";
import type { DatosTarjetaRecorrido } from "@/lib/tarjetaRecorrido";

export interface ContextoTrabajoFlyover {
  recorridoId: number;
  token: string | null;
  datos: DatosTarjetaRecorrido;
  distanciaMaximaPreviaKm?: number;
}

export interface TrabajoFlyover {
  contexto: ContextoTrabajoFlyover | null;
  estadoFlyover: EstadoFlyover | null;
  cargando: boolean;
  error: string;
  porcentaje: number;
  // true si el porcentaje viene del servidor (avance real); false = estimación por tiempo.
  progresoReal: boolean;
  // La ventana de compartir de ESTE recorrido está abierta (la cinta y el aviso se ocultan).
  modalVisible: boolean;
  // Terminó mientras la ventana estaba cerrada: mostrar «Tu video 3D está listo».
  avisoListo: boolean;
  // Pidieron abrir el resultado desde la cinta o el aviso.
  abrirGlobal: boolean;
}

const INICIAL: TrabajoFlyover = {
  contexto: null,
  estadoFlyover: null,
  cargando: false,
  error: "",
  porcentaje: 0,
  progresoReal: false,
  modalVisible: false,
  avisoListo: false,
  abrirGlobal: false,
};

const INTERVALO_SONDEO_MS = 4000;
const INTERVALO_TICK_MS = 1000;
const MAX_PORCENTAJE_ESTIMADO = 95;
const CONSTANTE_TIEMPO_SEG = 75;

let estadoActual: TrabajoFlyover = INICIAL;
const oyentes = new Set<() => void>();
let inicioMs = 0;
let sondeo: ReturnType<typeof setInterval> | null = null;
let tick: ReturnType<typeof setInterval> | null = null;

function emitir(): void {
  for (const oyente of oyentes) oyente();
}

function poner(cambios: Partial<TrabajoFlyover>): void {
  estadoActual = { ...estadoActual, ...cambios };
  emitir();
}

export function flyoverEnCurso(t: TrabajoFlyover): boolean {
  const e = t.estadoFlyover?.estado;
  return e === "pendiente" || e === "procesando";
}

function detenerSeguimiento(): void {
  if (sondeo) {
    clearInterval(sondeo);
    sondeo = null;
  }
  if (tick) {
    clearInterval(tick);
    tick = null;
  }
}

function porcentajeEstimado(): number {
  const s = Math.max(0, Date.now() - inicioMs) / 1000;
  return Math.min(MAX_PORCENTAJE_ESTIMADO, Math.round(100 * (1 - Math.exp(-s / CONSTANTE_TIEMPO_SEG))));
}

// Si el servidor informa su avance real se usa ese (sin retroceder, y sin llegar a 100
// hasta que el video esté listo); si no (servidor anterior), queda la estimación por tiempo.
function progresoDelServidor(estado: EstadoFlyover): Partial<TrabajoFlyover> {
  if (typeof estado.progreso !== "number") return { progresoReal: false };
  const real = Math.min(99, Math.max(0, Math.round(estado.progreso)));
  return { progresoReal: true, porcentaje: Math.max(estadoActual.porcentaje, real) };
}

function iniciarSeguimiento(inicial: EstadoFlyover, token: string | null): void {
  const id = inicial.id;
  detenerSeguimiento();
  inicioMs = Date.now();
  poner({ porcentaje: 0, progresoReal: false });
  poner(progresoDelServidor(inicial));
  tick = setInterval(() => {
    if (!flyoverEnCurso(estadoActual) || estadoActual.progresoReal) return;
    const nuevo = porcentajeEstimado();
    // Nunca retrocede.
    if (nuevo > estadoActual.porcentaje) poner({ porcentaje: nuevo });
  }, INTERVALO_TICK_MS);
  sondeo = setInterval(async () => {
    if (!token) return;
    try {
      const estado = await estadoFlyoverPorId(id, token);
      if (estado.estado === "listo" || estado.estado === "error") {
        detenerSeguimiento();
        poner({
          estadoFlyover: estado,
          porcentaje: estado.estado === "listo" ? 100 : 0,
          avisoListo: !estadoActual.modalVisible,
        });
      } else {
        poner({ estadoFlyover: estado, ...progresoDelServidor(estado) });
      }
    } catch {
      // Un fallo de red suelto no corta el seguimiento: se reintenta en el próximo ciclo.
    }
  }, INTERVALO_SONDEO_MS);
}

/** Consulta si este recorrido ya tiene un video 3D (y reanuda el seguimiento si está en curso). */
export async function consultarFlyoverInicial(contexto: ContextoTrabajoFlyover): Promise<void> {
  if (!contexto.token) return;
  const mismo = estadoActual.contexto?.recorridoId === contexto.recorridoId;
  if (mismo && (estadoActual.estadoFlyover !== null || estadoActual.cargando)) return;
  // Mientras otro recorrido genera su video 3D no se cambia de recorrido: se perdería su seguimiento.
  if (!mismo && flyoverEnCurso(estadoActual)) return;
  if (!mismo) {
    detenerSeguimiento();
    estadoActual = { ...INICIAL, modalVisible: estadoActual.modalVisible, contexto };
  } else {
    estadoActual = { ...estadoActual, contexto };
  }
  poner({ cargando: true });
  try {
    const estado = await estadoFlyoverPorRecorrido(contexto.recorridoId, contexto.token);
    if (estadoActual.contexto?.recorridoId !== contexto.recorridoId) return;
    poner({ estadoFlyover: estado });
    if (estado && (estado.estado === "pendiente" || estado.estado === "procesando")) {
      iniciarSeguimiento(estado, contexto.token);
    }
  } catch {
    // Sin video previo (o error de red): queda en null y se puede generar uno nuevo.
  } finally {
    if (estadoActual.contexto?.recorridoId === contexto.recorridoId) poner({ cargando: false });
  }
}

/** Pide el video 3D al servidor. Devuelve false si otro recorrido ya está generando el suyo. */
export async function solicitarTrabajoFlyover(
  contexto: ContextoTrabajoFlyover,
  estilo: EstiloFlyover,
): Promise<boolean> {
  if (!contexto.token) return false;
  const mismo = estadoActual.contexto?.recorridoId === contexto.recorridoId;
  if (!mismo && flyoverEnCurso(estadoActual)) return false;
  if (mismo && (estadoActual.cargando || flyoverEnCurso(estadoActual))) return false;
  if (!mismo) detenerSeguimiento();
  estadoActual = {
    ...INICIAL,
    modalVisible: estadoActual.modalVisible,
    contexto,
    estadoFlyover: mismo ? estadoActual.estadoFlyover : null,
    cargando: true,
  };
  emitir();
  try {
    const estado = await solicitarFlyover(contexto.recorridoId, contexto.token, estilo);
    poner({ estadoFlyover: estado, error: "" });
    if (estado.estado === "pendiente" || estado.estado === "procesando") {
      iniciarSeguimiento(estado, contexto.token);
    }
  } catch (err) {
    poner({
      error: err instanceof ApiError ? err.message : "No se pudo iniciar la generación del video 3D.",
    });
  } finally {
    poner({ cargando: false });
  }
  return true;
}

/** Vuelve a la pantalla de elegir estilo («Generar en otro estilo»). No corta uno en curso. */
export function limpiarFlyover(): void {
  if (flyoverEnCurso(estadoActual)) return;
  detenerSeguimiento();
  poner({ estadoFlyover: null, error: "", porcentaje: 0, avisoListo: false });
}

export function marcarModalFlyoverVisible(visible: boolean): void {
  if (estadoActual.modalVisible === visible && !(visible && estadoActual.avisoListo)) return;
  poner({ modalVisible: visible, ...(visible ? { avisoListo: false } : {}) });
}

export function ocultarAvisoFlyoverListo(): void {
  if (!estadoActual.avisoListo) return;
  poner({ avisoListo: false });
}

export function pedirAbrirResultadoFlyover(): void {
  poner({ abrirGlobal: true, avisoListo: false });
}

export function cerrarResultadoFlyoverGlobal(): void {
  if (!estadoActual.abrirGlobal) return;
  poner({ abrirGlobal: false });
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function leer(): TrabajoFlyover {
  return estadoActual;
}

export function useTrabajoFlyover(): TrabajoFlyover {
  return useSyncExternalStore(suscribir, leer, () => INICIAL);
}
