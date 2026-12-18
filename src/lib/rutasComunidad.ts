// Rutas de la comunidad (solo Modo Roller): tipos, textos y llamadas al servidor.
// Es un módulo aparte: no toca la grabación GPS ni los recorridos guardados.
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";

export type Dificultad = "principiante" | "intermedio" | "avanzado";
export type Superficie = "asfalto" | "concreto" | "adoquin" | "mixto" | "otra";
export type EstadoRuta = "pendiente" | "aprobada" | "correccion" | "rechazada" | "retirada";
export type PuntoRuta = [number, number]; // [lat, lon]

export const DIFICULTADES: { valor: Dificultad; nombre: string; color: string }[] = [
  { valor: "principiante", nombre: "Principiante", color: "#5dcaa5" },
  { valor: "intermedio", nombre: "Intermedio", color: "#e6b85c" },
  { valor: "avanzado", nombre: "Avanzado", color: "#e24b4a" },
];
export const SUPERFICIES: { valor: Superficie; nombre: string }[] = [
  { valor: "asfalto", nombre: "Asfalto" },
  { valor: "concreto", nombre: "Concreto" },
  { valor: "adoquin", nombre: "Adoquín" },
  { valor: "mixto", nombre: "Mixto" },
  { valor: "otra", nombre: "Otra" },
];
export const ESTRELLAS = ["Muy mala", "Mala", "Regular", "Buena", "Excelente"];
export const SATISFACCION: { emoji: string; nombre: string }[] = [
  { emoji: "😡", nombre: "Muy insatisfecho" },
  { emoji: "😕", nombre: "Insatisfecho" },
  { emoji: "😐", nombre: "Neutral" },
  { emoji: "😊", nombre: "Satisfecho" },
  { emoji: "😍", nombre: "Muy satisfecho" },
];
export const ESTADOS: Record<EstadoRuta, { nombre: string; color: string }> = {
  pendiente: { nombre: "En revisión", color: "#e6b85c" },
  aprobada: { nombre: "Publicada", color: "#5dcaa5" },
  correccion: { nombre: "Necesita corrección", color: "#e6b85c" },
  rechazada: { nombre: "Rechazada", color: "#e24b4a" },
  retirada: { nombre: "Retirada", color: "#8a8a8a" },
};
export const MOTIVOS_DENUNCIA_RUTA = [
  "El trazado es incorrecto",
  "La ruta es peligrosa",
  "Muestra datos de otra persona",
  "Contenido ofensivo",
  "Foto inapropiada",
];
export const MOTIVOS_DENUNCIA_COMENTARIO = ["Contenido ofensivo", "Es falso o engañoso", "Es spam"];

// Debe coincidir con el servidor: el recorte mínimo es obligatorio.
export const OCULTO_MINIMO_M = 200;
export const OCULTO_MAXIMO_M = 1000;
export const MAXIMO_RUTAS = 3;

export const colorDificultad = (d: string) => DIFICULTADES.find((x) => x.valor === d)?.color ?? "#e6b85c";
export const nombreDificultad = (d: string) => DIFICULTADES.find((x) => x.valor === d)?.nombre ?? d;
export const nombreSuperficie = (s: string) => SUPERFICIES.find((x) => x.valor === s)?.nombre ?? s;

export interface RutaResumen {
  id: number;
  nombre: string;
  autor: string;
  propia: boolean;
  distanciaKm: number;
  dificultad: Dificultad;
  superficie: Superficie;
  centro: { lat: number; lon: number };
  promedio: number | null;
  satisfechos: number | null;
  cantidad: number;
  favorita: boolean;
  resumen: PuntoRuta[];
}

export interface ComentarioRuta {
  id: number;
  autor: string;
  propio: boolean;
  estrellas: number;
  satisfaccion: number;
  comentario: string;
  fecha: string;
}

// Evaluación ampliada (opcional). Cada aspecto va de 1 (peor) a 3 (mejor); `color`
// es el punto que se muestra junto a la respuesta. Debe coincidir con el servidor.
export type Aspecto = "pavimento" | "trafico" | "bajadas";
export const ASPECTOS: { clave: Aspecto; nombre: string; opciones: { valor: 1 | 2 | 3; nombre: string; color: string }[] }[] = [
  {
    clave: "pavimento",
    nombre: "Pavimento",
    opciones: [
      { valor: 1, nombre: "Malo", color: "#ff8a3d" },
      { valor: 2, nombre: "Regular", color: "#e6c777" },
      { valor: 3, nombre: "Bueno", color: "#6fd08c" },
    ],
  },
  {
    clave: "trafico",
    nombre: "Tráfico",
    opciones: [
      { valor: 1, nombre: "Mucho", color: "#ff8a3d" },
      { valor: 2, nombre: "Poco", color: "#e6c777" },
      { valor: 3, nombre: "Nada", color: "#6fd08c" },
    ],
  },
  {
    clave: "bajadas",
    nombre: "Bajadas",
    opciones: [
      { valor: 1, nombre: "Fuertes", color: "#ff8a3d" },
      { valor: 2, nombre: "Suaves", color: "#e6c777" },
      { valor: 3, nombre: "Sin", color: "#6fd08c" },
    ],
  },
];
export const ETIQUETAS_RUTA: { clave: string; nombre: string }[] = [
  { clave: "bajadas_largas", nombre: "Bajadas largas" },
  { clave: "poca_luz", nombre: "Poca luz" },
  { clave: "pavimento_roto", nombre: "Pavimento roto" },
  { clave: "mucha_gente", nombre: "Mucha gente" },
  { clave: "buena_para_empezar", nombre: "Buena para empezar" },
  { clave: "con_sombra", nombre: "Con sombra" },
];
export const nombreEtiqueta = (clave: string) => ETIQUETAS_RUTA.find((e) => e.clave === clave)?.nombre ?? clave;

export interface AspectosRuta {
  pavimento: { valor: number; cantidad: number } | null;
  trafico: { valor: number; cantidad: number } | null;
  bajadas: { valor: number; cantidad: number } | null;
}

export interface RutaDetalle extends Omit<RutaResumen, "resumen"> {
  descripcion: string;
  recomendaciones: string;
  puntos: PuntoRuta[];
  fotoMini: string | null;
  foto: string | null;
  miValoracion: {
    estrellas: number;
    satisfaccion: number;
    comentario: string | null;
    pavimento?: number | null;
    trafico?: number | null;
    bajadas?: number | null;
    etiquetas?: string[];
  } | null;
  comentarios: ComentarioRuta[];
  // Resumen de la comunidad. Pueden faltar si el servidor aún no los entrega.
  aspectos?: AspectosRuta;
  etiquetas?: { clave: string; cantidad: number }[];
}

export interface PublicacionMia {
  id: number;
  recorridoId: number;
  nombre: string;
  descripcion: string;
  dificultad: Dificultad;
  superficie: Superficie;
  recomendaciones: string;
  distanciaKm: number;
  fotoMini: string | null;
  estado: EstadoRuta;
  mensajeAdmin: string | null;
  promedio: number | null;
  satisfechos: number | null;
  cantidad: number;
  comentarios: { autor: string; estrellas: number; comentario: string }[];
}

export interface RutaNueva {
  recorridoId: number;
  nombre: string;
  descripcion: string;
  dificultad: Dificultad;
  superficie: Superficie;
  recomendaciones: string;
  ocultoInicioM: number;
  ocultoFinM: number;
  fotoUrl?: string;
  fotoMiniUrl?: string;
}

export type DatosEditables = Pick<
  RutaNueva,
  "nombre" | "descripcion" | "dificultad" | "superficie" | "recomendaciones" | "fotoUrl" | "fotoMiniUrl"
> & { quitarFoto?: boolean };

export interface FiltroRutas {
  distancia: "todas" | "corta" | "media" | "larga";
  dificultad: "todas" | Dificultad;
  valoracion: 0 | 3 | 4 | 4.5;
}
export const FILTRO_RUTAS_INICIAL: FiltroRutas = { distancia: "todas", dificultad: "todas", valoracion: 0 };

export const RANGOS_DISTANCIA: { valor: FiltroRutas["distancia"]; nombre: string }[] = [
  { valor: "todas", nombre: "Todas" },
  { valor: "corta", nombre: "Hasta 5 km" },
  { valor: "media", nombre: "5 a 15 km" },
  { valor: "larga", nombre: "Más de 15 km" },
];
export const MINIMOS_VALORACION: { valor: FiltroRutas["valoracion"]; nombre: string }[] = [
  { valor: 0, nombre: "Todas" },
  { valor: 3, nombre: "3★ o más" },
  { valor: 4, nombre: "4★ o más" },
  { valor: 4.5, nombre: "4,5★ o más" },
];

export const hayFiltro = (f: FiltroRutas) =>
  f.distancia !== "todas" || f.dificultad !== "todas" || f.valoracion !== 0;

export function cumpleFiltro(r: Pick<RutaResumen, "distanciaKm" | "dificultad" | "promedio">, f: FiltroRutas) {
  if (f.dificultad !== "todas" && r.dificultad !== f.dificultad) return false;
  if (f.distancia === "corta" && r.distanciaKm > 5) return false;
  if (f.distancia === "media" && (r.distanciaKm <= 5 || r.distanciaKm > 15)) return false;
  if (f.distancia === "larga" && r.distanciaKm <= 15) return false;
  if (f.valoracion > 0 && (r.promedio ?? 0) < f.valoracion) return false;
  return true;
}

// ---- Servidor ----

export const listarRutas = (token: string) => apiGet<{ rutas: RutaResumen[] }>("/rutas-comunidad", token);
export const obtenerRuta = (id: number, token: string) => apiGet<RutaDetalle>(`/rutas-comunidad/${id}`, token);
export const misPublicaciones = (token: string) =>
  apiGet<{ cupos: { usados: number; maximo: number }; rutas: PublicacionMia[] }>("/rutas-comunidad/mias", token);
export const publicarRuta = (datos: RutaNueva, token: string) =>
  apiPost<{ id: number; estado: EstadoRuta; cupos: number }>("/rutas-comunidad", datos, token);
export const corregirRuta = (id: number, datos: DatosEditables, token: string) =>
  apiPut(`/rutas-comunidad/${id}`, datos, token);
export const retirarRuta = (id: number, token: string) => apiPost(`/rutas-comunidad/${id}/retirar`, {}, token);
export const valorarRuta = (
  id: number,
  datos: {
    estrellas: number;
    satisfaccion: number;
    comentario?: string;
    pavimento?: number;
    trafico?: number;
    bajadas?: number;
    etiquetas?: string[];
  },
  token: string,
) => apiPut(`/rutas-comunidad/${id}/valoracion`, datos, token);
export const quitarValoracion = (id: number, token: string) => apiDelete(`/rutas-comunidad/${id}/valoracion`, token);
export const marcarFavorita = (id: number, activo: boolean, token: string) =>
  activo ? apiPost(`/rutas-comunidad/${id}/favorito`, {}, token) : apiDelete(`/rutas-comunidad/${id}/favorito`, token);
export const denunciarRuta = (id: number, motivo: string, token: string) =>
  apiPost(`/rutas-comunidad/${id}/denunciar`, { motivo }, token);
export const denunciarComentario = (id: number, motivo: string, token: string) =>
  apiPost(`/rutas-comunidad/valoraciones/${id}/denunciar`, { motivo }, token);

// ---- Admin ----

export interface RutaRevision {
  id: number;
  autor: string;
  nombre: string;
  descripcion: string;
  recomendaciones: string;
  dificultad: Dificultad;
  superficie: Superficie;
  distanciaKm: number;
  ocultoInicioM: number;
  ocultoFinM: number;
  puntos: PuntoRuta[];
  fotoMini: string | null;
  foto: string | null;
  estado: EstadoRuta;
  mensajeAdmin: string | null;
  promedio: number | null;
  cantidad: number;
  creadaEn: string;
}
export interface DenunciaRuta {
  id: number;
  tipo: "ruta" | "comentario";
  contenidoId: number;
  motivo: string;
  ruta?: string;
  // La ruta la retiró su autor: la denuncia se ve hasta `cierraEn` y luego se cierra sola.
  retiradaPorAutor?: boolean;
  retiradaEn?: string | null;
  cierraEn?: string | null;
  texto: string | null;
  oculto: boolean;
  autorDenunciado: string;
}
export interface ComentarioModeracion {
  id: number;
  ruta: string;
  autor: string;
  estrellas: number;
  comentario: string | null;
  oculto: boolean;
}
export interface ColaRutas {
  pendientes: RutaRevision[];
  correcciones: RutaRevision[];
  publicadas: RutaRevision[];
  denuncias: DenunciaRuta[];
  comentarios: ComentarioModeracion[];
}

export const colaRutas = (token: string) => apiGet<ColaRutas>("/rutas-comunidad/admin/cola", token);
export const revisarRuta = (
  id: number,
  accion: "aprobar" | "correccion" | "rechazar" | "retirar",
  token: string,
  motivo?: string,
) => apiPost(`/rutas-comunidad/admin/rutas/${id}/revisar`, { accion, motivo }, token);
export const moderarComentarioRuta = (id: number, accion: "ocultar" | "mostrar", token: string, motivo?: string) =>
  apiPost(`/rutas-comunidad/admin/valoraciones/${id}/moderar`, { accion, motivo }, token);
export const resolverDenunciaRuta = (id: number, token: string) =>
  apiPost(`/rutas-comunidad/admin/denuncias/${id}/resolver`, {}, token);

// ---- Trazado (solo para dibujar la vista previa; el servidor es quien decide) ----

const RAD = Math.PI / 180;
export function distanciaMetros(a: PuntoRuta, b: PuntoRuta) {
  const dLat = (b[0] - a[0]) * RAD;
  const dLon = (b[1] - a[1]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

// Separa el trazado en: lo que se oculta al inicio, lo que se publica y lo que se
// oculta al final. Medido sobre la ruta, igual que en el servidor.
export function partirTrazado(puntos: PuntoRuta[], inicioM: number, finM: number) {
  const acum: number[] = [0];
  for (let i = 1; i < puntos.length; i++) acum.push(acum[i - 1] + distanciaMetros(puntos[i - 1], puntos[i]));
  const total = acum[acum.length - 1] ?? 0;
  const inicio: PuntoRuta[] = [];
  const visible: PuntoRuta[] = [];
  const fin: PuntoRuta[] = [];
  puntos.forEach((p, i) => {
    if (acum[i] <= inicioM) inicio.push(p);
    else if (acum[i] >= total - finM) fin.push(p);
    else visible.push(p);
  });
  // Los tramos se tocan en un punto para que el dibujo no tenga huecos.
  if (inicio.length && visible.length) inicio.push(visible[0]);
  if (fin.length && visible.length) fin.unshift(visible[visible.length - 1]);
  return { inicio, visible, fin, totalM: total, visibleM: Math.max(0, total - inicioM - finM) };
}

export function leerPuntosRecorrido(puntos: { lat: number; lon: number }[]): PuntoRuta[] {
  return puntos.map((p) => [p.lat, p.lon]);
}

export const textoPromedio = (promedio: number | null, cantidad: number) =>
  promedio == null ? "Sin valoraciones" : `${promedio.toFixed(1).replace(".", ",")} ★ (${cantidad})`;
