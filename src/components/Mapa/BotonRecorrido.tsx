"use client";

// Botones del recorrido (Finalizar / Descanso / Continuar). Al presionar se
// encienden en dorado; el efecto dura un instante aunque el toque sea muy corto.
import { useState, type ReactNode } from "react";

export function BotonRecorrido({
  variante,
  onClick,
  children,
}: {
  variante: "finalizar" | "descanso" | "continuar";
  onClick: () => void;
  children: ReactNode;
}) {
  const [pulsado, setPulsado] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={() => setPulsado(true)}
      onAnimationEnd={() => setPulsado(false)}
      className={`btn-recorrido btn-recorrido-${variante}${pulsado ? " btn-recorrido-pulsado" : ""}`}
    >
      {children}
    </button>
  );
}
