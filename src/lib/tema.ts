// Modo claro / oscuro. La app es oscura por defecto; el claro se elige con el
// botón de arriba y queda guardado en este teléfono. Los colores viven en
// globals.css (html[data-tema="claro"]) y app/layout.tsx aplica la elección
// antes del primer dibujo, con la misma clave de abajo.
import { useSyncExternalStore } from "react";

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


export function cambiarTema() {
  const nuevo: Tema = leerTema() === "claro" ? "oscuro" : "claro";
  if (nuevo === "claro") document.documentElement.dataset.tema = "claro";
  else delete document.documentElement.dataset.tema;
  try {
    localStorage.setItem(CLAVE_TEMA, nuevo);
  } catch {
    // Sin almacenamiento el cambio vale hasta cerrar la app.
  }
  // Las franjas de la hora y de los botones de Android las pinta la app
  // instalada y siguen azules: sus iconos se dejan claros (capacitor.config).
  oyentes.forEach((oyente) => oyente());
}

export function useTema(): Tema {
  return useSyncExternalStore<Tema>(suscribir, leerTema, () => "oscuro");
}
