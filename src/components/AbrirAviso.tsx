"use client";

// Al tocar un aviso del celular, lleva a lo que el aviso anuncia (la
// publicación, el chat, el comentario...). Solo actúa en la app instalada: en
// el navegador esto lo hace public/sw.js. Android guarda el toque hasta que
// alguien lo escuche, así que también sirve cuando la app estaba cerrada.
// Navega dentro de la app, sin recargarla: una grabación en curso no se corta.
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { destinoDeAviso, esAvisoNuevo } from "@/lib/destinoAviso";

export function AbrirAviso() {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelado = false;
    let escucha: { remove: () => Promise<void> } | null = null;

    PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const destino = destinoDeAviso(notification.data);
      if (!destino || !esAvisoNuevo(notification.id)) return;
      // "t" distingue cada toque: sin eso, otro aviso sobre lo mismo tendría la
      // misma ruta y la pantalla ya abierta no se enteraría.
      const union = destino.includes("?") ? "&" : "?";
      routerRef.current.push(`${destino}${union}t=${Date.now()}`);
    })
      .then((handle) => {
        if (cancelado) void handle.remove();
        else escucha = handle;
      })
      .catch(() => {});

    return () => {
      cancelado = true;
      void escucha?.remove();
    };
  }, []);

  return null;
}
