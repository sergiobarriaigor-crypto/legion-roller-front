"use client";

import { useEffect, useRef } from "react";
import { IconMicrophone, IconPlayerPauseFilled, IconSend, IconTrash } from "@tabler/icons-react";

const MS_ENTRE_BARRAS = 100;
const ANCHO_BARRA = 3;
const PASO_BARRA = 5;

// Onda que avanza hacia la izquierda según el volumen real del micrófono:
// barras altas al hablar, puntos en silencio. En pausa queda quieta. Se dibuja
// en un canvas para no volver a renderizar el chat diez veces por segundo.
function OndaGrabacion({ leerNivel, pausado }: { leerNivel: () => number; pausado: boolean }) {
  const lienzoRef = useRef<HTMLCanvasElement | null>(null);
  const nivelesRef = useRef<number[]>([]);
  const leerNivelRef = useRef(leerNivel);

  useEffect(() => {
    leerNivelRef.current = leerNivel;
  });

  useEffect(() => {
    if (pausado) return;
    const dibujar = () => {
      const lienzo = lienzoRef.current;
      const ctx = lienzo?.getContext("2d");
      if (!lienzo || !ctx) return;
      const ancho = lienzo.clientWidth;
      const alto = lienzo.clientHeight;
      const escala = window.devicePixelRatio || 1;
      if (lienzo.width !== Math.round(ancho * escala) || lienzo.height !== Math.round(alto * escala)) {
        lienzo.width = Math.round(ancho * escala);
        lienzo.height = Math.round(alto * escala);
      }
      const niveles = nivelesRef.current;
      niveles.push(leerNivelRef.current());
      while (niveles.length > Math.ceil(ancho / PASO_BARRA)) niveles.shift();
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      ctx.clearRect(0, 0, ancho, alto);
      ctx.fillStyle = getComputedStyle(lienzo).color;
      niveles.forEach((nivel, i) => {
        const x = ancho - (niveles.length - i) * PASO_BARRA;
        const altoBarra = Math.max(ANCHO_BARRA, nivel * alto);
        ctx.fillRect(x, (alto - altoBarra) / 2, ANCHO_BARRA, altoBarra);
      });
    };
    const id = setInterval(dibujar, MS_ENTRE_BARRAS);
    return () => clearInterval(id);
  }, [pausado]);

  return <canvas ref={lienzoRef} aria-hidden="true" className="h-8 w-full min-w-0 flex-1 text-text-secondary" />;
}

// Panel de grabación de nota de voz, al estilo de WhatsApp: tiempo y onda
// arriba; descartar, pausar/continuar y enviar abajo.
export function PanelGrabacion({
  tiempo,
  pausado,
  puedePausar,
  leerNivel,
  onCancelar,
  onPausar,
  onContinuar,
  onEnviar,
}: {
  tiempo: string;
  pausado: boolean;
  puedePausar: boolean;
  leerNivel: () => number;
  onCancelar: () => void;
  onPausar: () => void;
  onContinuar: () => void;
  onEnviar: () => void;
}) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-card border border-border bg-surface-1 px-3 py-3">
      <div className="flex items-center gap-3">
        <span className="min-w-10 text-base tabular-nums text-text-primary">{tiempo}</span>
        <OndaGrabacion leerNivel={leerNivel} pausado={pausado} />
      </div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancelar}
          aria-label="Cancelar grabación"
          className="flex h-11 w-11 items-center justify-center text-text-secondary"
        >
          <IconTrash size={22} />
        </button>
        {puedePausar && (
          <button
            type="button"
            onClick={pausado ? onContinuar : onPausar}
            aria-label={pausado ? "Continuar grabación" : "Pausar grabación"}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#e5675b] text-[#e5675b]"
          >
            {pausado ? <IconMicrophone size={20} /> : <IconPlayerPauseFilled size={20} />}
          </button>
        )}
        <button
          type="button"
          onClick={onEnviar}
          aria-label="Enviar nota de voz"
          className="btn-hero flex h-12 w-12 items-center justify-center"
          style={{ borderRadius: "9999px" }}
        >
          <IconSend size={20} />
        </button>
      </div>
    </div>
  );
}
