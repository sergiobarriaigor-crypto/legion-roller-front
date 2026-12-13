"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/context/SessionContext";

// Envuelve la foto o el nombre de una persona para abrir su perfil. Si es uno
// mismo no hay enlace (ya se está en "su" perfil desde la pestaña), así que se
// muestra tal cual, sin tocarse.
export function EnlacePerfil({
  miembroId,
  nombre,
  className,
  children,
}: {
  miembroId: number;
  nombre: string;
  className?: string;
  children: ReactNode;
}) {
  const { sesion } = useSession();
  if (sesion?.id === miembroId) return <span className={className}>{children}</span>;
  return (
    <Link href={`/perfil/${miembroId}`} aria-label={`Ver perfil de ${nombre}`} className={className}>
      {children}
    </Link>
  );
}
