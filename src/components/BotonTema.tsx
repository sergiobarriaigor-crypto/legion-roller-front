"use client";

import { useEffect } from "react";
import { IconMoon, IconSun } from "@tabler/icons-react";
import { ajustarBarrasDelTelefono, cambiarTema, useTema } from "@/lib/tema";

export function BotonTema() {
  const tema = useTema();
  const claro = tema === "claro";

  useEffect(() => {
    ajustarBarrasDelTelefono(tema);
  }, [tema]);

  return (
    <button
      type="button"
      onClick={cambiarTema}
      aria-label={claro ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
      className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition hover:text-text-primary active:scale-90"
    >
      {claro ? <IconMoon size={24} /> : <IconSun size={24} />}
    </button>
  );
}
