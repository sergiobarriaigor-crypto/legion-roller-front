import type { ReactNode } from "react";
import { TarjetaEnlace } from "@/components/TarjetaEnlace";

// Marcadores propios (no es Markdown completo): negrita **x**, subrayado
// __x__, cursiva *x* — sin anidamiento, pensado para lo que produce
// BarraFormatoTexto.tsx. El orden de la alternancia importa: ** y __ se
// intentan antes que * para no partir un tramo en negrita/subrayado a la mitad.
const PATRON_FORMATO = /\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*/g;

// Con enlaces: la dirección va primero en la alternancia, así los "_" o "*" que
// traiga por dentro no se confunden con marcadores de formato.
const PATRON_CON_ENLACES = /((?:https?:\/\/|www\.)[^\s<>"]+)|\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*/g;

// Puntuación que suele quedar pegada al final de una dirección escrita en una frase.
const PUNTUACION_FINAL = /[.,;:!?)\]*]+$/;

export function renderizarTextoFormateado(
  texto: string,
  { enlaces = false }: { enlaces?: boolean } = {},
): ReactNode[] {
  const nodos: ReactNode[] = [];
  const patron = new RegExp(enlaces ? PATRON_CON_ENLACES : PATRON_FORMATO);
  let ultimoIndice = 0;
  let contador = 0;
  // La tarjeta ya ocupa su propia línea: se descartan el salto que la sigue y la
  // puntuación que cerraba la frase, que si no quedaba sola en una línea.
  let trasTarjeta = false;
  let match: RegExpExecArray | null;

  function agregarTexto(tramo: string) {
    const limpio = trasTarjeta ? tramo.replace(/^[.,;:!?]*[ \t]*(\r?\n)?/, "") : tramo;
    trasTarjeta = false;
    if (limpio) nodos.push(limpio);
  }

  while ((match = patron.exec(texto)) !== null) {
    const grupos = enlaces ? match.slice(1) : [undefined, ...match.slice(1)];
    const [enlace, negrita, subrayado, cursiva] = grupos;
    const previo = texto.slice(ultimoIndice, match.index);

    if (enlace !== undefined) {
      const direccion = enlace.replace(PUNTUACION_FINAL, "");
      agregarTexto(previo.replace(/\r?\n$/, ""));
      nodos.push(<TarjetaEnlace key={contador++} direccion={direccion} />);
      trasTarjeta = true;
      ultimoIndice = match.index + direccion.length;
      patron.lastIndex = ultimoIndice;
      continue;
    }

    agregarTexto(previo);
    const dentro = (negrita ?? subrayado ?? cursiva) as string;
    const contenido = enlaces ? renderizarTextoFormateado(dentro, { enlaces }) : dentro;
    if (negrita !== undefined) {
      nodos.push(<strong key={contador++}>{contenido}</strong>);
    } else if (subrayado !== undefined) {
      nodos.push(<u key={contador++}>{contenido}</u>);
    } else if (cursiva !== undefined) {
      nodos.push(<em key={contador++}>{contenido}</em>);
    }
    ultimoIndice = match.index + match[0].length;
  }
  if (ultimoIndice < texto.length) {
    agregarTexto(texto.slice(ultimoIndice));
  }
  return nodos;
}
