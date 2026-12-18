"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

interface Props {
  titulo: string;
  onCerrar: () => void;
  children: React.ReactNode;
}

// Ventana de lectura a pantalla completa para los textos legales. Se usa en el registro para
// poder leerlos sin salir del formulario (y sin perder lo escrito).
export function HojaLegal({ titulo, onCerrar, children }: Props) {
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  // Va fuera del formulario (en el body) para que ninguna tarjeta con efectos lo recorte.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex flex-col bg-page-bg"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="text-base font-bold text-text-primary">{titulo}</h2>
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-app border border-border bg-surface-2 px-3 py-1.5 text-sm text-text-primary"
        >
          Cerrar
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">{children}</div>
    </div>,
    document.body,
  );
}