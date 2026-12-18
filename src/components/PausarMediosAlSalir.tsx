"use client";

// Cuando la app pasa a segundo plano (el usuario sale al inicio del celular), pausa
// todo audio y video que esté sonando en pantalla: la música del carrusel, los videos
// del Post, las Historias, las notas de voz del chat, la agenda y las vistas previas.
// No reanuda nada por su cuenta; los componentes que arrancan solos (videos silenciados
// del carrusel, Historias) retoman al volver con su propia lógica.
// Solo alcanza a los reproductores que están en la página: no toca el GPS ni la
// grabación de rutas.
import { useEffect } from "react";
import { suscribirseASegundoPlano } from "@/lib/segundoPlano";

export function PausarMediosAlSalir() {
  useEffect(
    () =>
      suscribirseASegundoPlano((enSegundoPlano) => {
        if (!enSegundoPlano) return;
        document.querySelectorAll<HTMLMediaElement>("audio, video").forEach((medio) => {
          if (!medio.paused) medio.pause();
        });
      }),
    [],
  );
  return null;
}
