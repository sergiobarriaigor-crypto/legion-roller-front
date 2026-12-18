// Android WebView muestra un cuadro gris gigante con un ▶ cuando un <video>
// todavía no tiene ningún cuadro decodificado. Pidiendo explícitamente el
// instante 0,1 s (media fragment) el navegador carga y dibuja ese cuadro como
// portada, y de paso evita el primer cuadro negro que traen muchos videos.
export function urlConPrimerCuadro(url: string): string {
  if (!url || url.includes("#")) return url;
  return `${url}#t=0.1`;
}

// Imagen transparente de 1x1 para el atributo `poster`: evita el ícono de play
// gigante mientras llega el primer cuadro de un video que arranca solo.
export const POSTER_TRANSPARENTE =
  "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
