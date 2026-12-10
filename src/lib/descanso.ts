// GPS-06 -- descanso voluntario como DATO ESTADÍSTICO, independiente del motor
// GPS: la grabación sigue igual durante todo el recorrido. Acá solo se lleva un
// contador de pausas. grabacionGps.ts entrega una copia de cada lectura para
// poder terminar el contador al volver a patinar; nada de lo que pasa acá
// cambia qué puntos se graban.
//
// Estado a nivel de módulo: sobrevive al cambio de pestaña y se pierde con una
// recarga real de la página (ver H-46).
import type { PosicionSimple } from "./geolocacionNativa";
import { distanciaHaversineKm } from "./geo";

export const CRITERIOS_DESCANSO = {
  // Reanudación automática: primero hay que haberse detenido...
  kmhDetenido: 3,
  segParaArmar: 20,
  // ...y después patinar de verdad, de forma sostenida.
  kmhPatinando: 7,
  segSostenido: 15,
  metrosNetos: 25,
  precisionMaximaM: 20,
  huecoMaximoSeg: 5,
} as const;

export interface Descanso {
  inicio: number;
  fin: number | null;
  origenFin: "manual" | "automatico" | null;
}

export interface EstadoDescanso {
  desde: number | null;
  // Hora en que se reanudó solo (null si fue a mano o no hubo descanso).
  reanudadoEn: number | null;
}

const SIN_DESCANSO: EstadoDescanso = { desde: null, reanudadoEn: null };

let descansos: Descanso[] = [];
let estado: EstadoDescanso = SIN_DESCANSO;
const suscriptores = new Set<() => void>();

// Detector, válido solo para el descanso en curso.
let armado = false;
let quietoDesde: number | null = null;
let movimiento: { lat: number; lon: number; timestamp: number } | null = null;
let ultimaLecturaConfiable: number | null = null;

function publicar(nuevo: EstadoDescanso): void {
  estado = nuevo;
  suscriptores.forEach((avisar) => avisar());
}

function descansoEnCurso(): Descanso | null {
  const ultimo = descansos[descansos.length - 1];
  return ultimo && ultimo.fin === null ? ultimo : null;
}

function cerrar(fin: number, origenFin: "manual" | "automatico"): void {
  const actual = descansoEnCurso();
  if (!actual) return;
  actual.fin = Math.max(actual.inicio, fin);
  actual.origenFin = origenFin;
  publicar({ desde: null, reanudadoEn: origenFin === "automatico" ? actual.fin : null });
}

export function iniciarDescanso(): void {
  if (descansoEnCurso()) return;
  const ahora = Date.now();
  descansos.push({ inicio: ahora, fin: null, origenFin: null });
  armado = false;
  quietoDesde = null;
  movimiento = null;
  ultimaLecturaConfiable = null;
  publicar({ desde: ahora, reanudadoEn: null });
}

export function terminarDescanso(): void {
  cerrar(Date.now(), "manual");
}

// Se llama al empezar y al terminar un recorrido.
export function reiniciarDescansos(): void {
  descansos = [];
  publicar(SIN_DESCANSO);
}

export function obtenerEstadoDescanso(): EstadoDescanso {
  return estado;
}

export function suscribirDescanso(avisar: () => void): () => void {
  suscriptores.add(avisar);
  return () => {
    suscriptores.delete(avisar);
  };
}

export function obtenerDescansos(): Descanso[] {
  return descansos.map((d) => ({ ...d }));
}

// Lo que se envía al guardar el recorrido. Si se termina descansando, ese
// descanso se cierra en este momento.
export function descansosParaGuardar(): {
  inicio: number;
  fin: number;
  origen: "manual" | "automatico" | "termino";
}[] {
  return descansos.map((d) => ({
    inicio: Math.round(d.inicio),
    fin: Math.round(d.fin ?? Date.now()),
    origen: d.origenFin ?? "termino",
  }));
}

// Tiempos de un recorrido guardado. null si no tuvo pausas: esos recorridos se
// muestran como siempre. La velocidad en movimiento descuenta lo recorrido
// durante las pausas (por ejemplo, caminando).
export function resumirTiempos(r: {
  distanciaKm: number;
  duracionSeg: number;
  cantidadDescansos?: number | null;
  descansoSeg?: number | null;
  distanciaDescansoKm?: number | null;
}): {
  cantidad: number;
  descansoSeg: number;
  movimientoSeg: number;
  velocidadMovimiento: number | null;
} | null {
  if (!r.cantidadDescansos || r.descansoSeg == null) return null;
  const movimientoSeg = Math.max(0, r.duracionSeg - r.descansoSeg);
  const km = Math.max(0, r.distanciaKm - (r.distanciaDescansoKm ?? 0));
  return {
    cantidad: r.cantidadDescansos,
    descansoSeg: r.descansoSeg,
    movimientoSeg,
    velocidadMovimiento: movimientoSeg > 0 ? km / (movimientoSeg / 3600) : null,
  };
}

// Recibe una copia de cada lectura del GPS, solo para terminar el contador
// cuando se vuelve a patinar. No devuelve nada: no decide sobre la grabación.
export function observarLecturaDescanso(pos: PosicionSimple): void {
  const actual = descansoEnCurso();
  if (!actual) return;

  // Sin velocidad informada, con mala precisión o simulada: no sirve para
  // reanudar.
  if (pos.speed === null || pos.simulated === true || pos.accuracy > CRITERIOS_DESCANSO.precisionMaximaM) {
    return;
  }
  const kmh = pos.speed * 3.6;
  const t = pos.time ?? Date.now();
  // Lecturas anteriores al descanso o desordenadas.
  if (t < actual.inicio || (ultimaLecturaConfiable !== null && t < ultimaLecturaConfiable)) return;

  if (ultimaLecturaConfiable !== null && t - ultimaLecturaConfiable > CRITERIOS_DESCANSO.huecoMaximoSeg * 1000) {
    quietoDesde = null;
    movimiento = null;
  }
  ultimaLecturaConfiable = t;

  if (!armado) {
    if (kmh < CRITERIOS_DESCANSO.kmhDetenido) {
      quietoDesde ??= t;
      if (t - quietoDesde >= CRITERIOS_DESCANSO.segParaArmar * 1000) armado = true;
    } else {
      quietoDesde = null;
    }
  } else if (kmh > CRITERIOS_DESCANSO.kmhPatinando) {
    movimiento ??= { lat: pos.lat, lon: pos.lon, timestamp: t };
    const sostenido = t - movimiento.timestamp >= CRITERIOS_DESCANSO.segSostenido * 1000;
    const metros = distanciaHaversineKm(movimiento, { lat: pos.lat, lon: pos.lon, timestamp: t }) * 1000;
    if (sostenido && metros > CRITERIOS_DESCANSO.metrosNetos) {
      // El descanso termina cuando empezó el movimiento, no ahora.
      cerrar(movimiento.timestamp, "automatico");
    }
  } else {
    movimiento = null;
  }
}
