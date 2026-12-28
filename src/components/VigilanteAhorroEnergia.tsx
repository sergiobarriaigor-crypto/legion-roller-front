"use client";

// Vive en el layout, no en el mapa: la ruta se sigue grabando aunque la persona
// cambie de sección. No dibuja nada (ver Mapa/AvisoAhorroEnergia.tsx).
import { useEffect } from "react";
import { useSession } from "@/context/SessionContext";
import { conAvisoAhorro, vigilarAhorroEnergia } from "@/lib/ahorroEnergia";

export function VigilanteAhorroEnergia() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const habilitado = conAvisoAhorro(sesion?.rol);
  useEffect(() => (habilitado ? vigilarAhorroEnergia(token) : undefined), [habilitado, token]);
  return null;
}
