// Grupo de patines de cada persona (opcional): su insignia reemplaza a la de la
// app en sus fotos y videos de ruta, y puede verse en «Patinadores activos».
import { apiPut } from "@/lib/api";

export interface GrupoPerfil {
  nombre: string | null;
  insigniaUrl: string | null;
  enContenido: boolean;
  enActivos: boolean;
}

export const GRUPO_VACIO: GrupoPerfil = { nombre: null, insigniaUrl: null, enContenido: true, enActivos: true };

// La insignia ya descargada, lista para dibujarse en una foto o un video.
export interface InsigniaGrupo {
  insigniaDataUrl: string;
  nombre: string | null;
}

// Marca pequeña de la app cuando la foto o el video lleva la insignia del grupo.
export const TEXTO_HECHO_CON = "Hecho con Legión Roller";

export function guardarGrupo(grupo: GrupoPerfil, token: string | null) {
  return apiPut<GrupoPerfil>(
    "/perfil/grupo",
    {
      nombre: grupo.nombre ?? "",
      insigniaUrl: grupo.insigniaUrl,
      enContenido: grupo.enContenido,
      enActivos: grupo.enActivos,
    },
    token,
  );
}

// Para que un grupo que ya tiene logo lo adapte a las medidas de la app (no
// para inventar uno): se copia, se adjunta el logo en la IA y listo.
export const TEXTO_PARA_IA =
  "Te adjunto el logo de mi grupo. Adáptalo para usarlo como imagen redonda, sin rediseñarlo: " +
  "no cambies sus dibujos, colores ni letras, y no agregues nada. " +
  "Entrégalo como imagen cuadrada de 1000 × 1000 píxeles en PNG, con el logo completo y centrado, " +
  "y un pequeño margen para que nada se corte al recortarlo en círculo. " +
  "Usa un fondo liso que combine con el logo. Si está borroso, mejora la nitidez sin cambiar su diseño.";
