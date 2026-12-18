import { apiDelete, apiGet, apiPost } from "@/lib/api";

// Bloqueo entre integrantes: quien bloquea no ve a la otra persona ni puede
// escribirle por chat privado (y al revés). La persona bloqueada no se entera.
export interface PersonaBloqueada {
  id: number;
  nombre: string;
  fotoUrl: string | null;
  bloqueadoEn: string;
}

export const bloquearPersona = (id: number, token: string) => apiPost(`/bloqueos/${id}`, {}, token);
export const desbloquearPersona = (id: number, token: string) => apiDelete(`/bloqueos/${id}`, token);
export const personasBloqueadas = (token: string) => apiGet<PersonaBloqueada[]>("/bloqueos", token);

// Ids que no debo ver (los dos sentidos). Sirve para filtrar lo que llega en
// vivo por el chat, donde el servidor no puede filtrar por persona.
export const idsOcultos = (token: string) => apiGet<number[]>("/bloqueos/ocultos", token);
