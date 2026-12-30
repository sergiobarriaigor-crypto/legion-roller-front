"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker } from "react-leaflet";
import {
  IconX,
  IconChevronLeft,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconShare,
  IconMapPin,
} from "@tabler/icons-react";
import { MisPublicaciones } from "@/components/Mapa/rutas/MisPublicaciones";
import { PublicarRuta } from "@/components/Mapa/rutas/PublicarRuta";
import { ESTADOS, misPublicaciones, type EstadoRuta, type PublicacionMia } from "@/lib/rutasComunidad";
import { apiGet, apiPatch, apiDelete, ApiError } from "@/lib/api";
import {
  velocidadMaximaKmH,
  distanciaHaversineKm,
  simplificarRutaParaDibujo,
  dividirEnTramosParaDibujo,
  type PuntoGps,
} from "@/lib/geo";
import { velocidadMaximaValidadaV2 } from "@/lib/velocidadMaximaValidadaV2";
import { useNombreLugar, useNombreLugarEspecifico, useCiudad } from "@/lib/sectores";
import { NombreLugar } from "@/components/Mapa/NombreLugar";
import { CompartirRecorridoModal } from "@/components/Mapa/CompartirRecorridoModal";
import { Toast } from "@/components/Toast";
import { resumirTiempos } from "@/lib/descanso";
import { formatearDuracionSeg } from "@/lib/duracion";

interface Recorrido {
  id: number;
  tipo: string;
  mapeado: boolean;
  distanciaKm: number;
  duracionSeg: number;
  createdAt: string;
  favorito: boolean;
  puntos: PuntoGps[];
  cantidadDescansos?: number | null;
  descansoSeg?: number | null;
  distanciaDescansoKm?: number | null;
}

const ALTURA_PEEK_VH = 50;
const ALTURA_EXPANDIDA_VH = 92;
const TAM_PREVIEW = 56;

// Boceto simple del trazado (no es un mapa real) para identificar la ruta de un
// vistazo en la lista, sin cargar 10 mapas de Leaflet a la vez.
function VistaPreviaSvg({ puntos }: { puntos: PuntoGps[] }) {
  if (puntos.length < 2) {
    return (
      <div
        className="flex shrink-0 items-center justify-center rounded-app bg-surface-2 text-text-muted"
        style={{ width: TAM_PREVIEW, height: TAM_PREVIEW }}
      >
        <span className="text-[10px]">—</span>
      </div>
    );
  }

  const padding = 6;
  const lats = puntos.map((p) => p.lat);
  const lons = puntos.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const rangoLat = maxLat - minLat || 0.0001;
  const rangoLon = maxLon - minLon || 0.0001;

  const x = (lon: number) => padding + ((lon - minLon) / rangoLon) * (TAM_PREVIEW - padding * 2);
  const y = (lat: number) => padding + ((maxLat - lat) / rangoLat) * (TAM_PREVIEW - padding * 2);

  const inicio = puntos[0];
  const fin = puntos[puntos.length - 1];
  const tramos = dividirEnTramosParaDibujo(puntos)
    .filter((tramo) => tramo.length > 1)
    .map((tramo) => simplificarRutaParaDibujo(tramo).map((p) => `${x(p.lon)},${y(p.lat)}`).join(" "));

  return (
    <svg
      viewBox={`0 0 ${TAM_PREVIEW} ${TAM_PREVIEW}`}
      width={TAM_PREVIEW}
      height={TAM_PREVIEW}
      className="shrink-0 rounded-app bg-surface-2"
    >
      {tramos.map((trazo, i) => (
        <polyline
          key={i}
          points={trazo}
          fill="none"
          stroke="#C99A3D"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <circle cx={x(inicio.lon)} cy={y(inicio.lat)} r={3} fill="#5fae4e" />
      <circle cx={x(fin.lon)} cy={y(fin.lat)} r={3} fill="#d8342f" />
    </svg>
  );
}

// Fondo semitransparente + blur (en vez del "card" opaco de siempre): con la
// foto de fondo del panel, las casillas sólidas la tapaban por completo. Así
// se sigue viendo un poco de la imagen detrás, sin perder legibilidad.
function TarjetaStat({
  etiqueta,
  valor,
  destacada,
}: {
  etiqueta: string;
  valor: string;
  destacada?: boolean;
}) {
  return (
    <div
      className={
        destacada
          ? "flex flex-col items-center gap-1 rounded-app border border-border-accent bg-caja/35 p-3 backdrop-blur-sm"
          : "flex flex-col items-center gap-1 rounded-app border border-sobre-fondo/10 bg-caja/40 p-3 backdrop-blur-sm"
      }
    >
      <span className={destacada ? "text-xl font-bold text-text-accent" : "text-base font-semibold text-text-accent"}>
        {valor}
      </span>
      <span className="text-[10px] text-text-secondary">{etiqueta}</span>
    </div>
  );
}

function BotonFavorito({
  favorito,
  onClick,
  size = 18,
}: {
  favorito: boolean;
  onClick: () => void;
  size?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={favorito ? "Quitar de favoritos" : "Marcar como favorita"}
      className="shrink-0 text-text-accent"
    >
      {favorito ? <IconStarFilled size={size} /> : <IconStar size={size} />}
    </button>
  );
}

function FichaRecorrido({
  recorrido,
  token,
  onToggleFavorito,
  onEliminar,
  onPublicado,
  estadoPublicacion,
  onPublicarRuta,
  distanciaMaximaOtrosKm,
  abrirCompartirAlEntrar = false,
  tabCompartir,
}: {
  // Se llega desde la ventana de fin de patinada: el editor se abre solo apenas
  // están los puntos completos (misma carga de siempre).
  abrirCompartirAlEntrar?: boolean;
  tabCompartir?: "video3d";
  recorrido: Recorrido;
  token: string | null;
  onToggleFavorito: () => void;
  onEliminar: () => Promise<void>;
  onPublicado: () => void;
  // Rutas de la comunidad: estado de la publicación activa de este recorrido, si hay.
  estadoPublicacion: EstadoRuta | null;
  onPublicarRuta: () => void;
  // Recorrido más largo entre los OTROS de la lista -- solo para la insignia
  // "Tu recorrido más largo" de la tarjeta de imagen al compartir.
  distanciaMaximaOtrosKm?: number;
}) {
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [mostrarCompartir, setMostrarCompartir] = useState(abrirCompartirAlEntrar);
  const [cargandoCompartir, setCargandoCompartir] = useState(false);
  const [errorCompartir, setErrorCompartir] = useState("");
  // Geometría completa (sin decimar) de ESTE recorrido puntual -- la lista
  // de Mis Rutas sigue funcionando con `recorrido.puntos` decimado
  // (misRecorridos() en el backend, tope de 50); solo esta ficha (una
  // ruta a la vez) pide la geometría real, apenas se abre (ver el
  // useEffect más abajo). La tarjeta/imagen y el Video 2D necesitan los
  // puntos reales para que la distancia y clasificarTramos no se calculen
  // sobre una muestra reducida (ver diagnóstico ruta 99 -- ahí se
  // originaban el desfase de distancia, los cortes falsos del trazado y
  // la "Vel. máxima" artificialmente baja).
  //
  // Se guarda junto con el `recorridoId` para el que se pidió (en vez de
  // resetear el estado con setState al arrancar cada corrida del efecto,
  // lo que dispara un render en cascada) -- `puntosCompletos`/
  // `velocidadMaximaCompleta` de abajo son derivados: solo son válidos si
  // coinciden con `recorrido.id` ACTUAL. Si el usuario cambia de ruta
  // antes de que la respuesta llegue, ese chequeo por id ya alcanza para
  // que la respuesta (tardía o no) de la ruta anterior nunca se muestre
  // como si fuera de la ruta nueva -- el guard `cancelado` de abajo evita
  // además guardar esa respuesta descartada.
  const [datosCompletos, setDatosCompletos] = useState<{
    recorridoId: number;
    puntos: PuntoGps[];
    velocidadMaxima: number;
  } | null>(null);
  const puntosCompletos = datosCompletos?.recorridoId === recorrido.id ? datosCompletos.puntos : null;
  const velocidadMaximaCompleta = datosCompletos?.recorridoId === recorrido.id ? datosCompletos.velocidadMaxima : null;

  const puntos = recorrido.puntos;

  // Carga los puntos completos apenas se abre la ficha (no solo al tocar
  // "Compartir") para que "Vel. máxima" pueda corregirse a la cifra
  // validada -- ver diagnóstico ruta 99, parte 3.
  useEffect(() => {
    let cancelado = false;
    apiGet<{ puntos: PuntoGps[] }>(`/mapa/recorridos/${recorrido.id}/puntos-completos`, token)
      .then((resultado) => {
        if (cancelado) return;
        setDatosCompletos({
          recorridoId: recorrido.id,
          puntos: resultado.puntos,
          velocidadMaxima: velocidadMaximaValidadaV2(resultado.puntos).kmh,
        });
      })
      .catch(() => {
        // Silencioso: la ficha se queda con el valor estimado sobre puntos
        // decimados (ver `velocidadMaxima` más abajo) como fallback -- no
        // se muestra ningún error acá, "Compartir" ya tiene su propio
        // manejo de error si hace falta reintentar el fetch.
      });
    return () => {
      cancelado = true;
    };
  }, [recorrido.id, token]);

  async function abrirCompartir() {
    if (puntosCompletos) {
      // Ya se cargaron al abrir la ficha -- no repetir el fetch.
      setMostrarCompartir(true);
      return;
    }
    setErrorCompartir("");
    setCargandoCompartir(true);
    try {
      const resultado = await apiGet<{ puntos: PuntoGps[] }>(
        `/mapa/recorridos/${recorrido.id}/puntos-completos`,
        token,
      );
      setDatosCompletos({
        recorridoId: recorrido.id,
        puntos: resultado.puntos,
        velocidadMaxima: velocidadMaximaValidadaV2(resultado.puntos).kmh,
      });
      setMostrarCompartir(true);
    } catch (err) {
      // No rompe el resto de "Mis rutas": el error queda solo en esta
      // tarjeta, el listado y el resto de las acciones (favorito, eliminar)
      // siguen funcionando igual.
      setErrorCompartir(
        err instanceof ApiError ? err.message : "No se pudo cargar el recorrido completo. Intenta de nuevo.",
      );
    } finally {
      setCargandoCompartir(false);
    }
  }

  const fechaCompleta = new Date(recorrido.createdAt).toLocaleDateString("es-CL", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  async function confirmarEliminar() {
    setEliminando(true);
    try {
      await onEliminar();
    } finally {
      setEliminando(false);
    }
  }

  const bounds: [[number, number], [number, number]] = [
    [Math.min(...puntos.map((p) => p.lat)), Math.min(...puntos.map((p) => p.lon))],
    [Math.max(...puntos.map((p) => p.lat)), Math.max(...puntos.map((p) => p.lon))],
  ];
  const inicio = puntos[0];
  const fin = puntos[puntos.length - 1];

  const horas = recorrido.duracionSeg / 3600;
  const velocidadPromedio = horas > 0 ? recorrido.distanciaKm / horas : 0;
  const velocidadMaxima = velocidadMaximaKmH(puntos);
  const tiempos = resumirTiempos(recorrido);

  const horaInicio = new Date(inicio.timestamp).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const horaFin = new Date(fin.timestamp).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const sector = useNombreLugar(inicio.lat, inicio.lon);
  // Para la pantalla de cierre del video (logo grande + ciudad debajo).
  const ciudad = useCiudad(inicio.lat, inicio.lon);

  // Hasta 3 etiquetas de lugar para el video (inicio, medio, fin) --
  // reemplaza la única etiqueta fija de antes, que en un recorrido largo se
  // quedaba corta (ver conversación con el usuario: "si hago 70km ¿solo
  // muestra una etiqueta?" -- sí, y encima a veces era solo "Puerto Montt",
  // redundante en una app ya enfocada ahí). Los 3 hooks se llaman siempre,
  // en el mismo orden (regla de React), aunque el recorrido sea corto -- se
  // filtran y deduplican recién abajo.
  const distanciasAcumuladas = [0];
  for (let i = 1; i < puntos.length; i++) {
    distanciasAcumuladas.push(distanciasAcumuladas[i - 1] + distanciaHaversineKm(puntos[i - 1], puntos[i]));
  }
  const distanciaTotalPuntos = distanciasAcumuladas[distanciasAcumuladas.length - 1] ?? 0;
  let indiceMedio = 0;
  while (
    indiceMedio < distanciasAcumuladas.length - 1 &&
    distanciasAcumuladas[indiceMedio] < distanciaTotalPuntos / 2
  ) {
    indiceMedio++;
  }
  const puntoMedio = puntos[indiceMedio];

  const nombreInicio = useNombreLugarEspecifico(inicio.lat, inicio.lon);
  const nombreMedio = useNombreLugarEspecifico(puntoMedio.lat, puntoMedio.lon);
  const nombreFin = useNombreLugarEspecifico(fin.lat, fin.lon);

  // Se descartan los sin nombre específico (ver useNombreLugarEspecifico) y
  // los que repiten el nombre de una etiqueta ya aceptada -- un recorrido
  // corto o de ida y vuelta no necesita la misma etiqueta 3 veces.
  const sectoresRuta: { lat: number; lon: number; nombre: string; distanciaKm: number }[] = [];
  for (const candidato of [
    { punto: inicio, nombre: nombreInicio, distanciaKm: 0 },
    { punto: puntoMedio, nombre: nombreMedio, distanciaKm: distanciasAcumuladas[indiceMedio] },
    { punto: fin, nombre: nombreFin, distanciaKm: distanciaTotalPuntos },
  ]) {
    if (!candidato.nombre) continue;
    if (sectoresRuta.some((s) => s.nombre.toLowerCase() === candidato.nombre!.toLowerCase())) continue;
    sectoresRuta.push({
      lat: candidato.punto.lat,
      lon: candidato.punto.lon,
      nombre: candidato.nombre,
      distanciaKm: candidato.distanciaKm,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Encabezado discreto: solo contexto (fecha/hora/lugar), texto chico a propósito. */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5 text-xs text-text-secondary">
          <p className="capitalize">{fechaCompleta}</p>
          <p>
            {horaInicio} — {horaFin}
          </p>
          <p>{sector}</p>
        </div>
        <BotonFavorito favorito={recorrido.favorito} onClick={onToggleFavorito} size={22} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <TarjetaStat etiqueta="Distancia" valor={`${recorrido.distanciaKm.toFixed(2)} km`} destacada />
        <TarjetaStat etiqueta="Tiempo total" valor={formatearDuracionSeg(recorrido.duracionSeg)} />
        <TarjetaStat etiqueta="Vel. promedio" valor={`${Math.round(velocidadPromedio)} km/h`} />
        <TarjetaStat etiqueta="Vel. máxima" valor={`${Math.round(velocidadMaximaCompleta ?? velocidadMaxima)} km/h`} />
        {tiempos && (
          <>
            <TarjetaStat etiqueta="Tiempo en movimiento" valor={formatearDuracionSeg(tiempos.movimientoSeg)} />
            <TarjetaStat
              etiqueta="Vel. en movimiento"
              valor={
                tiempos.velocidadMovimiento === null ? "—" : `${Math.round(tiempos.velocidadMovimiento)} km/h`
              }
            />
            <TarjetaStat etiqueta="Descanso" valor={formatearDuracionSeg(tiempos.descansoSeg)} />
            <TarjetaStat etiqueta="Pausas" valor={String(tiempos.cantidad)} />
          </>
        )}
      </div>

      {/* Elemento principal: el Recorrido en sí, en su propia tarjeta (mismo
          estilo que el resto de la app) — el orgullo viene del gesto de cierre
          ("¡Lo lograste!"), no de un marco recargado sobre el mapa. */}
      <div className="flex flex-col gap-2 rounded-app border border-sobre-fondo/10 bg-caja/40 p-3 backdrop-blur-sm">
        <div className="isolate overflow-hidden rounded-app" style={{ height: 240 }}>
          <MapContainer
            bounds={bounds}
            boundsOptions={{ padding: [20, 20] }}
            style={{ height: "100%", width: "100%" }}
            zoomControl={false}
            dragging={false}
            scrollWheelZoom={false}
            doubleClickZoom={false}
            touchZoom={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {dividirEnTramosParaDibujo(puntos)
              .filter((tramo) => tramo.length > 1)
              .map((tramo, i) => (
                <Polyline
                  key={`tramo-${i}-${tramo[0].timestamp}`}
                  positions={simplificarRutaParaDibujo(tramo).map((p) => [p.lat, p.lon])}
                  pathOptions={{ color: "#C99A3D", weight: 4 }}
                />
              ))}
            <CircleMarker
              center={[inicio.lat, inicio.lon]}
              radius={6}
              pathOptions={{ color: "#171008", fillColor: "#5fae4e", fillOpacity: 1 }}
            />
            <CircleMarker
              center={[fin.lat, fin.lon]}
              radius={6}
              pathOptions={{ color: "#171008", fillColor: "#d8342f", fillOpacity: 1 }}
            />
          </MapContainer>
        </div>
        <p className="text-center text-xs text-text-secondary">
          ¡Lo lograste! Así se vio tu recorrido de principio a fin.
        </p>
      </div>

      <button
        type="button"
        onClick={abrirCompartir}
        disabled={cargandoCompartir}
        className="btn-hero flex items-center justify-center gap-1.5 rounded-app px-3 py-2 text-xs disabled:opacity-60"
      >
        <IconShare size={14} />
        {cargandoCompartir ? "Cargando..." : "Compartir"}
      </button>
      {errorCompartir && <p className="text-center text-xs text-red-400">{errorCompartir}</p>}

      {recorrido.mapeado && recorrido.puntos.length >= 2 && (
        <button
          type="button"
          onClick={onPublicarRuta}
          disabled={estadoPublicacion !== null}
          className="flex items-center justify-center gap-1.5 rounded-app border border-border-accent px-3 py-2 text-xs text-text-accent disabled:opacity-60"
        >
          <IconMapPin size={14} />
          {estadoPublicacion ? `Ya publicada · ${ESTADOS[estadoPublicacion].nombre}` : "Publicar en Mapa Roller"}
        </button>
      )}

      {mostrarCompartir && puntosCompletos && (
        <CompartirRecorridoModal
          token={token}
          recorridoId={recorrido.id}
          datos={{
            puntos: puntosCompletos,
            distanciaKm: recorrido.distanciaKm,
            duracionSeg: recorrido.duracionSeg,
            velocidadPromedio,
            descanso: tiempos
              ? { movimientoSeg: tiempos.movimientoSeg, descansoSeg: tiempos.descansoSeg, pausas: tiempos.cantidad }
              : undefined,
            // Sobre puntos completos (velocidadMaximaValidadaV2), no sobre
            // los decimados -- ver diagnóstico ruta 99. El `?? velocidadMaxima`
            // es solo defensivo (mostrarCompartir ya garantiza que ambos se
            // calcularon juntos en abrirCompartir()), nunca debería usarse.
            velocidadMaxima: velocidadMaximaCompleta ?? velocidadMaxima,
            fecha: fechaCompleta,
            sector,
            sectoresRuta,
            ciudad: ciudad ?? undefined,
          }}
          distanciaMaximaPreviaKm={distanciaMaximaOtrosKm}
          onClose={() => setMostrarCompartir(false)}
          onPublicado={onPublicado}
          tabInicial={tabCompartir}
        />
      )}

      <button
        type="button"
        onClick={() => setConfirmandoEliminar(true)}
        className="flex items-center justify-center gap-1.5 rounded-app border border-border px-3 py-2 text-xs text-text-secondary"
      >
        <IconTrash size={14} />
        Quitar de Mis Rutas
      </button>

      {confirmandoEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">Quitar de Mis Rutas</h2>
            <p className="text-xs text-text-secondary">
              ¿Seguro que quieres quitar este recorrido de Mis Rutas? Se deja de guardar el
                mapa/trazado, pero la actividad sigue apareciendo en tu Historial de recorridos
                del perfil.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={eliminando}
                onClick={confirmarEliminar}
                className="rounded-app bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {eliminando ? "Quitando..." : "Sí, quitar"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoEliminar(false)}
                className="text-xs text-text-secondary underline"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function MisRutasPanel({
  token,
  onClose,
  compartirRecorridoId = null,
  tabCompartir,
  vistaInicial = "recorridos",
}: {
  token: string | null;
  onClose: () => void;
  // Ruta que se abre directo con el editor de compartir.
  compartirRecorridoId?: number | null;
  // Pestaña del editor de compartir y vista con la que abre el panel (la
  // campana entra directo al video 3D o a «Mis publicaciones»).
  tabCompartir?: "video3d";
  vistaInicial?: "recorridos" | "publicaciones";
}) {
  const [porCompartir, setPorCompartir] = useState(compartirRecorridoId);
  const [recorridos, setRecorridos] = useState<Recorrido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [seleccionado, setSeleccionado] = useState<Recorrido | null>(null);
  const [alturaVh, setAlturaVh] = useState(ALTURA_PEEK_VH);
  const [toastMensaje, setToastMensaje] = useState<string | null>(null);
  // Rutas de la comunidad: «Mis publicaciones» y el formulario de publicar.
  const [vista, setVista] = useState<"recorridos" | "publicaciones">(vistaInicial);
  const [mias, setMias] = useState<{ cupos: { usados: number; maximo: number }; rutas: PublicacionMia[] } | null>(null);
  const [publicando, setPublicando] = useState<Recorrido | null>(null);

  const arrastreRef = useRef<{ startY: number; startAltura: number } | null>(null);

  useEffect(() => {
    if (!token) return;
    apiGet<Recorrido[]>("/mapa/recorridos", token)
      .then((lista) => {
        setRecorridos(lista);
        const pedida = lista.find((r) => r.id === compartirRecorridoId);
        if (pedida) {
          setSeleccionado(pedida);
          setAlturaVh(ALTURA_EXPANDIDA_VH);
        }
      })
      .finally(() => setCargando(false));
  }, [token, compartirRecorridoId]);

  async function cargarMias() {
    if (!token) return;
    try {
      setMias(await misPublicaciones(token));
    } catch {
      // Sin señal se conserva lo último que se vio.
    }
  }
  useEffect(() => {
    if (!token) return;
    misPublicaciones(token).then(setMias, () => {});
  }, [token]);

  const estadoPublicacionDe = (recorridoId: number): EstadoRuta | null =>
    mias?.rutas.find(
      (r) =>
        r.recorridoId === recorridoId && (r.estado === "pendiente" || r.estado === "aprobada" || r.estado === "correccion"),
    )?.estado ?? null;

  async function alternarFavorito(id: number) {
    if (!token) return;
    try {
      const { favorito } = await apiPatch<{ favorito: boolean }>(
        `/mapa/recorridos/${id}/favorito`,
        {},
        token,
      );
      setRecorridos((prev) => prev.map((r) => (r.id === id ? { ...r, favorito } : r)));
      setSeleccionado((prev) => (prev && prev.id === id ? { ...prev, favorito } : prev));
    } catch {
      // silencioso: si falla, el ícono simplemente no cambia
    }
  }

  async function eliminarRecorrido(id: number) {
    if (!token) return;
    try {
      await apiDelete(`/mapa/recorridos/${id}`, token);
      setRecorridos((prev) => prev.filter((r) => r.id !== id));
      setSeleccionado(null);
      setAlturaVh(ALTURA_PEEK_VH);
    } catch (err) {
      // el usuario ve el botón seguir ahí y puede reintentar
      console.error(err instanceof ApiError ? err.message : err);
    }
  }

  function onDragStart(e: React.TouchEvent) {
    arrastreRef.current = { startY: e.touches[0].clientY, startAltura: alturaVh };
  }

  function onDragMove(e: React.TouchEvent) {
    if (!arrastreRef.current) return;
    const deltaVh =
      ((arrastreRef.current.startY - e.touches[0].clientY) / window.innerHeight) * 100;
    const nueva = Math.min(
      ALTURA_EXPANDIDA_VH,
      Math.max(30, arrastreRef.current.startAltura + deltaVh),
    );
    setAlturaVh(nueva);
  }

  function onDragEnd() {
    arrastreRef.current = null;
    setAlturaVh((actual) =>
      actual > (ALTURA_PEEK_VH + ALTURA_EXPANDIDA_VH) / 2 ? ALTURA_EXPANDIDA_VH : ALTURA_PEEK_VH,
    );
  }

  return (
    <>
      {toastMensaje && <Toast mensaje={toastMensaje} onDismiss={() => setToastMensaje(null)} />}

      {/* Velo oscuro sobre el mapa: se sigue viendo de fondo (a pedido del usuario),
          pero atenuado para no competir visualmente con el panel. Tocarlo cierra. */}
      <div className="fixed inset-0 z-40 bg-black/45" onClick={onClose} />

      <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center pointer-events-none">
        <div
          className="card pointer-events-auto flex w-full max-w-md flex-col gap-3 rounded-b-none p-4 shadow-2xl transition-[height] duration-150"
          style={{
            height: `${alturaVh}vh`,
            backgroundImage:
              "linear-gradient(to bottom, var(--velo-arriba, rgba(23,16,8,0.4)) 0%, var(--velo-medio, rgba(23,16,8,0.65)) 45%, var(--velo-abajo, rgba(23,16,8,0.88)) 100%), url(/fondo-mis-rutas.jpg)",
            // La clase ".card" define "background" con shorthand fuera de un @layer,
            // así que le gana en cascada a los utilitarios bg-cover/bg-no-repeat de
            // Tailwind (quedaba en background-size: auto, mostrando la foto sin
            // escalar). Por eso el tamaño va inline: es la única forma de que gane.
            backgroundSize: "cover",
            backgroundRepeat: "no-repeat",
            // Se usa la foto completa (ciudad, costanera, cielo, montaña) a
            // pedido del usuario, en vez del recorte apretado solo al patinador.
            // Con "cover", el ancho del panel siempre encaja exacto con el ancho
            // de la foto, así que el único recorte posible es en la parte de
            // arriba (cielo/nubes) — anclar abajo (100%) evita que se pierda
            // nada de la ciudad, la costanera ni el patinador con su estela.
            backgroundPosition: "50% 100%",
          }}
        >
        <div
          className="-mt-1 flex cursor-grab flex-col items-center gap-2 pt-1 active:cursor-grabbing"
          onTouchStart={onDragStart}
          onTouchMove={onDragMove}
          onTouchEnd={onDragEnd}
        >
          <span className="h-1 w-10 rounded-full bg-border" />
          <div className="flex w-full items-center justify-between">
            <h2 className="text-sm font-semibold text-text-accent">
              {seleccionado ? "" : `Mis rutas (${recorridos.length}/10)`}
            </h2>
            {seleccionado && (
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                aria-label="Volver a la lista"
                className="flex items-center gap-1 text-xs text-text-secondary"
              >
                <IconChevronLeft size={16} />
                Volver
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Cerrar" className="text-text-secondary">
              <IconX size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {seleccionado ? (
            <FichaRecorrido
              recorrido={seleccionado}
              abrirCompartirAlEntrar={porCompartir === seleccionado.id}
              tabCompartir={porCompartir === seleccionado.id ? tabCompartir : undefined}
              token={token}
              onToggleFavorito={() => alternarFavorito(seleccionado.id)}
              onEliminar={() => eliminarRecorrido(seleccionado.id)}
              onPublicado={() => setToastMensaje("Recorrido publicado")}
              estadoPublicacion={estadoPublicacionDe(seleccionado.id)}
              onPublicarRuta={() => setPublicando(seleccionado)}
              distanciaMaximaOtrosKm={recorridos
                .filter((r) => r.id !== seleccionado.id)
                .reduce((max, r) => Math.max(max, r.distanciaKm), 0)}
            />
          ) : (
            <>
              <div role="group" aria-label="Qué ver" className="mb-2 flex gap-1 rounded-full border border-border-accent bg-surface-1/80 p-0.5">
                {(
                  [
                    { valor: "recorridos", nombre: "Recorridos" },
                    { valor: "publicaciones", nombre: `Mis publicaciones ${mias ? `${mias.cupos.usados}/${mias.cupos.maximo}` : ""}` },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.valor}
                    type="button"
                    aria-pressed={vista === o.valor}
                    onClick={() => setVista(o.valor)}
                    className={`flex-1 rounded-full px-2 py-1.5 text-xs ${vista === o.valor ? "bg-surface-2 font-bold text-text-accent" : "text-text-primary"}`}
                  >
                    {o.nombre}
                  </button>
                ))}
              </div>

              {vista === "publicaciones" && token && (
                <MisPublicaciones datos={mias} token={token} onCambio={cargarMias} />
              )}

              {vista === "recorridos" && cargando && <p className="text-xs text-text-secondary">Cargando...</p>}

              {vista === "recorridos" && !cargando && recorridos.length === 0 && (
                <p className="text-xs text-text-secondary">
                  Todavía no tienes rutas guardadas. Activa &quot;Estoy en ruta&quot; y acepta
                  mapear tu recorrido para que aparezca aquí.
                </p>
              )}

              <ul className={`flex flex-col gap-2 ${vista === "recorridos" ? "" : "hidden"}`}>
                {recorridos.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center gap-2 rounded-app border border-border px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPorCompartir(null);
                        setSeleccionado(r);
                        setAlturaVh(ALTURA_EXPANDIDA_VH);
                      }}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      <VistaPreviaSvg puntos={r.puntos} />
                      <div className="flex flex-1 flex-col">
                        <span className="text-sm text-text-primary">
                          {new Date(r.createdAt).toLocaleDateString("es-CL")}
                        </span>
                        <NombreLugar
                          lat={r.puntos[0].lat}
                          lon={r.puntos[0].lon}
                          className="text-xs text-blue-text"
                        />
                        <span className="text-xs text-text-secondary">
                          {r.distanciaKm.toFixed(2)} km — {formatearDuracionSeg(r.duracionSeg)}
                        </span>
                      </div>
                    </button>
                    <BotonFavorito favorito={r.favorito} onClick={() => alternarFavorito(r.id)} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        </div>
      </div>

      {publicando && token && (
        <PublicarRuta
          recorrido={publicando}
          token={token}
          onCerrar={() => setPublicando(null)}
          onPublicada={() => {
            setPublicando(null);
            setSeleccionado(null);
            setVista("publicaciones");
            setToastMensaje("Enviada a revisión");
            void cargarMias();
          }}
        />
      )}
    </>
  );
}
