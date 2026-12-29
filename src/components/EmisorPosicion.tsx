"use client";

// Vive en el layout, no en el mapa: los demás siguen viendo moverse a quien
// patina aunque cambie de sección. No dibuja nada (ver lib/emisorPosicion.ts).
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/context/SessionContext";
import { emiteEnTodaLaApp, emitirPosicion } from "@/lib/emisorPosicion";

export function EmisorPosicion() {
  const { sesion } = useSession();
  const enMapa = usePathname() === "/mapa";
  const token = sesion?.token ?? null;
  const siempre = emiteEnTodaLaApp(sesion?.rol);
  const activo = siempre || enMapa;
  useEffect(() => (activo && token ? emitirPosicion(token, siempre) : undefined), [activo, siempre, token]);
  return null;
}