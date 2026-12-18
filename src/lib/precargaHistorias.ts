// Descarga por adelantado la foto o el video de una historia, para que al
// abrirla no haya que esperar la red. Se guarda la referencia al elemento para
// que el navegador conserve lo ya descargado.
const MAX_EN_ESPERA = 12;
const enEspera = new Map<string, HTMLImageElement | HTMLVideoElement>();

export function precargarHistoria(historia: { tipo: string; mediaUrl: string } | undefined) {
  if (!historia || typeof window === "undefined" || enEspera.has(historia.mediaUrl)) return;

  if (historia.tipo === "video") {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.src = historia.mediaUrl;
    enEspera.set(historia.mediaUrl, video);
  } else {
    const imagen = new Image();
    imagen.src = historia.mediaUrl;
    enEspera.set(historia.mediaUrl, imagen);
  }

  // Se sueltan las más antiguas para no acumular memoria.
  if (enEspera.size > MAX_EN_ESPERA) {
    const masAntigua = enEspera.keys().next().value;
    if (masAntigua !== undefined) enEspera.delete(masAntigua);
  }
}
