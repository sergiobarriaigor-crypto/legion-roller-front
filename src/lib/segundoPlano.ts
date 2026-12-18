"use client";

// Avisa cuándo la app pasa a segundo plano (el usuario sale al inicio del celular,
// cambia de app o apaga la pantalla) y cuándo vuelve. Usa dos señales porque en el
// celular no siempre llegan las dos: la página oculta del navegador y el estado de la
// app que informa Capacitor. Solo avisa cuando el estado cambia de verdad.
import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

type Oyente = (enSegundoPlano: boolean) => void;

const oyentes = new Set<Oyente>();
let enSegundoPlano = false;
let escuchandoSistema = false;
let quitarSistema: (() => void) | null = null;

function cambiar(nuevo: boolean) {
  if (nuevo === enSegundoPlano) return;
  enSegundoPlano = nuevo;
  oyentes.forEach((o) => o(nuevo));
}

function empezarAEscuchar() {
  if (escuchandoSistema) return;
  escuchandoSistema = true;

  const alCambiarVisibilidad = () => cambiar(document.visibilityState === "hidden");
  document.addEventListener("visibilitychange", alCambiarVisibilidad);

  let escucha: { remove: () => Promise<void> } | null = null;
  let cancelado = false;
  if (Capacitor.isNativePlatform()) {
    App.addListener("appStateChange", ({ isActive }) => cambiar(!isActive))
      .then((handle) => {
        if (cancelado) void handle.remove();
        else escucha = handle;
      })
      .catch(() => {
        // APK vieja sin el plugin: queda solo la señal de la página oculta.
      });
  }

  quitarSistema = () => {
    cancelado = true;
    document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    void escucha?.remove();
    escuchandoSistema = false;
    quitarSistema = null;
  };
}

export function suscribirseASegundoPlano(oyente: Oyente): () => void {
  oyentes.add(oyente);
  empezarAEscuchar();
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size === 0) quitarSistema?.();
  };
}

// Para componentes que deben reaccionar mientras la app está en segundo plano.
export function useEnSegundoPlano(): boolean {
  const [fondo, setFondo] = useState(false);
  useEffect(() => suscribirseASegundoPlano(setFondo), []);
  return fondo;
}
