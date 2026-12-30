"use client";

import { useEffect, useRef, useState } from "react";

const ZOOM_MAX = 5;
const UMBRAL_MOVIMIENTO_PX = 6;

function limitar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

interface Transformacion {
  escala: number;
  x: number;
  y: number;
}

// Visor a pantalla completa de la vista previa de la tarjeta: fondo negro, la
// imagen ajustada a la pantalla y zoom por pellizco (o rueda del mouse) con
// arrastre cuando está ampliada. Un toque la cierra (si está ampliada, primero
// vuelve a su tamaño) y también Escape. Es solo visual: quien lo usa conserva todo su estado, así al
// cerrarlo el panel de opciones queda exactamente como estaba.
export function VisorImagenCompleta({
  src,
  alt,
  actualizando,
  onCerrar,
}: {
  src: string;
  alt: string;
  actualizando?: boolean;
  onCerrar: () => void;
}) {
  const [transformacion, setTransformacion] = useState<Transformacion>({ escala: 1, x: 0, y: 0 });
  const contenedorRef = useRef<HTMLDivElement>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ distancia: number; escala: number } | null>(null);
  const seMovio = useRef(false);
  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  // Con zoom la imagen se puede arrastrar, pero no más allá de sus bordes:
  // el desplazamiento máximo es lo que "sobra" de la imagen ampliada.
  function acotar(t: Transformacion): Transformacion {
    const rect = contenedorRef.current?.getBoundingClientRect();
    if (!rect || t.escala <= 1) return { escala: 1, x: 0, y: 0 };
    const maxX = ((t.escala - 1) * rect.width) / 2;
    const maxY = ((t.escala - 1) * rect.height) / 2;
    return { escala: t.escala, x: limitar(t.x, -maxX, maxX), y: limitar(t.y, -maxY, maxY) };
  }

  function distanciaEntreDedos(): number {
    const [a, b] = Array.from(punteros.current.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function alPresionar(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 1) seMovio.current = false;
    if (punteros.current.size === 2) {
      seMovio.current = true;
      pellizco.current = { distancia: Math.max(1, distanciaEntreDedos()), escala: transformacion.escala };
    }
  }

  function alMover(e: React.PointerEvent<HTMLDivElement>) {
    const anterior = punteros.current.get(e.pointerId);
    if (!anterior) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (punteros.current.size === 2 && pellizco.current) {
      const escala = limitar(
        pellizco.current.escala * (distanciaEntreDedos() / pellizco.current.distancia),
        1,
        ZOOM_MAX,
      );
      setTransformacion((t) => acotar({ ...t, escala }));
      return;
    }

    const dx = e.clientX - anterior.x;
    const dy = e.clientY - anterior.y;
    if (Math.abs(dx) + Math.abs(dy) > UMBRAL_MOVIMIENTO_PX) seMovio.current = true;
    if (transformacion.escala > 1) {
      setTransformacion((t) => acotar({ ...t, x: t.x + dx, y: t.y + dy }));
    }
  }

  function alSoltar(e: React.PointerEvent<HTMLDivElement>) {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pellizco.current = null;
  }

  // Se cierra con el clic y no al levantar el dedo: si el visor desaparece
  // antes, el clic cae en la vista previa de abajo y lo vuelve a abrir.
  function alTocar(e: React.MouseEvent<HTMLDivElement>) {
    // Sin esto el clic sube hasta el fondo del modal de compartir y lo cierra.
    e.stopPropagation();
    if (seMovio.current) return;
    if (transformacion.escala > 1) setTransformacion({ escala: 1, x: 0, y: 0 });
    else onCerrar();
  }

  function alRodar(e: React.WheelEvent<HTMLDivElement>) {
    const escala = limitar(transformacion.escala * Math.exp(-e.deltaY * 0.002), 1, ZOOM_MAX);
    setTransformacion((t) => acotar({ ...t, escala }));
  }

  return (
    <div
      ref={contenedorRef}
      role="dialog"
      aria-label="Imagen a pantalla completa"
      className="siempre-oscuro fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-black py-2"
      style={{ touchAction: "none" }}
      onClick={alTocar}
      onPointerDown={alPresionar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      onWheel={alRodar}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="max-h-full max-w-full select-none object-contain"
        style={{
          transform: `translate(${transformacion.x}px, ${transformacion.y}px) scale(${transformacion.escala})`,
        }}
      />
      {actualizando && (
        <span className="absolute bottom-6 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white">
          Actualizando...
        </span>
      )}
    </div>
  );
}
