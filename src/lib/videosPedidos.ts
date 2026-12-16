// Videos 3D que se pidieron desde este teléfono y todavía no se han visto: la
// campana los consulta para avisar cuando quedan listos. Vive solo en el
// dispositivo (el servidor no guarda qué videos se vieron).
const CLAVE = "legion-roller:videos-pedidos";
export const EVENTO_VIDEOS_PEDIDOS = "legion-roller:videos-pedidos";

export function videosPedidos(): number[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(lista) ? lista.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

function guardar(ids: number[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ids.slice(-20)));
    window.dispatchEvent(new Event(EVENTO_VIDEOS_PEDIDOS));
  } catch {
    // Sin almacenamiento no hay aviso en la campana; el resto sigue igual.
  }
}

export function recordarVideoPedido(id: number) {
  guardar([...videosPedidos().filter((n) => n !== id), id]);
}

export function olvidarVideoPedido(id: number) {
  if (videosPedidos().includes(id)) guardar(videosPedidos().filter((n) => n !== id));
}
