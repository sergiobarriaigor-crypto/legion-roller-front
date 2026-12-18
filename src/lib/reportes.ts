// Reportes comunitarios de Modo Roller: categorías (iconos y colores de la
// maqueta aprobada), llamadas al servidor y borradores sin señal.
import { apiDelete, apiGet, apiPost, apiUpload, ApiError } from "@/lib/api";
import type { FotoReporte } from "@/lib/comprimirImagen";

export type TipoReporte =
  | "bache"
  | "mojado"
  | "piedras"
  | "obstaculo"
  | "obra"
  | "rejilla"
  | "desnivel"
  | "excelente";
export type Gravedad = "leve" | "cuidado" | "peligro";
export type FiltroReportes = "todo" | "cuidado" | "bueno";

export const CATEGORIAS: Record<TipoReporte, { nombre: string; vigencia: string; icono: string }> = {
  bache: {
    nombre: "Bache o grieta",
    vigencia: "90 días",
    icono: '<path class="g" d="M4 3h16l2.5 18h-21z"/><ellipse class="cu" cx="12" cy="16.5" rx="5.2" ry="2.6"/><path class="cus" d="M12 4.8l-1.6 3.6 3.2 2.4-1.8 3" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  mojado: {
    nombre: "Pavimento mojado",
    vigencia: "6 horas",
    icono: '<path class="g" d="M12 2s7 7.5 7 12.5a7 7 0 0 1-14 0C5 9.5 12 2 12 2z"/>',
  },
  piedras: {
    nombre: "Piedras sueltas",
    vigencia: "7 días",
    icono: '<circle class="g" cx="7.5" cy="16.5" r="4.5"/><circle class="g" cx="17" cy="17.5" r="3.8"/><circle class="g" cx="12" cy="8.5" r="4.5"/>',
  },
  obstaculo: {
    nombre: "Obstáculo",
    vigencia: "48 horas",
    icono: '<path class="g" d="M12 2.5L22.5 20.5H1.5z"/><rect class="cu" x="10.8" y="8.5" width="2.4" height="6.2" rx="1.1"/><circle class="cu" cx="12" cy="17.6" r="1.4"/>',
  },
  obra: {
    nombre: "Trabajos en la vía",
    vigencia: "30 días",
    icono: '<path class="g" d="M12 2.5l5 14.5H7z"/><rect class="g" x="3.5" y="17.5" width="17" height="3.5" rx="1.2"/><path class="cus" d="M8.8 9.5h6.4M7.7 13.2h8.6" stroke-width="2"/>',
  },
  rejilla: {
    nombre: "Rejilla",
    vigencia: "365 días",
    icono: '<rect class="g" x="3" y="3" width="18" height="18" rx="3.5"/><path class="cus" d="M9 3v18M15 3v18M3 12h18" stroke-width="2.2"/>',
  },
  desnivel: {
    nombre: "Desnivel peligroso",
    vigencia: "180 días",
    icono: '<path class="g" d="M2 5h9.5v7H22v7H2z"/><path class="gs" d="M16.5 3.5v5.5M14 6.8l2.5 2.6 2.5-2.6" stroke-width="2"/>',
  },
  excelente: {
    nombre: "Excelente pavimento",
    vigencia: "180 días",
    icono: '<path class="g" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.4 6.1 20.6l1.2-6.6L2.5 9.4l6.6-.9z"/>',
  },
};
export const TIPOS = Object.keys(CATEGORIAS) as TipoReporte[];

export const GRAVEDADES: Record<Gravedad, { nombre: string; color: string }> = {
  leve: { nombre: "Leve", color: "#8fa3c2" },
  cuidado: { nombre: "Con cuidado", color: "#ff8a3d" },
  peligro: { nombre: "Peligroso", color: "#ff3b5c" },
};
export const COLOR_BUENO = "#6ff0e0";

export const colorDe = (r: { tipo: TipoReporte; gravedad: Gravedad | null }) =>
  r.tipo === "excelente" ? COLOR_BUENO : GRAVEDADES[r.gravedad ?? "cuidado"].color;

export const svgDe = (tipo: TipoReporte) => `<svg viewBox="0 0 24 24" aria-hidden="true">${CATEGORIAS[tipo].icono}</svg>`;

export const DISTANCIA_MAXIMA_M = 500;
export const MOTIVOS_DENUNCIA = [
  "La información es falsa",
  "Contenido ofensivo",
  "Foto inapropiada",
  "Está duplicado",
  "Muestra datos de otra persona",
];

export interface Reporte {
  id: number;
  tipo: TipoReporte;
  gravedad: Gravedad | null;
  lat: number;
  lon: number;
  comentario: string | null;
  // Foto de respaldo opcional: miniatura (se ve al abrir) y ampliada (al tocarla).
  fotoMini: string | null;
  foto: string | null;
  confirmado: boolean;
  confirmaciones: number;
  hace: string;
  propio: boolean;
  confirmeYo: boolean;
  marqueYaNo: boolean;
}

export interface GrupoReportes {
  lat: number;
  lon: number;
  n: number;
}

export interface ReporteNuevo {
  tipo: TipoReporte;
  gravedad?: Gravedad;
  lat: number;
  lon: number;
  posLat: number;
  posLon: number;
  comentario?: string;
  fotoMiniUrl?: string;
  fotoUrl?: string;
}

export interface Area {
  s: number;
  o: number;
  n: number;
  e: number;
}

export function listarReportes(
  area: Area,
  nivel: "todos" | "importantes" | "conteos",
  filtro: FiltroReportes,
  token: string,
) {
  const q = new URLSearchParams({
    s: area.s.toFixed(5),
    o: area.o.toFixed(5),
    n: area.n.toFixed(5),
    e: area.e.toFixed(5),
    nivel,
    filtro,
  });
  return apiGet<{ reportes: Reporte[]; grupos: GrupoReportes[] }>(`/reportes?${q}`, token);
}

// Sube las dos versiones ya achicadas; el servidor las valida al crear el reporte.
export async function subirFotoReporte(foto: FotoReporte, token: string) {
  const mini = await apiUpload<{ url: string }>("/uploads", foto.miniatura, token, "mini.jpg");
  const grande = await apiUpload<{ url: string }>("/uploads", foto.ampliada, token, "foto.jpg");
  return { fotoMiniUrl: mini.url, fotoUrl: grande.url };
}

export const crearReporte = (datos: ReporteNuevo, token: string) =>
  apiPost<{ creado: boolean; reporte: Reporte }>("/reportes", datos, token);
export const normasAceptadas = (token: string) => apiGet<{ aceptadas: boolean }>("/reportes/normas", token);
export const aceptarNormas = (token: string) => apiPost("/reportes/normas", {}, token);
export const votarReporte = (id: number, voto: "confirmar" | "ya-no-esta", token: string) =>
  apiPost<{ archivado: boolean; reporte: Reporte }>(`/reportes/${id}/${voto}`, {}, token);
export const ocultarReporte = (id: number, token: string) => apiPost(`/reportes/${id}/ocultar`, {}, token);
export const denunciarReporte = (id: number, motivo: string, token: string) =>
  apiPost(`/reportes/${id}/denunciar`, { motivo }, token);
export const retirarReporte = (id: number, token: string) => apiDelete(`/reportes/${id}`, token);

export const mensajeDe = (error: unknown) =>
  error instanceof ApiError ? error.message : "No hay conexión. Inténtalo de nuevo.";

// ---- Borradores: lo que no se pudo enviar por falta de señal ----

const claveBorradores = (miembroId: number) => `legion-roller:reportes-pendientes:${miembroId}`;

export function leerBorradores(miembroId: number): ReporteNuevo[] {
  try {
    const datos = JSON.parse(localStorage.getItem(claveBorradores(miembroId)) ?? "[]");
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

export function guardarBorradores(miembroId: number, borradores: ReporteNuevo[]) {
  try {
    if (borradores.length) localStorage.setItem(claveBorradores(miembroId), JSON.stringify(borradores));
    else localStorage.removeItem(claveBorradores(miembroId));
  } catch {
    // sin almacenamiento disponible: el borrador se pierde, no hay más que hacer
  }
}

// ---- Moderación (Admin) ----

export interface ReporteModeracion {
  id: number;
  tipo: TipoReporte;
  gravedad: Gravedad | null;
  lat: number;
  lon: number;
  comentario: string | null;
  fotoMini: string | null;
  foto: string | null;
  estado: "sin_confirmar" | "confirmado" | "oculto" | "archivado";
  causaArchivo: "vencido" | "resuelto" | "autor" | "moderacion" | null;
  confirmaciones: number;
  hace: string;
  denuncias: string[];
}

export interface EventoReporte {
  accion: string;
  motivo: string | null;
  fecha: string;
  sistema: boolean;
}

export const colaModeracion = (token: string) =>
  apiGet<{ denunciados: ReporteModeracion[]; archivados: ReporteModeracion[] }>("/reportes/moderacion", token);
export const moderarReporte = (
  id: number,
  accion: "ocultar" | "restaurar" | "mantener",
  token: string,
  motivo?: string,
) => apiPost(`/reportes/moderacion/${id}`, { accion, motivo }, token);
export const autorReporte = (id: number, token: string) =>
  apiGet<{ nombre: string }>(`/reportes/moderacion/${id}/autor`, token);
export const historialReporte = (id: number, token: string) =>
  apiGet<EventoReporte[]>(`/reportes/moderacion/${id}/historial`, token);
