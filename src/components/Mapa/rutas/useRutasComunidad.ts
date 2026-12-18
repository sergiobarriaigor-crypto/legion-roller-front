"use client";

// Estado de la capa «Rutas de la comunidad» del mapa Roller, en un solo lugar para
// que MapaView solo agregue una línea.
import { useCallback, useState } from "react";
import {
  FILTRO_RUTAS_INICIAL,
  obtenerRuta,
  type FiltroRutas,
  type RutaDetalle,
} from "@/lib/rutasComunidad";

export function useRutasComunidad(token: string | null) {
  const [activas, setActivas] = useState(false);
  const [filtro, setFiltro] = useState<FiltroRutas>(FILTRO_RUTAS_INICIAL);
  const [seleccionada, setSeleccionada] = useState<RutaDetalle | null>(null);
  const [fichaAbierta, setFichaAbierta] = useState(false);
  const [version, setVersion] = useState(0);
  const [ajustar, setAjustar] = useState(0);

  const seleccionar = useCallback((ruta: RutaDetalle) => {
    setSeleccionada(ruta);
    setFichaAbierta(true);
  }, []);

  const limpiar = useCallback(() => {
    setSeleccionada(null);
    setFichaAbierta(false);
  }, []);

  const alternar = useCallback(() => {
    setActivas((v) => !v);
    limpiar();
  }, [limpiar]);

  // Vuelve a pedir la ruta elegida (por ejemplo tras valorarla) y la lista del mapa.
  const refrescar = useCallback(async () => {
    if (!token || !seleccionada) return;
    try {
      setSeleccionada(await obtenerRuta(seleccionada.id, token));
      setVersion((v) => v + 1);
    } catch {
      // La ruta ya no está disponible (la retiraron): se cierra.
      limpiar();
      setVersion((v) => v + 1);
    }
  }, [token, seleccionada, limpiar]);

  const verTrazado = useCallback(() => {
    setFichaAbierta(false);
    setAjustar((a) => a + 1);
  }, []);

  return {
    activas,
    filtro,
    setFiltro,
    seleccionada,
    fichaAbierta,
    setFichaAbierta,
    version,
    ajustar,
    seleccionar,
    limpiar,
    alternar,
    refrescar,
    verTrazado,
  };
}

export type EstadoRutas = ReturnType<typeof useRutasComunidad>;
