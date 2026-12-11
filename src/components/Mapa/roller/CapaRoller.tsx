"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { crearEstilo, elegirFicha, filasFicha, type Manifiesto, type Simbolo, type VistaRoller } from "@/lib/mapaRoller/estilo";
import "./roller.css";

const BASE = "/mapa-roller";

let manifiesto: Manifiesto | null = null;

// Sin manifiesto el mapa funciona igual, solo faltan las capas propias.
async function leerManifiesto(): Promise<Manifiesto | null> {
  if (manifiesto) return manifiesto;
  try {
    const res = await fetch(`${BASE}/teselas/actual.json`);
    if (res.ok) manifiesto = (await res.json()) as Manifiesto;
  } catch {
    // se reintenta la próxima vez
  }
  return manifiesto;
}

const estilo = (vista: VistaRoller, ocultas: ReadonlySet<Simbolo>, m: Manifiesto | null) =>
  crearEstilo({ vista, ocultas, manifiesto: m, base: window.location.origin + BASE });

type Visor = ReturnType<typeof import("@/lib/mapaRoller/capa").mostrarCapaRoller>;

// Va dentro de <MapContainer>: pone la capa Roller bajo los marcadores y el
// recorrido de siempre.
export function CapaRoller({
  vista,
  ocultas,
  onFallo,
}: {
  vista: VistaRoller;
  ocultas: ReadonlySet<Simbolo>;
  onFallo: () => void;
}) {
  const map = useMap();
  const visorRef = useRef<Visor | null>(null);
  const opcionesRef = useRef({ vista, ocultas, onFallo });

  useEffect(() => {
    opcionesRef.current = { vista, ocultas, onFallo };
  });

  useEffect(() => {
    let cancelado = false;
    const zoomPrevio = map.options.maxZoom;
    // Sin capa de teselas Leaflet no sabe hasta dónde acercar.
    map.setMaxZoom(18);
    map.getContainer().classList.add("mapa-roller");
    const escala = L.control.scale({ position: "topright", imperial: false }).addTo(map);

    async function montar() {
      try {
        const [{ mostrarCapaRoller, descartarCapaRoller }, m] = await Promise.all([
          import("@/lib/mapaRoller/capa"),
          leerManifiesto(),
        ]);
        if (cancelado) return;
        visorRef.current = mostrarCapaRoller(map, estilo(opcionesRef.current.vista, opcionesRef.current.ocultas, m), () => {
          descartarCapaRoller();
          opcionesRef.current.onFallo();
        });
      } catch (error) {
        console.warn("[Modo Roller] no se pudo iniciar", error);
        if (!cancelado) opcionesRef.current.onFallo();
      }
    }

    function mostrarFicha(e: L.LeafletMouseEvent) {
      // Mientras se elige el lugar de un reporte, el toque es para el pin.
      if (map.getContainer().classList.contains("eligiendo-punto")) return;
      const gl = visorRef.current?.mapaGL();
      if (!gl?.isStyleLoaded()) return;
      const p = gl.project([e.latlng.lng, e.latlng.lat]);
      const via = elegirFicha(
        gl.queryRenderedFeatures([
          [p.x - 9, p.y - 9],
          [p.x + 9, p.y + 9],
        ]),
      );
      if (!via) return;
      const caja = document.createElement("div");
      for (const [titulo, valor] of filasFicha(via)) {
        const fila = document.createElement("div");
        const negrita = document.createElement("b");
        negrita.textContent = `${titulo}: `;
        fila.append(negrita, valor);
        caja.append(fila);
      }
      // Sin autoPan: mover la cámara sola cortaría el seguimiento.
      L.popup({ className: "popup-roller", autoPan: false }).setLatLng(e.latlng).setContent(caja).openOn(map);
    }

    void montar();
    map.on("click", mostrarFicha);
    return () => {
      cancelado = true;
      map.off("click", mostrarFicha);
      escala.remove();
      map.getContainer().classList.remove("mapa-roller");
      visorRef.current?.ocultar();
      visorRef.current = null;
      map.options.maxZoom = zoomPrevio;
    };
  }, [map]);

  useEffect(() => {
    visorRef.current?.cambiarEstilo(estilo(vista, ocultas, manifiesto));
  }, [vista, ocultas]);

  return null;
}
