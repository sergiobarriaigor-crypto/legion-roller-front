"use client";

// Botón «⋯» con un menú corto de acciones: reemplaza filas de textos subrayados sueltos.
import { useState } from "react";
import { IconDots } from "@tabler/icons-react";

export interface AccionMenu {
  texto: string;
  onClick: () => void;
  // Acción destructiva: se ve en rojo y va separada al final.
  peligro?: boolean;
}

export function MenuAcciones({ acciones, etiqueta }: { acciones: AccionMenu[]; etiqueta: string }) {
  const [abierto, setAbierto] = useState(false);
  if (acciones.length === 0) return null;
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-text-accent"
      >
        <IconDots size={18} />
      </button>
      {abierto && (
        <>
          <button
            type="button"
            aria-label="Cerrar menú"
            tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setAbierto(false)}
          />
          <div
            role="menu"
            className="absolute right-0 top-9 z-50 flex w-52 flex-col overflow-hidden rounded-app border border-border-accent bg-surface-2 shadow-lg"
          >
            {acciones.map((a) => (
              <button
                key={a.texto}
                type="button"
                role="menuitem"
                onClick={() => {
                  setAbierto(false);
                  a.onClick();
                }}
                className={`px-3 py-2.5 text-left text-sm ${
                  a.peligro ? "border-t border-border text-red-500" : "text-text-primary"
                }`}
              >
                {a.texto}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
