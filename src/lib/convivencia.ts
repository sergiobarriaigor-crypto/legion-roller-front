import { apiGet, apiPost, ApiError } from "@/lib/api";

// Normas de convivencia del chat grupal. Los mismos motivos que valida el
// servidor (backend/src/convivencia/reglas.ts).
export const MOTIVOS = [
  { id: "insultos", nombre: "Insultos o acoso" },
  { id: "spam", nombre: "Spam o publicidad" },
  { id: "venta", nombre: "Venta de artículos" },
  { id: "inapropiado", nombre: "Contenido inapropiado" },
  { id: "datos", nombre: "Datos personales de alguien" },
  { id: "otro", nombre: "Otro motivo" },
] as const;
export type MotivoId = (typeof MOTIVOS)[number]["id"];

export const DIAS_SUSPENSION = [1, 3, 7, 30] as const;
export const ADVERTENCIAS_ANTES_DE_SUSPENDER = 2;

export const NORMAS_CHAT_GRUPAL = [
  "Trata a todos con respeto. Sin insultos, burlas ni acoso.",
  "Nada de discriminación ni de contenido sexual o violento.",
  "Sin spam ni publicidad.",
  "No vendas artículos en el chat. Para vender o promocionar tu negocio existe Impulsa.",
  "No publiques datos personales ni la ubicación de otras personas.",
  "No te hagas pasar por otra persona.",
  "No incites a conductas riesgosas al patinar.",
];

export interface AdvertenciaPendiente {
  id: number;
  numero: number;
  limite: number;
  motivo: string;
  detalle: string | null;
  creadaEn: string;
}

export interface EstadoConvivencia {
  normasAceptadas: boolean;
  advertenciaPendiente: AdvertenciaPendiente | null;
}

export interface DenunciaChat {
  id: number;
  motivo: string;
  etiqueta: string;
  detalle: string | null;
  denunciante: string;
  descartadasAntes: number;
  creadaEn: string;
}

export interface MensajeDenunciado {
  mensajeId: number;
  autorId: number;
  autorNombre: string;
  autorEliminado: boolean;
  autorSuspendido: boolean;
  texto: string;
  adjuntoTipo: string | null;
  adjuntoUrl: string | null;
  mensajeExiste: boolean;
  creadoEn: string;
  historial: { advertencias: number; suspensiones: number };
  denuncias: DenunciaChat[];
}

export type AccionModeracion = "descartar" | "solo_borrar" | "advertir" | "suspender" | "eliminar";

export interface DatosModeracion {
  accion: AccionModeracion;
  motivo?: MotivoId;
  detalle?: string;
  dias?: number;
  borrarMensaje?: boolean;
}

export interface HistorialConvivencia {
  advertencias: number;
  suspensiones: number;
  sanciones: { id: number; tipo: string; numero: number | null; motivo: string; dias: number | null; creadaEn: string }[];
}

export const estadoConvivencia = (token: string) => apiGet<EstadoConvivencia>("/convivencia/estado", token);
export const aceptarNormasChat = (token: string) => apiPost("/convivencia/normas", {}, token);
export const advertenciaVista = (id: number, token: string) =>
  apiPost(`/convivencia/advertencias/${id}/vista`, {}, token);
export const denunciarMensaje = (mensajeId: number, motivo: MotivoId, detalle: string | undefined, token: string) =>
  apiPost("/convivencia/denuncias", { mensajeId, motivo, ...(detalle ? { detalle } : {}) }, token);

// Publicaciones, comentarios, historias y perfiles de otras personas.
export type TipoContenido = "post" | "comentario_post" | "historia" | "comentario_historia" | "perfil";

export const denunciarContenido = (
  tipo: TipoContenido,
  contenidoId: number,
  motivo: MotivoId,
  detalle: string | undefined,
  token: string,
) =>
  apiPost("/convivencia/denuncias/contenido", { tipo, contenidoId, motivo, ...(detalle ? { detalle } : {}) }, token);

export interface ContenidoDenunciado {
  tipo: TipoContenido;
  etiquetaTipo: string;
  contenidoId: number;
  autorId: number;
  autorNombre: string;
  autorEliminado: boolean;
  autorSuspendido: boolean;
  texto: string;
  adjuntoTipo: string | null;
  adjuntoUrl: string | null;
  contenidoExiste: boolean;
  puedeOcultar: boolean;
  // Denuncia de un perfil con insignia de grupo.
  insigniaUrl?: string | null;
  creadoEn: string;
  historial: { advertencias: number; suspensiones: number };
  denuncias: Omit<DenunciaChat, "descartadasAntes">[];
}

// Solo Admin.
export const colaContenido = (token: string) =>
  apiGet<{ pendientes: ContenidoDenunciado[] }>("/convivencia/moderacion-contenido", token);
export const moderarContenido = (tipo: TipoContenido, contenidoId: number, datos: DatosModeracion, token: string) =>
  apiPost(`/convivencia/moderacion-contenido/${tipo}/${contenidoId}`, datos, token);
export const colaConvivencia = (token: string) =>
  apiGet<{ pendientes: MensajeDenunciado[] }>("/convivencia/moderacion", token);
export const moderarMensaje = (mensajeId: number, datos: DatosModeracion, token: string) =>
  apiPost(`/convivencia/moderacion/${mensajeId}`, datos, token);
export const historialConvivencia = (miembroId: number, token: string) =>
  apiGet<HistorialConvivencia>(`/convivencia/historial/${miembroId}`, token);

export const mensajeDeError = (error: unknown) =>
  error instanceof ApiError ? error.message : "No hay conexión. Inténtalo de nuevo.";
