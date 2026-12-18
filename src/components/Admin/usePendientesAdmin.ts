"use client";

// Cuántas cosas esperan al administrador en cada cola. Solo lee: los números alimentan
// las insignias rojas de las pestañas y la pantalla de Inicio.
import { useCallback, useEffect, useState } from "react";
import { colaContenido, colaConvivencia } from "@/lib/convivencia";
import { colaModeracion } from "@/lib/reportes";
import { colaRutas } from "@/lib/rutasComunidad";

export interface PendientesAdmin {
  rutasPorRevisar: number;
  denunciasRutas: number;
  reportesDenunciados: number;
  denunciasChat: number;
  // Publicaciones, comentarios, historias y perfiles denunciados.
  denunciasContenido: number;
}

export const SIN_PENDIENTES: PendientesAdmin = {
  rutasPorRevisar: 0,
  denunciasRutas: 0,
  reportesDenunciados: 0,
  denunciasChat: 0,
  denunciasContenido: 0,
};

const CADA_MS = 30_000;

export function usePendientesAdmin(token: string | null, recargarAlCambiar: unknown) {
  const [pendientes, setPendientes] = useState<PendientesAdmin>(SIN_PENDIENTES);

  const refrescar = useCallback(async () => {
    if (!token) return;
    const [rutas, reportes, chat, contenido] = await Promise.allSettled([
      colaRutas(token),
      colaModeracion(token),
      colaConvivencia(token),
      colaContenido(token),
    ]);
    // Si una cola no responde, se conserva su número anterior en vez de mostrar 0.
    setPendientes((antes) => ({
      rutasPorRevisar: rutas.status === "fulfilled" ? rutas.value.pendientes.length : antes.rutasPorRevisar,
      denunciasRutas: rutas.status === "fulfilled" ? rutas.value.denuncias.length : antes.denunciasRutas,
      reportesDenunciados:
        reportes.status === "fulfilled" ? reportes.value.denunciados.length : antes.reportesDenunciados,
      denunciasChat: chat.status === "fulfilled" ? chat.value.pendientes.length : antes.denunciasChat,
      denunciasContenido:
        contenido.status === "fulfilled" ? contenido.value.pendientes.length : antes.denunciasContenido,
    }));
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refrescar();
    const reloj = setInterval(() => void refrescar(), CADA_MS);
    return () => clearInterval(reloj);
    // `recargarAlCambiar` (pestaña o filtro activo) vuelve a pedir los números al instante.
  }, [refrescar, recargarAlCambiar]);

  return { pendientes, refrescar };
}
