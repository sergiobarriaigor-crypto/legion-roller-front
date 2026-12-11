// Reportes comunitarios de Modo Roller: categorías (iconos y colores de la
// maqueta aprobada), llamadas al servidor y borradores sin señal.
import { apiDelete, apiGet, apiPost, ApiError } from "@/lib/api";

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
    icono: '<ellipse cx="12" cy="12" rx="6" ry="4"/><path d="M6 12l-3-3M18 12l3 3M12 8l2-5M11 16l-2 5"/>',
  },
  mojado: {
    nombre: "Pavimento mojado",
    vigencia: "6 horas",
    icono: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  },
  piedras: {
    nombre: "Piedras sueltas",
    vigencia: "7 días",
    icono: '<path d="M3 19l3-5 4 1 1 4zM13 19l1-4 5-1 2 5zM8 12l2-5 4 1 1 5-4 1z"/>',
  },
  obstaculo: {
    nombre: "Obstáculo",
    vigencia: "48 horas",
    icono: '<path d="M5 18l2-7 6-3 5 4 1 6z"/><path d="M3 18h18"/>',
  },
  obra: {
    nombre: "Trabajos en la vía",
    vigencia: "30 días",
    icono: '<path d="M12 4l5 15H7zM9 14h6M4 19h16"/>',
  },
  rejilla: {
    nombre: "Rejilla",
    vigencia: "365 días",
    icono: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 4v16M15 4v16M4 12h16"/>',
  },
  desnivel: {
    nombre: "Desnivel peligroso",
    vigencia: "180 días",
    icono: '<path d="M3 9h9v8h9"/><path d="M17 4v7M14 8l3 3 3-3"/>',
  },
  excelente: {
    nombre: "Excelente pavimento",
    vigencia: "180 días",
    icono: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8z"/>',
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
