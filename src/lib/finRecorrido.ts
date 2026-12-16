// Lo que queda por mostrar al terminar un recorrido. Vive fuera de la pantalla
// del mapa para que aparezca en cualquier pestaña. El resumen y el error además
// se guardan en el teléfono hasta que la persona los cierra.
import { useSyncExternalStore } from "react";
import type { ResumenFinPatinada } from "@/components/Mapa/VentanaFinPatinada";

const CLAVE = "legion-roller:fin-recorrido";
// Si el envío se queda colgado, el botón se libera igual.
const ESPERA_MAXIMA_MS = 30_000;

export interface FinRecorrido {
  guardando: boolean;
  miembroId: number | null;
  resumen: ResumenFinPatinada | null;
  error: string | null;
  meta: number | null;
}

const VACIO: FinRecorrido = { guardando: false, miembroId: null, resumen: null, error: null, meta: null };

let estado = VACIO;
let cargado = false;
let liberar: ReturnType<typeof setTimeout> | null = null;
const oyentes = new Set<() => void>();

function leer(): FinRecorrido {
  if (!cargado && typeof window !== "undefined") {
    cargado = true;
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? "null");
      if (guardado) {
        estado = { ...VACIO, miembroId: guardado.miembroId, resumen: guardado.resumen, error: guardado.error };
      }
    } catch {
      // sin almacenamiento: los avisos quedan solo en memoria
    }
  }
  return estado;
}

function cambiar(cambio: Partial<FinRecorrido>) {
  estado = { ...leer(), ...cambio };
  try {
    const { miembroId, resumen, error } = estado;
    if (resumen || error) localStorage.setItem(CLAVE, JSON.stringify({ miembroId, resumen, error }));
    else localStorage.removeItem(CLAVE);
  } catch {
    // ídem
  }
  oyentes.forEach((avisar) => avisar());
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}

export function useFinRecorrido(): FinRecorrido {
  return useSyncExternalStore(suscribir, leer, () => VACIO);
}

export function guardandoRecorrido(): boolean {
  return leer().guardando;
}

// false si ya se está guardando uno.
export function empezarGuardado(): boolean {
  if (leer().guardando) return false;
  cambiar({ guardando: true, resumen: null, error: null, meta: null });
  liberar = setTimeout(terminarGuardado, ESPERA_MAXIMA_MS);
  return true;
}

export function terminarGuardado() {
  if (liberar) clearTimeout(liberar);
  liberar = null;
  if (leer().guardando) cambiar({ guardando: false });
}

export const mostrarResumen = (miembroId: number, resumen: ResumenFinPatinada) => cambiar({ miembroId, resumen });
export const mostrarError = (miembroId: number, error: string) => cambiar({ miembroId, error });
export const mostrarMeta = (miembroId: number, meta: number) => cambiar({ miembroId, meta });
export const cerrarResumen = () => cambiar({ resumen: null });
export const cerrarError = () => cambiar({ error: null });
export const cerrarMeta = () => cambiar({ meta: null });
