"use client";

import { useRouter } from "next/navigation";

// «Volver» de las páginas legales: regresa a donde estaba la persona (Perfil, por ejemplo) y,
// si llegó directo por el enlace, va al inicio.
export function BotonVolver() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push("/bienvenida");
      }}
      className="self-start text-xs text-text-secondary underline"
    >
      ← Volver
    </button>
  );
}