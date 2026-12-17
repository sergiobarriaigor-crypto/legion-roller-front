"use client";

// Botón "atrás" del celular. Android, por sí solo, cierra la app desde cualquier
// pantalla; el plugin @capacitor/app deja manejarlo desde acá:
//  - si hay una pantalla anterior en la app, se retrocede como en cualquier página;
//  - si es la última, el primer toque muestra "Presiona otra vez para salir" durante
//    2 segundos y un segundo toque dentro de ese plazo cierra la app.
// Solo actúa en la app instalada. En una APK vieja (sin el plugin nativo) la
// suscripción falla en silencio y el botón atrás queda como siempre.
import { useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

const MS_AVISO = 2000;

export function AvisoSalirApp() {
  const [visible, setVisible] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const esperandoSegundoToque = useRef(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelado = false;
    let escucha: { remove: () => Promise<void> } | null = null;

    App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
        return;
      }
      if (esperandoSegundoToque.current) {
        void App.exitApp();
        return;
      }
      esperandoSegundoToque.current = true;
      setVisible(true);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        esperandoSegundoToque.current = false;
        setVisible(false);
      }, MS_AVISO);
    })
      .then((handle) => {
        if (cancelado) void handle.remove();
        else escucha = handle;
      })
      .catch(() => {});

    return () => {
      cancelado = true;
      void escucha?.remove();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed bottom-[100px] left-1/2 z-[70] -translate-x-1/2 whitespace-nowrap rounded-full border border-border bg-[rgba(8,12,18,0.94)] px-4 py-2.5 text-[13px] text-text-primary shadow-[0_8px_22px_rgba(0,0,0,0.55)] transition-all duration-200 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {visible ? "Presiona otra vez para salir" : ""}
    </div>
  );
}
