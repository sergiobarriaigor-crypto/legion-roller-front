"use client";

import { useEffect, useRef, useState } from "react";
import { IconX } from "@tabler/icons-react";

const ZOOM_MAX = 5;
const ZOOM_DOBLE_TOQUE = 2.5;
const UMBRAL_MOVIMIENTO_PX = 6;
const VENTANA_DOBLE_TOQUE_MS = 300;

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
// arrastre cuando está ampliada; doble toque alterna entre ajustada y
// ampliada. Se cierra con la X, tocando el fondo negro (solo sin zoom) o con
// Escape. Es solo visual: quien lo usa conserva todo su estado, así al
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
  // Si el toque empezó sobre el fondo negro y no sobre la imagen. Se guarda
  // en pointerdown porque con setPointerCapture el target de pointerup ya es
  // siempre el contenedor.
  const tocoFondo = useRef(false);
  const ultimoToqueMs = useRef(0);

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
    if (punteros.current.size === 0) tocoFondo.current = e.target === e.currentTarget;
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
    if (punteros.current.size > 0 || seMovio.current) return;

    // Toque simple sin movimiento. Sobre la imagen, dos toques seguidos
    // alternan el zoom; sobre el fondo negro (y sin zoom) cierra el visor.
    const ahora = Date.now();
    if (tocoFondo.current) {
      if (transformacion.escala === 1) onCerrar();
      return;
    }
    if (ahora - ultimoToqueMs.current < VENTANA_DOBLE_TOQUE_MS) {
      setTransformacion((t) => (t.escala > 1 ? { escala: 1, x: 0, y: 0 } : acotar({ escala: ZOOM_DOBLE_TOQUE, x: 0, y: 0 })));
      ultimoToqueMs.current = 0;
    } else {
      ultimoToqueMs.current = ahora;
    }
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
      // El padding de arriba reserva una franja negra para el botón de cerrar:
      // sin ella la X cae sobre la esquina de la imagen (donde va el logo).
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-black pb-2 pt-12"
      style={{ touchAction: "none" }}
      // Sin esto el clic sube hasta el fondo del modal de compartir y lo cierra.
      onClick={(e) => e.stopPropagation()}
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
      <button
        type="button"
        onClick={onCerrar}
        // El botón no debe iniciar el arrastre/toque del visor de atrás.
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        aria-label="Cerrar imagen a pantalla completa"
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border-accent bg-surface-1/70 text-text-accent">
          <IconX size={15} />
        </span>
      </button>
      {actualizando && (
        <span className="absolute bottom-6 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white">
          Actualizando...
        </span>
      )}
    </div>
  );
}
