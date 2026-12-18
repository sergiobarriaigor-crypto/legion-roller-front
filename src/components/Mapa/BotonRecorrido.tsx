"use client";

// Botones del recorrido (Patinar / Finalizar / Descanso / Continuar). Al presionar
// se encienden en dorado; el efecto dura un instante aunque el toque sea muy corto.
import { useState, type ReactNode } from "react";

export function BotonRecorrido({
  variante,
  onClick,
  disabled,
  className,
  children,
}: {
  variante: "patinar" | "finalizar" | "descanso" | "continuar" | "principal" | "secundario";
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [pulsado, setPulsado] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      onPointerDown={() => setPulsado(true)}
      onAnimationEnd={() => setPulsado(false)}
      className={`btn-recorrido btn-recorrido-${variante}${pulsado ? " btn-recorrido-pulsado" : ""}${className ? ` ${className}` : ""}`}
    >
      {children}
    </button>
  );
}
