"use client";

import { useEffect } from "react";
import { useMap } from "react-leaflet";
import "./atribucion.css";

/**
 * Deja los créditos del mapa (obligatorios por la licencia de OpenStreetMap)
 * reducidos a un botón ⓘ; al tocarlo se despliegan y vuelven a cerrarse solos.
 * El texto sigue en el mismo control de Leaflet, por eso también sirve para
 * los créditos que agregan las capas (por ejemplo el mapa Roller).
 */
export default function AtribucionCompacta() {
  const map = useMap();

  useEffect(() => {
    const control = map.attributionControl;
    if (!control) return;
    control.setPrefix(false);
    // Arriba a la derecha: abajo la columna de botones del mapa tapa el toque.
    // Cambiar de esquina recrea el contenedor, por eso se toma después.
    control.setPosition("topright");
    const caja = control.getContainer();
    if (!caja) return;
    caja.classList.add("atrib-compacta");
    caja.setAttribute("role", "button");
    caja.setAttribute("aria-label", "Créditos del mapa");

    let cierre: ReturnType<typeof setTimeout> | undefined;
    const cerrar = () => {
      clearTimeout(cierre);
      caja.classList.remove("atrib-abierta");
    };
    const alTocar = (e: Event) => {
      if ((e.target as HTMLElement).closest("a")) return;
      if (caja.classList.contains("atrib-abierta")) return cerrar();
      caja.classList.add("atrib-abierta");
      cierre = setTimeout(cerrar, 8000);
    };
    caja.addEventListener("click", alTocar);
    map.on("click movestart", cerrar);
    return () => {
      clearTimeout(cierre);
      caja.removeEventListener("click", alTocar);
      map.off("click movestart", cerrar);
      // El mapa puede estar destruyéndose: solo se devuelve si sigue montado.
      if (map.attributionControl && map.getContainer().isConnected) {
        map.attributionControl.setPosition("bottomright");
      }
    };
  }, [map]);

  return null;
}
