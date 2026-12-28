// Velocidad máxima CREÍBLE de un recorrido: la mayor velocidad SOSTENIDA, no el
// pico de un único tramo entre dos puntos.
//
// Por qué no un solo tramo (reporte de usuarios del 28-12-2026, comprobado con
// 127 recorridos reales): varias grabaciones antiguas guardaron ráfagas de
// puntos con casi la misma hora (la hora de ENTREGA, no la de la lectura del
// GPS). Metros reales divididos por milisegundos daban cifras como
// 676.287 km/h, y el punto siguiente, de la misma ráfaga, las "confirmaba".
//
// Criterio actual:
//   1. Cada ráfaga (puntos dentro de AGRUPAR_SEG) cuenta como un solo punto: el
//      último, que es el que corresponde a la hora guardada.
//   2. Se recorren ventanas de al menos TRAMOS_MINIMOS tramos y VENTANA_MIN_SEG
//      segundos. La velocidad de la ventana es la MEDIANA de sus tramos: un
//      salto suelto del GPS no puede decidirla.
//   3. Una ventana por sobre TECHO_KMH no es patinaje y se descarta.
//
// Costo conocido y aceptado: un pique muy corto (menos de unos 10 s) sale más
// bajo que su pico instantáneo.
//
// `puntos` nunca se modifica: distancia, trazado y grabación no dependen de esto.
import { distanciaHaversineKm, type PuntoGps } from "@/lib/geo";

const AGRUPAR_SEG = 2; // mismo valor que DT_MINIMO_CONFIABLE_SEG en geo.ts
const TRAMOS_MINIMOS = 5;
const VENTANA_MIN_SEG = 12;
const TECHO_KMH = 115; // mismo valor que KMH_SALTO_SOSPECHOSO en grabacionGps.ts

export interface VelocidadMaximaValidadaV2 {
  kmh: number;
  indice: number; // índice en `puntos` donde se alcanzó, -1 si no se pudo calcular
  punto: PuntoGps | null;
}

interface Tramo {
  kmh: number;
  indice: number; // índice en `puntos` del extremo final del tramo
}

// Índices (en `puntos`) que quedan después de juntar las ráfagas. El primer
// punto del recorrido siempre se conserva.
function agruparRafagas(puntos: PuntoGps[]): number[] {
  const indices: number[] = [];
  let inicioGrupoMs = 0;
  for (let i = 0; i < puntos.length; i++) {
    const t = puntos[i].timestamp;
    if (indices.length > 0) {
      if (t < puntos[indices[indices.length - 1]].timestamp) continue; // hora hacia atrás
      if (t - inicioGrupoMs < AGRUPAR_SEG * 1000) {
        if (indices.length > 1) indices[indices.length - 1] = i;
        continue;
      }
    }
    indices.push(i);
    inicioGrupoMs = t;
  }
  return indices;
}

function tramoMediano(tramos: Tramo[]): Tramo {
  const orden = [...tramos].sort((a, b) => a.kmh - b.kmh);
  return orden[Math.floor((orden.length - 1) / 2)];
}

export function velocidadMaximaValidadaV2(puntos: PuntoGps[]): VelocidadMaximaValidadaV2 {
  const indices = agruparRafagas(puntos);
  const tramos: Tramo[] = [];
  const segundos: number[] = [];
  for (let k = 1; k < indices.length; k++) {
    const a = puntos[indices[k - 1]];
    const b = puntos[indices[k]];
    const dtSeg = (b.timestamp - a.timestamp) / 1000;
    if (dtSeg <= 0) continue;
    tramos.push({ kmh: (distanciaHaversineKm(a, b) / dtSeg) * 3600, indice: indices[k] });
    segundos.push(dtSeg);
  }

  let mejor: Tramo | null = null;
  const considerar = (ventana: Tramo[]) => {
    const candidato = tramoMediano(ventana);
    if (candidato.kmh <= TECHO_KMH && (!mejor || candidato.kmh > mejor.kmh)) mejor = candidato;
  };

  let huboVentana = false;
  for (let i = 0; i < tramos.length; i++) {
    let fin = i;
    let duracion = 0;
    while (fin < tramos.length && (fin - i < TRAMOS_MINIMOS || duracion < VENTANA_MIN_SEG)) {
      duracion += segundos[fin];
      fin++;
    }
    if (fin - i < TRAMOS_MINIMOS || duracion < VENTANA_MIN_SEG) break;
    huboVentana = true;
    considerar(tramos.slice(i, fin));
  }
  // Recorrido demasiado corto para una ventana completa: vale todo lo que hay.
  if (!huboVentana && tramos.length > 0) considerar(tramos);

  const ganador = mejor as Tramo | null;
  if (!ganador) return { kmh: 0, indice: -1, punto: null };
  return { kmh: ganador.kmh, indice: ganador.indice, punto: puntos[ganador.indice] };
}
