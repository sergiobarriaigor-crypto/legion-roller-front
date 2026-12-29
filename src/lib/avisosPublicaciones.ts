// Qué publicaciones de Comunidad son novedad para la campana. Lo visto se
// recuerda en este teléfono; no se guarda nada en el servidor.
import type { Publicacion } from "./publicaciones";

export interface PublicacionesVistas {
  // Fecha de la publicación más reciente que ya existía la primera vez.
  desde: string;
  vistas: number[];
}

// Pasado este plazo deja de ser novedad aunque no se haya tocado.
const DIAS_COMO_NOVEDAD = 7;

// La primera vez solo se toma nota: lo antiguo no es novedad.
export function estadoInicial(lista: Publicacion[]): PublicacionesVistas {
  const desde = lista.reduce((max, p) => (p.createdAt > max ? p.createdAt : max), "");
  return { desde, vistas: [] };
}

export function publicacionesNuevas(
  lista: Publicacion[],
  estado: PublicacionesVistas,
  ahora = Date.now(),
): Publicacion[] {
  const limite = ahora - DIAS_COMO_NOVEDAD * 24 * 60 * 60 * 1000;
  return lista.filter(
    (p) => p.createdAt > estado.desde && !estado.vistas.includes(p.id) && Date.parse(p.createdAt) >= limite,
  );
}

export function marcarVista(estado: PublicacionesVistas, id: number): PublicacionesVistas {
  return { ...estado, vistas: [...estado.vistas, id].slice(-200) };
}
