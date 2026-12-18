"use client";

// Rutas de la comunidad sobre el mapa Roller. Va dentro de <MapContainer>, como la
// capa de reportes. Solo LEE: no interviene en la grabación GPS.
import { useEffect, useState } from "react";
import { CircleMarker, Polyline, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import {
  colorDificultad,
  cumpleFiltro,
  listarRutas,
  obtenerRuta,
  type FiltroRutas,
  type RutaDetalle,
  type RutaResumen,
} from "@/lib/rutasComunidad";

export function CapaRutasComunidad({
  token,
  filtro,
  seleccionada,
  version,
  ajustar,
  onSeleccionar,
}: {
  token: string;
  filtro: FiltroRutas;
  seleccionada: RutaDetalle | null;
  // Sube cuando algo cambió (valoración, favorito) para volver a pedir la lista.
  version: number;
  // Sube cuando se pide «Ver trazado»: el mapa se ajusta a la ruta elegida.
  ajustar: number;
  onSeleccionar: (ruta: RutaDetalle) => void;
}) {
  const map = useMap();
  const [rutas, setRutas] = useState<RutaResumen[]>([]);

  useEffect(() => {
    let vigente = true;
    listarRutas(token).then(
      (datos) => vigente && setRutas(datos.rutas),
      () => {
        // Sin señal se conservan las rutas que ya estaban.
      },
    );
    return () => {
      vigente = false;
    };
  }, [token, version]);

  useEffect(() => {
    if (ajustar === 0 || !seleccionada || seleccionada.puntos.length < 2) return;
    map.fitBounds(L.latLngBounds(seleccionada.puntos), { padding: [48, 48], maxZoom: 17 });
    // Solo reacciona al pedido explícito de «Ver trazado».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ajustar]);

  async function abrir(id: number) {
    try {
      onSeleccionar(await obtenerRuta(id, token));
    } catch {
      // Si ya no existe, la lista se actualiza sola la próxima vez.
    }
  }

  const visibles = rutas.filter((r) => r.id !== seleccionada?.id && cumpleFiltro(r, filtro));

  return (
    <>
      {visibles.map((r) => (
        <Polyline
          key={`borde-${r.id}`}
          positions={r.resumen}
          interactive={false}
          pathOptions={{ color: "#171008", weight: 8, opacity: 0.55, lineCap: "round", lineJoin: "round" }}
        />
      ))}
      {visibles.map((r) => (
        <Polyline
          key={`ruta-${r.id}`}
          positions={r.resumen}
          bubblingMouseEvents={false}
          pathOptions={{ color: colorDificultad(r.dificultad), weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round" }}
          eventHandlers={{ click: () => void abrir(r.id) }}
        />
      ))}
      {/* Zona de toque más ancha: con el dedo es difícil acertarle a una línea fina. */}
      {visibles.map((r) => (
        <Polyline
          key={`toque-${r.id}`}
          positions={r.resumen}
          bubblingMouseEvents={false}
          pathOptions={{ color: "#000000", weight: 24, opacity: 0.01 }}
          eventHandlers={{ click: () => void abrir(r.id) }}
        />
      ))}

      {seleccionada && seleccionada.puntos.length > 1 && (
        <>
          <Polyline
            positions={seleccionada.puntos}
            interactive={false}
            pathOptions={{ color: "#171008", weight: 11, opacity: 0.7, lineCap: "round", lineJoin: "round" }}
          />
          <Polyline
            positions={seleccionada.puntos}
            interactive={false}
            pathOptions={{
              color: colorDificultad(seleccionada.dificultad),
              weight: 7,
              opacity: 1,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
          <CircleMarker
            center={seleccionada.puntos[0]}
            radius={8}
            interactive={false}
            pathOptions={{ color: "#171008", weight: 2, fillColor: "#5dcaa5", fillOpacity: 1 }}
          >
            <Tooltip permanent direction="top" offset={[0, -8]}>
              Inicio
            </Tooltip>
          </CircleMarker>
          <CircleMarker
            center={seleccionada.puntos[seleccionada.puntos.length - 1]}
            radius={8}
            interactive={false}
            pathOptions={{ color: "#171008", weight: 2, fillColor: "#e24b4a", fillOpacity: 1 }}
          >
            <Tooltip permanent direction="top" offset={[0, -8]}>
              Fin
            </Tooltip>
          </CircleMarker>
        </>
      )}
    </>
  );
}
