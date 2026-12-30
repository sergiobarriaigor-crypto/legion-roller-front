// Modo claro / oscuro. La app es oscura por defecto; el claro se elige con el
// botón de arriba y queda guardado en este teléfono. Los colores viven en
// globals.css (html[data-tema="claro"]) y app/layout.tsx aplica la elección
// antes del primer dibujo, con la misma clave de abajo.
import { useSyncExternalStore } from "react";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

export type Tema = "oscuro" | "claro";

const CLAVE_TEMA = "legion-roller:tema";
const oyentes = new Set<() => void>();

function leerTema(): Tema {
  return document.documentElement.dataset.tema === "claro" ? "claro" : "oscuro";
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/** En la app, la hora y la batería deben contrastar con el fondo elegido. */
export function ajustarBarrasDelTelefono(tema: Tema) {
  if (!Capacitor.isNativePlatform()) return;
  SystemBars.setStyle({
    style: tema === "claro" ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
  }).catch(() => {});
}

export function cambiarTema() {
  const nuevo: Tema = leerTema() === "claro" ? "oscuro" : "claro";
  if (nuevo === "claro") document.documentElement.dataset.tema = "claro";
  else delete document.documentElement.dataset.tema;
  try {
    localStorage.setItem(CLAVE_TEMA, nuevo);
  } catch {
    // Sin almacenamiento el cambio vale hasta cerrar la app.
  }
  oyentes.forEach((oyente) => oyente());
}

export function useTema(): Tema {
  return useSyncExternalStore<Tema>(suscribir, leerTema, () => "oscuro");
}
