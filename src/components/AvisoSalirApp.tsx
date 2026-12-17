"use client";

// Botón "atrás" del celular en la última pantalla: en vez de sacar de la app de
// golpe, el primer toque muestra un aviso ("Presiona otra vez para salir") durante
// 2 segundos; si se vuelve a apretar en ese plazo, el celular cierra la app.
//
// Cómo funciona (solo en la app instalada, sin plugins nativos): al iniciar se deja
// una entrada de historial "de reserva" debajo de la pantalla. Si al retroceder se
// llega a ella, se muestra el aviso; ahí el historial ya no tiene más atrás, así que
// un segundo toque cierra la app. Pasados los 2 segundos se vuelve a poner la entrada
// de arriba para que el aviso vuelva a aparecer. Retroceder dentro de la app (cerrar
// una ficha, volver de un chat, etc.) funciona igual que siempre.
import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";

const MS_AVISO = 2000;

// Posición de la pantalla actual en el historial (0 = la primera). Es null si el
// teléfono no ofrece la API: en ese caso no se hace nada y el botón atrás queda como antes.
function posicionEnHistorial(): number | null {
  const nav = (window as unknown as { navigation?: { currentEntry?: { index: number } | null } }).navigation;
  return nav?.currentEntry ? nav.currentEntry.index : null;
}

function entradaDeReserva() {
  window.history.pushState(window.history.state, "", window.location.href);
}

export function AvisoSalirApp() {
  const [visible, setVisible] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const inicio = posicionEnHistorial();
    if (inicio === null) return;
    if (inicio === 0) entradaDeReserva();

    const alRetroceder = () => {
      if (posicionEnHistorial() !== 0) return;
      setVisible(true);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        setVisible(false);
        if (posicionEnHistorial() === 0) entradaDeReserva();
      }, MS_AVISO);
    };
    window.addEventListener("popstate", alRetroceder);
    return () => {
      window.removeEventListener("popstate", alRetroceder);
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
