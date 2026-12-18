import { apiPost } from "@/lib/api";

// Eliminar mi propia cuenta (pide la contraseña aunque la sesión esté abierta).
// borrarContenido = también se borran mis publicaciones, comentarios, historias
// y mensajes; sin eso quedan como «Usuario eliminado».
export const eliminarMiCuenta = (clave: string, borrarContenido: boolean, token: string) =>
  apiPost<{ mensaje: string }>("/cuenta/eliminar", { clave, borrarContenido }, token);
