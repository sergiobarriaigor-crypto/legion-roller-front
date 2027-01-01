"use client";

import { IconMessage2, IconHeartHandshake, IconChevronRight } from "@tabler/icons-react";
import { tiempoTranscurrido } from "@/lib/tiempo";

// Tipo y tarjeta de "otro patinador" compartidos entre el mapa Leaflet
// (MapaView.tsx: Popup individual y lista de cluster) y el mapa 3D
// (Mapa3D.tsx: Popup de MapLibre) -- viven en su propio archivo para que
// ninguno de los dos componentes de mapa tenga que importar del otro.
export interface OtroMiembro {
  miembroId: number;
  nombre: string;
  fotoUrl: string | null;
  estado: string | null;
  lat: number;
  lon: number;
  modo: string;
  iniciadoEn: string;
  // Solo si puso insignia y dejó activado mostrarla en «Patinadores activos».
  grupo?: { nombre: string | null; insigniaUrl: string };
}

// Contenido de la tarjeta de otro patinador (mensaje directo / reconocimiento
// breve). El formulario de reconocimiento se abre en un modal aparte, no acá
// -- un Popup se puede cerrar solo por gestos del mapa (clic fuera,
// reposicionamiento al abrirse el teclado en el celular, etc.), lo que hacía
// que el formulario desapareciera a mitad de escribir/enviar.
export function ContenidoPopupMiembro({
  miembro,
  onAbrirChat,
  onAbrirReconocimiento,
  onAbrirPerfil,
  fondo = "bg-surface-1",
  cola = false,
}: {
  miembro: OtroMiembro;
  onAbrirChat: (miembro: OtroMiembro) => void;
  onAbrirReconocimiento: (miembro: OtroMiembro) => void;
  /** Si se pasa, el nombre se vuelve tocable y abre el perfil de esa persona. */
  onAbrirPerfil?: (miembro: OtroMiembro) => void;
  fondo?: string;
  /** Punta hacia abajo que apunta al avatar (solo cuando la tarjeta flota sobre él). */
  cola?: boolean;
}) {
  return (
    <div className={`relative flex items-center gap-2 rounded-full border border-border ${fondo} py-0.5 pr-1.5 pl-3.5`}>
      <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
        {onAbrirPerfil ? (
          <button
            type="button"
            aria-label={`Ver perfil de ${miembro.nombre}`}
            onClick={() => onAbrirPerfil(miembro)}
            className="flex min-w-0 items-center text-left"
          >
            <span className="truncate text-[13px] font-semibold text-text-primary underline decoration-text-accent/55 underline-offset-[3px]">
              {miembro.nombre}
            </span>
            <IconChevronRight size={14} aria-hidden="true" className="shrink-0 text-text-accent" />
          </button>
        ) : (
          <p className="truncate text-[13px] font-semibold text-text-primary">{miembro.nombre}</p>
        )}
        <span className="shrink-0 whitespace-nowrap text-[10px] text-text-secondary">
          · {tiempoTranscurrido(miembro.iniciadoEn)}
        </span>
      </div>
      <div className="h-5 w-px shrink-0 bg-border" />
      <div className="flex shrink-0">
        <button
          type="button"
          aria-label="Enviar mensaje"
          onClick={() => onAbrirChat(miembro)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-amber-text active:bg-amber-bg"
        >
          <IconMessage2 size={17} />
        </button>
        <button
          type="button"
          aria-label="Enviar reconocimiento"
          onClick={() => onAbrirReconocimiento(miembro)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-amber-text active:bg-amber-bg"
        >
          <IconHeartHandshake size={17} />
        </button>
      </div>
      {cola && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-border ${fondo}`}
        />
      )}
    </div>
  );
}