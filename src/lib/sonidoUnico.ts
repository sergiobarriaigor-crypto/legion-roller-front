// "Un solo sonido a la vez" para lo que suena en el Post y el chat: videos de las
// publicaciones, videos del carrusel con el sonido activado y la música del carrusel.
// Quien empieza a sonar llama a `reclamarSonido`; el que sonaba antes recibe su
// función `ceder` (pausarse o silenciarse). No toca Historias, el editor, el mapa ni
// las notas de voz: ahí varias cosas suenan juntas a propósito.

type Titular = { medio: HTMLMediaElement; ceder: () => void };

let titular: Titular | null = null;

export function reclamarSonido(medio: HTMLMediaElement, ceder: () => void) {
  if (titular && titular.medio !== medio) titular.ceder();
  titular = { medio, ceder };
}

export function soltarSonido(medio: HTMLMediaElement) {
  if (titular?.medio === medio) titular = null;
}
