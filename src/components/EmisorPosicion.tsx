"use client";

// Vive en el layout, no en el mapa: los demás siguen viendo moverse a quien
// patina aunque cambie de sección o apague la pantalla. El layout no lo monta
// para visitantes. No dibuja nada (ver lib/emisorPosicion.ts).
import { useEffect } from "react";
import { useSession } from "@/context/SessionContext";
import { emitirPosicion } from "@/lib/emisorPosicion";

export function EmisorPosicion() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  useEffect(() => (token ? emitirPosicion(token, true) : undefined), [token]);
  return null;
}
