// A qué pantalla lleva un aviso del celular al tocarlo. El servidor manda la
// ruta en el dato "url"; solo se aceptan rutas propias de la app, para que un
// aviso nunca pueda sacar a la persona a otro sitio.
export function destinoDeAviso(datos: unknown): string | null {
  const url = (datos as { url?: unknown } | null | undefined)?.url;
  if (typeof url !== "string") return null;
  if (!url.startsWith("/") || url.startsWith("//") || url.includes("\\")) return null;
  return url;
}

// Si Android cerró la app y la persona vuelve a abrirla desde "recientes",
// entrega otra vez el último aviso tocado. Se recuerda cuál fue para no
// llevarla de nuevo a algo que ya vio.
const CLAVE_ULTIMO_AVISO = "legion-roller-ultimo-aviso-abierto";

export function esAvisoNuevo(id: string | undefined): boolean {
  if (!id) return true;
  try {
    if (localStorage.getItem(CLAVE_ULTIMO_AVISO) === id) return false;
    localStorage.setItem(CLAVE_ULTIMO_AVISO, id);
  } catch {
    // sin almacenamiento: se abre igual
  }
  return true;
}
