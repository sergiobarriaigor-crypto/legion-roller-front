"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/context/SessionContext";

// Envuelve la foto o el nombre de una persona para abrir su perfil. Si es uno
// mismo no hay enlace (ya se está en "su" perfil desde la pestaña), así que se
// muestra tal cual, sin tocarse. `volverA` es la ruta interna a la que vuelve la
// flecha del perfil (la misma publicación, por ejemplo); sin ella el perfil no
// muestra flecha.
export function EnlacePerfil({
  miembroId,
  nombre,
  className,
  volverA,
  children,
}: {
  miembroId: number;
  nombre: string;
  className?: string;
  volverA?: string;
  children: ReactNode;
}) {
  const { sesion } = useSession();
  if (sesion?.id === miembroId) return <span className={className}>{children}</span>;
  const href = volverA
    ? `/perfil/${miembroId}?volver=${encodeURIComponent(volverA)}`
    : `/perfil/${miembroId}`;
  return (
    <Link href={href} aria-label={`Ver perfil de ${nombre}`} className={className}>
      {children}
    </Link>
  );
}
