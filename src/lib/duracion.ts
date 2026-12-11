// Cómo se escribe el tiempo de un recorrido: «45 min», «2 h», «3 h 15 min».
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const min = minutos % 60;
  if (horas === 0) return `${min} min`;
  if (min === 0) return `${horas} h`;
  return `${horas} h ${min} min`;
}

export function formatearDuracionSeg(segundos: number): string {
  return formatearDuracion(Math.round(segundos / 60));
}
