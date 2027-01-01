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

export function textoParaIA(nombre: string | null, ciudad: string | null) {
  return (
    `Crea una insignia circular para mi grupo de patines llamado «${nombre?.trim() || "[NOMBRE DE TU GRUPO]"}», ` +
    `de ${ciudad?.trim() || "[TU CIUDAD]"}. Estilo escudo deportivo, simple y moderno, con un patín en línea. ` +
    "Colores: [TUS COLORES]. Escribe solo el nombre del grupo, con letras grandes y gruesas. " +
    "Todo el dibujo al centro, con un pequeño margen, sin texto pequeño. " +
    "Imagen cuadrada de 1000 × 1000 píxeles, con fondo liso. " +
    "Diseño original, sin copiar marcas ni escudos existentes."
  );
}
