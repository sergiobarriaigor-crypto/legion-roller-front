// Cómo se escribe el tiempo de un recorrido: «45 min», «2 h», «3 h 15 min».
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const min = minutos % 60;
  if (horas === 0) return `${min} min`;
  if (min === 0) return `${horas} h`;
  return `${horas} h ${min} min`;
}

// Versión más corta para totales largos (perfil, historial, tarjeta de compartir):
// menos de 1 hora «45 min»; de 1 a 99 horas «9 h 40» (sin repetir «min»);
// 100 horas o más solo horas «172 h». Los demás lugares siguen con la anterior.
export function formatearDuracionCorta(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  const horas = Math.floor(total / 60);
  const min = total % 60;
  if (horas === 0) return `${min} min`;
  if (horas >= 100 || min === 0) return `${horas} h`;
  return `${horas} h ${min}`;
}

export function formatearDuracionSeg(segundos: number): string {
  return formatearDuracion(Math.round(segundos / 60));
}
