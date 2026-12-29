"use client";

// Aviso de ahorro de energía mientras se graba (ver lib/ahorroEnergia.ts). La
// app lo detecta sola: al apagarlo, la ventana y la cinta desaparecen.
import { IconAlertTriangle } from "@tabler/icons-react";
import { BotonRecorrido } from "@/components/Mapa/BotonRecorrido";
import {
  abrirAjustesAhorro,
  puedeAbrirAjustesAhorro,
  seguirConAhorro,
  useAhorroEnergia,
  verPasosAhorro,
} from "@/lib/ahorroEnergia";

function Paso({ numero, children }: { numero: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-sm text-text-secondary">
      <span
        aria-hidden="true"
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-border-accent text-xs text-text-accent"
      >
        {numero}
      </span>
      <span>{children}</span>
    </li>
  );
}

export function VentanaAhorroEnergia() {
  const { activo, aceptado, pasos } = useAhorroEnergia();
  if (!activo || (aceptado && !pasos)) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-ahorro-energia"
      data-no-swipe
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
    >
      <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
        <h2 id="titulo-ahorro-energia" className="text-base font-semibold text-text-accent">
          Tu ruta puede salir cortada
        </h2>
        <p className="text-sm text-text-secondary">
          Tienes activado el <strong className="text-text-primary">ahorro de energía</strong>. Con la
          pantalla apagada, el celular puede dejar de marcar tu recorrido.
        </p>
        <ol className="flex flex-col gap-2.5">
          <Paso numero={1}>Desliza desde arriba de la pantalla.</Paso>
          <Paso numero={2}>
            Toca <strong className="text-text-primary">Ahorro de energía</strong> o{" "}
            <strong className="text-text-primary">Ahorro de batería</strong> para apagarlo.
          </Paso>
        </ol>
        <p className="flex items-center gap-2.5 rounded-app bg-bg-accent px-3 py-2.5 text-sm text-text-accent">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-text-accent" />
          Este aviso se cierra solo cuando lo apagues.
        </p>
        {puedeAbrirAjustesAhorro() && (
          <BotonRecorrido variante="principal" onClick={() => void abrirAjustesAhorro()}>
            Ir a configuración
          </BotonRecorrido>
        )}
        <BotonRecorrido variante="secundario" onClick={seguirConAhorro}>
          Seguir así
        </BotonRecorrido>
        <p className="text-center text-xs text-text-secondary">Tu ruta ya se está grabando.</p>
      </div>
    </div>
  );
}

export function CintaAhorroEnergia({ className = "" }: { className?: string }) {
  const { activo, aceptado } = useAhorroEnergia();
  if (!activo || !aceptado) return null;

  return (
    <div
      role="status"
      className={`flex items-center gap-2.5 rounded-app border border-border-accent px-3 py-2 text-xs text-text-primary ${className}`}
    >
      <IconAlertTriangle size={20} aria-hidden="true" className="shrink-0 text-fill-warning" />
      <span className="flex-1">Ahorro de energía activado. Deja la pantalla encendida.</span>
      <button
        type="button"
        onClick={verPasosAhorro}
        className="shrink-0 py-1.5 font-semibold text-text-accent"
      >
        Cómo apagarlo
      </button>
    </div>
  );
}
