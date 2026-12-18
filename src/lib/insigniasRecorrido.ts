// Insignias ("logros") que se pueden mostrar en la tarjeta de imagen al
// compartir un recorrido. Solo se calculan con datos que la app ya tiene a
// mano: los números del propio recorrido y, si el llamador lo pasa, la
// distancia del recorrido más largo que el usuario ya tenía guardado. No hay
// "récord de velocidad" porque la lista de Mis Rutas no trae la velocidad
// máxima de cada recorrido anterior.
export interface DatosInsignias {
  distanciaKm: number;
  duracionSeg: number;
  velocidadMaxima: number;
  // Distancia del recorrido más largo entre los OTROS guardados de este
  // usuario. undefined/0 = no hay otros con los que comparar.
  distanciaMaximaPreviaKm?: number;
}

// Orden = prioridad. La tarjeta muestra como máximo 2, así que solo entran
// las primeras (y cada texto tiene que caber en un chip: <= 22 caracteres).
export function calcularInsignias(d: DatosInsignias): string[] {
  const insignias: string[] = [];

  if (d.distanciaMaximaPreviaKm && d.distanciaMaximaPreviaKm > 0 && d.distanciaKm > d.distanciaMaximaPreviaKm) {
    insignias.push("Tu recorrido más largo");
  }

  if (d.distanciaKm >= 42) insignias.push("Distancia de maratón");
  else if (d.distanciaKm >= 21) insignias.push("Media maratón");
  else if (d.distanciaKm >= 10) insignias.push("10 km o más");
  else if (d.distanciaKm >= 5) insignias.push("5 km o más");

  const horas = d.duracionSeg / 3600;
  if (horas >= 2) insignias.push("2 horas rodando");
  else if (horas >= 1) insignias.push("1 hora rodando");

  if (d.velocidadMaxima >= 30) insignias.push("Pico de 30+ km/h");

  return insignias;
}
