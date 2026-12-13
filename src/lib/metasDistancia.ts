import { HITOS_DISTANCIA_KM } from "@/lib/perfil";

// Aviso de celebración al cruzar una meta de "Distancias Alcanzadas" del
// perfil. Las metas se comparan contra la mejor distancia de UNA sola ruta
// (mejorDistanciaRuta), igual que en el perfil.

export const MENSAJES_META: Record<number, { emoji: string; mensaje: string }> = {
  5: { emoji: "🛼", mensaje: "¡Ya calentamos motores! Ahora empieza lo bueno." },
  10: { emoji: "✨", mensaje: "¡Oficialmente tienes más ganas de rodar que de caminar!" },
  20: { emoji: "😎", mensaje: "¡Esto ya no es un paseíto!" },
  40: { emoji: "🚀", mensaje: "¿Seguro que no tienes un motor escondido?" },
  60: { emoji: "💪", mensaje: "Tus piernas quieren renunciar, pero tu espíritu roller no las deja." },
  70: { emoji: "🏅", mensaje: "¡Modo leyenda activado! Mañana negociamos con las piernas." },
  100: { emoji: "💯", mensaje: "¡Tres dígitos sobre ruedas! Oficialmente de otro planeta." },
  150: { emoji: "🤯", mensaje: "¿Eres humano o vienes con rodamientos de fábrica?" },
  200: { emoji: "👑", mensaje: "¡La carretera se rinde ante ti! Eres una leyenda del Roller." },
};

/** Desde esta meta (km) la celebración es la grande (sonido largo y más efectos). */
export const META_EPICA_DESDE_KM = 100;

/**
 * Meta más alta que cruza esta ruta: la que no estaba lograda antes
 * (mejorAntes < meta) y sí queda lograda ahora (distanciaKm >= meta). Si se
 * cruzan varias de una vez (ej. primera ruta de 25 km) devuelve solo la más
 * alta. null si no se cruzó ninguna o si no se pudo conocer la mejor anterior.
 */
export function metaCruzada(mejorAntes: number | null, distanciaKm: number): number | null {
  if (mejorAntes === null || !Number.isFinite(mejorAntes) || !Number.isFinite(distanciaKm)) return null;
  let cruzada: number | null = null;
  for (const km of HITOS_DISTANCIA_KM) {
    if (mejorAntes < km && distanciaKm >= km) cruzada = km;
  }
  return cruzada;
}
