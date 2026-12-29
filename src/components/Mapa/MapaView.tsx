"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./atribucion.css";
import { IconMaximize, IconX, IconCurrentLocation, IconMap2, IconSatellite, IconCube3dSphere, IconRollerSkating, IconPlus, IconMinus, IconRouteOff } from "@tabler/icons-react";
import type { Mapa3DHandle } from "@/components/Mapa/Mapa3D";
import { type OtroMiembro, ContenidoPopupMiembro } from "@/components/Mapa/TarjetaMiembroMapa";
import { HTML_PUNTO_PARTIDA, htmlIconoAvatar, TAM_AVATAR } from "@/lib/iconosMapa";
import { useSession } from "@/context/SessionContext";
import { useEmergencias } from "@/context/EmergenciaContext";
import { apiPost, apiPut, apiGet, apiDelete, ApiError } from "@/lib/api";
import {
  distanciaTotalKm,
  distanciaHaversineKm,
  simplificarRutaParaDibujo,
  dividirEnTramosParaDibujo,
  type PuntoGps,
} from "@/lib/geo";
import type { Publicacion } from "@/lib/publicaciones";
import {
  combinarFechaHora,
  rodadaEnVentana,
  rodadaActivable,
  minutosHasta,
  puntoPartidaVisible,
} from "@/lib/rodadas";
import { ETIQUETA_MOTIVO, type EmergenciaActiva } from "@/lib/emergencias";
import { salaIndividual } from "@/lib/chat";
import { obtenerSocket } from "@/lib/socket";
import { obtenerPosicionActual, type PosicionSimple } from "@/lib/geolocacionNativa";
import {
  iniciarGrabacionGps,
  detenerGrabacionGpsConReconciliacion,
  hayGrabacionActiva,
  obtenerGrabacionActiva,
  registrarCallbackPosicion,
  limpiarDiagnosticoGps,
  obtenerDiagnosticoIniciarGrabacion,
  intentarRecuperarGrabacionActiva,
  hayRecuperacionEnCurso,
  type EstadoGrabacionGps,
} from "@/lib/grabacionGps";
import { marcarBackendConfirmada } from "@/lib/reconciliacionGps";
import { metaCruzada } from "@/lib/metasDistancia";
import {
  cerrarResumen,
  empezarGuardado,
  guardandoRecorrido,
  mostrarError,
  mostrarMeta,
  mostrarResumen,
  terminarGuardado,
  useFinRecorrido,
} from "@/lib/finRecorrido";
import { velocidadMaximaValidadaV2 } from "@/lib/velocidadMaximaValidadaV2";
import { obtenerResumenGpsV2ConDiagnosticoNativo } from "@/lib/gpsV2";
import { PatinadoresActivosPanel } from "@/components/Mapa/PatinadoresActivosPanel";
import { MisRutasPanel } from "@/components/Mapa/MisRutasPanel";
import { ControlDescanso } from "@/components/Mapa/ControlDescanso";
import { BotonRecorrido } from "@/components/Mapa/BotonRecorrido";
import { CintaAhorroEnergia, VentanaAhorroEnergia } from "@/components/Mapa/AvisoAhorroEnergia";
import { cancelarRevisionPrevia, conAvisoAhorro, revisarAhorroAntesDeGrabar } from "@/lib/ahorroEnergia";
import { suscribirseASegundoPlano } from "@/lib/segundoPlano";
import { PanelMapaAmpliado } from "@/components/Mapa/PanelMapaAmpliado";
import { descansosParaGuardar, reiniciarDescansos } from "@/lib/descanso";
import { ChatFlotante } from "@/components/Mapa/ChatFlotante";
import { MarcadorAnimado } from "@/components/Mapa/MarcadorAnimado";
import { agruparPatinadores } from "@/lib/agruparPatinadores";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { CapaRoller } from "@/components/Mapa/roller/CapaRoller";
import { AtribucionMapa } from "@/components/Mapa/AtribucionMapa";
import { MenuMapaRoller } from "@/components/Mapa/roller/MenuMapaRoller";
import { PanelRoller } from "@/components/Mapa/roller/PanelRoller";
import { CapaReportes } from "@/components/Mapa/reportes/CapaReportes";
import { CapaRutasComunidad } from "@/components/Mapa/rutas/CapaRutasComunidad";
import { PanelRutasComunidad } from "@/components/Mapa/rutas/PanelRutasComunidad";
import { useRutasComunidad } from "@/components/Mapa/rutas/useRutasComunidad";
import type { FiltroReportes } from "@/lib/reportes";
import type { Simbolo, VistaRoller } from "@/lib/mapaRoller/estilo";

const MAX_CARACTERES_RECONOCIMIENTO = 100;

// Centro por defecto: entre Puerto Montt y Puerto Varas (sección 1 del PDF).
const CENTRO_DEFECTO: [number, number] = [-41.4, -72.96];

// A nivel de módulo (no de estado de React) a propósito: SwipeNavigator
// desmonta y vuelve a montar esta pantalla al cambiar de pestaña, y con eso
// se perdía por completo hacia dónde el usuario había arrastrado el mapa a
// mano (ej. mirando patinadores en otra ciudad) — al volver al Mapa, la
// pantalla se recreaba desde cero y saltaba de nuevo a su propia ubicación,
// ignorando la exploración. Una variable de módulo sobrevive a ese
// desmontaje/remontaje (se reinicia solo con una recarga real de página).
let ultimaVistaMapa: { lat: number; lon: number; zoom: number } | null = null;
// Vista elegida en el Modo Roller: también sobrevive al cambio de pestaña.
let ultimaVistaRoller: VistaRoller = "vias";
// Capa elegida (Estándar, Satélite o Roller): también sobrevive al cambio de pestaña;
// sin esto el mapa volvía siempre a Estándar. El 3D no se recuerda: arranca en Estándar.
let ultimaCapaMapa: "estandar" | "satelite" | "roller" = "estandar";
let siguiendoAlRemontar = true;

// También a nivel de módulo, y por el mismo motivo: la última posición GPS
// real conocida del usuario (no la cámara — su ubicación de verdad), para
// mostrarla de inmediato al reingresar a Mapa en vez de arrancar siempre del
// centro por defecto mientras se espera una nueva respuesta del GPS.
// `exploracionManualActiva` marca que el usuario arrastró el mapa a mano
// (independiente de si hay un modo activo); mientras esté en `true`, ni el
// centrado inicial ni la actualización silenciosa en segundo plano deben
// moverle la cámara — solo "Centrar en mi ubicación" la apaga.
let ultimaPosicionConocida: { lat: number; lon: number } | null = null;
let exploracionManualActiva = false;

// GPS V2 (Opción A): la grabación GPS de "Patinando"/"Estoy en Ruta" en
// curso -- puntos, watcher real, timers de inactividad -- ya NO vive acá.
// Vivía como variable de módulo en este mismo archivo (grabacionActivaModulo)
// porque SwipeNavigator desmonta/remonta esta pantalla al cambiar de
// pestaña, pero el watcher real seguía atado al ciclo de vida de este
// componente y se apagaba igual. Ver frontend/src/lib/grabacionGps.ts, que
// ahora es el único dueño tanto del estado como del watcher -- este archivo
// pasa a ser consumidor (iniciarGrabacionGps/detenerGrabacionGps/
// obtenerGrabacionActiva/hayGrabacionActiva/registrarCallbackPosicion).

// Si la nueva posición del GPS difiere de la que ya se muestra en menos de
// esto, no vale la pena animar la cámara — sería ruido de precisión del GPS,
// no un movimiento real.
const UMBRAL_ACTUALIZACION_KM = 0.03;

// Piso de desplazamiento real (ver registrarMovimiento). La falta de movimiento
// ya no avisa ni cierra nada: el recorrido termina solo cuando el usuario lo
// decide (GPS-06).
const KM_MOVIMIENTO_SIGNIFICATIVO = 0.03; // ~30 metros

// Retomar el modo Exploración: un solo salto de GPS que supere el umbral no
// alcanza para asumir que el usuario "empezó a patinar" — en interiores, o con
// GPS aproximado (Wi-Fi/IP, como en un navegador de escritorio sin chip GPS),
// una lectura puntual puede superarlo estando completamente quieto. Se exige
// que el desplazamiento se sostenga por unos segundos antes de mover la
// cámara y sacar al usuario del modo Exploración.
const MS_MOVIMIENTO_SOSTENIDO_EXPLORACION = 6000;

// PRECISION_MAXIMA_PUNTO_GRABADO_M, PRECISION_INICIAL_MAXIMA_M y
// KMH_SALTO_SOSPECHOSO (filtro de ruido/rebote de la captura) ya NO viven
// acá -- se movieron tal cual, mismos valores y mismo criterio, a
// frontend/src/lib/grabacionGps.ts junto con registrarPuntoGrabado, que
// también se movió. Este archivo ya no decide qué punto se graba.

// Zoom usado para centrar el mapa automáticamente al activar un modo (más cercano
// que el zoom inicial de la sección 1 del PDF, pensado para ubicarte de un vistazo).
const ZOOM_CENTRADO_AUTOMATICO = 16;

// Mismo radio que RADIO_ASISTENCIA_KM en mapa.service.ts (backend) — ahí se usa
// para detectar rodadas cercanas y validar asistencia después de terminar; acá
// se usa para exigir estar cerca del punto ANTES de dejar activar "Estoy en
// Ruta" (no hay forma de compartir la constante entre front/back en este
// proyecto, ver criterio ya usado con HORAS_VIGENCIA_PATINANDO).
const RADIO_ASISTENCIA_KM = 2;

// Tope de rutas mapeadas en «Mis rutas». Debe coincidir con
// MAX_RECORRIDOS_GUARDADOS en backend/src/mapa/mapa.service.ts (mismo criterio
// de arriba: no hay forma de compartir la constante entre front y back).
const MAX_RUTAS_MAPEADAS = 10;

// Mismo patrón de tap-vs-hold que el botón central del bottom-nav.
const HOLD_MS_CENTRAR = 1500;

// Envío de la posición propia mientras hay movimiento real: antes de esto
// solo existía el heartbeat de 20s (más abajo), así que quien te veía en el
// mapa notaba tu posición con hasta 20s de retraso sin importar qué tan
// rápido te movieras. Con este umbral, mientras patinás de verdad, tu
// posición llega a los demás casi en el momento -- el heartbeat de 20s sigue
// existiendo tal cual, para el caso de quedarse quieto (acá nunca se
// dispara porque la distancia no cambia).
const INTERVALO_MIN_ENVIO_MS = 3000;
const DISTANCIA_MIN_ENVIO_KM = 0.01; // ~10m

// Capas de mapa disponibles (botón inferior izquierdo): estándar (OpenStreetMap,
// ya usado en el resto de la app) y satélite (Esri World Imagery, gratis y sin
// API key, igual que OpenStreetMap).
const CAPAS_MAPA = {
  estandar: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  satelite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
} as const;

// "3d" y "roller" no tienen url/attribution de tile raster (usan un estilo
// vectorial de MapLibre, ver Mapa3D.tsx y roller/CapaRoller.tsx) — solo
// "estandar"/"satelite" indexan CAPAS_MAPA.
type CapaMapa = keyof typeof CAPAS_MAPA | "3d" | "roller";

// Capa de referencia (transparente, solo calles/nombres/límites) que se superpone
// a la vista satélite para no perder la orientación — mismo servicio gratuito de
// Esri, sin API key, pensado justo para combinarse con World_Imagery.
const CAPA_ETIQUETAS_SATELITE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";

// Cargado solo al tocar "3D" por primera vez (no en cada apertura del Mapa):
// maplibre-gl pesa varios cientos de KB y no tiene sentido bajarlo si nadie
// usa ese modo. Mismo patrón de dynamic(ssr:false) que ya usa
// app/(app)/mapa/page.tsx para este propio MapaView.
const Mapa3D = dynamic(() => import("@/components/Mapa/Mapa3D").then((m) => m.Mapa3D), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 z-[900] flex items-center justify-center bg-page-bg">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-fill-primary" />
    </div>
  ),
});

// MapLibre 6 (Modo Roller) necesita WebGL2.
function soportaWebGL2(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

// Chequeo liviano (sin importar maplibre-gl) para decidir si se ofrece la
// opción "3D" en el selector de capas.
function soportaWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

type Modo = "patinando" | "ruta" | null;

interface RodadaCercana {
  id: number;
  titulo: string;
  hora: string | null;
  distanciaKm: number;
}

// Texto de la burbuja de estado cuando el miembro tiene una emergencia SOS
// activa -- reemplaza al estado personal normal (mismo criterio en las 3
// ramas: propio avatar, avatar de otros, y el pin de respaldo más abajo).
function textoEstadoEmergencia(e: EmergenciaActiva) {
  return `🚨 ${ETIQUETA_MOTIVO[e.motivo as keyof typeof ETIQUETA_MOTIVO] ?? e.motivo}`;
}

// Punto de partida de una rodada/evento (mismo dorado que el selector de mapa
// del Admin), visible en el Mapa solo para quien respondió "Voy"/"Tal vez",
// desde 30 min antes hasta la hora exacta de inicio.
const iconoPuntoPartida = L.divIcon({
  className: "",
  html: HTML_PUNTO_PARTIDA,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

// Avatar circular (foto o inicial) con burbuja de estado opcional y un borde con
// brillo (glow) según el modo del miembro, para verse en el mapa mientras
// comparte su ubicación. El HTML en sí (compartido con el modo 3D) vive en
// @/lib/iconosMapa -- acá solo se envuelve en un L.divIcon.
function crearIconoAvatar(args: {
  fotoUrl: string | null;
  nombre: string;
  estado?: string | null;
  modo: string;
  masPersonas?: number;
  emergencia?: boolean;
}) {
  return L.divIcon({
    className: "",
    html: htmlIconoAvatar(args),
    iconSize: [TAM_AVATAR, TAM_AVATAR],
    iconAnchor: [TAM_AVATAR / 2, TAM_AVATAR / 2],
  });
}

// Tarjeta emergente al tocar la foto de otro patinador en el mapa: el
// formulario de reconocimiento se abre en un modal aparte (no dentro de este
// Popup de Leaflet) — un Popup se puede cerrar solo por gestos del mapa (clic
// fuera, reposicionamiento al abrirse el teclado en el celular, etc.), lo que
// hacía que el formulario desapareciera a mitad de escribir/enviar.
function PopupOtroMiembro({
  miembro,
  onAbrirChat,
  onAbrirReconocimiento,
  onAbrirPerfil,
}: {
  miembro: OtroMiembro;
  onAbrirChat: (miembro: OtroMiembro) => void;
  onAbrirReconocimiento: (miembro: OtroMiembro) => void;
  onAbrirPerfil: (miembro: OtroMiembro) => void;
}) {
  const map = useMap();

  function manejarAbrirChat(m: OtroMiembro) {
    map.closePopup();
    onAbrirChat(m);
  }

  function manejarAbrirReconocimiento(m: OtroMiembro) {
    map.closePopup();
    onAbrirReconocimiento(m);
  }

  function manejarAbrirPerfil(m: OtroMiembro) {
    map.closePopup();
    onAbrirPerfil(m);
  }

  return (
    <ContenidoPopupMiembro
      miembro={miembro}
      onAbrirChat={manejarAbrirChat}
      onAbrirReconocimiento={manejarAbrirReconocimiento}
      onAbrirPerfil={manejarAbrirPerfil}
      cola
    />
  );
}

// Avisa el zoom del mapa: de él depende quiénes se ven encimados.
function ZoomDelMapa({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  useEffect(() => onZoom(map.getZoom()), [map, onZoom]);
  return null;
}

// Fila dentro de la lista de un cluster (mismo contenido que PopupOtroMiembro,
// sin `useMap()` — este modal vive fuera del <MapContainer>, no dentro de él).
function FilaMiembroCluster({
  miembro,
  onAbrirChat,
  onAbrirReconocimiento,
  onAbrirPerfil,
}: {
  miembro: OtroMiembro;
  onAbrirChat: (miembro: OtroMiembro) => void;
  onAbrirReconocimiento: (miembro: OtroMiembro) => void;
  onAbrirPerfil: (miembro: OtroMiembro) => void;
}) {
  return (
    <ContenidoPopupMiembro
      miembro={miembro}
      onAbrirChat={onAbrirChat}
      onAbrirReconocimiento={onAbrirReconocimiento}
      onAbrirPerfil={onAbrirPerfil}
      fondo="bg-surface-2"
    />
  );
}

export function MapaView() {
  const router = useRouter();
  const { sesion } = useSession();
  const token = sesion?.token ?? null;

  // Deep-link desde la campana ("tu rodada empieza pronto"): /mapa?lat=..&lon=..
  // centra la cámara ahí (ver `centro`/`zoomInicial` más abajo para el primer
  // ingreso, y el efecto de flyTo más abajo para cuando ya se estaba en el
  // mapa y se vuelve a tocar el aviso). `t` es un valor que cambia en cada
  // toque de la campana (ver AppHeader.tsx) — sin él, tocar el mismo aviso
  // dos veces seguidas no volvía a centrar la cámara, porque la URL quedaba
  // exactamente igual a la anterior (mismo lat/lon) y no había nada que
  // detectar como "cambio".
  const searchParams = useSearchParams();
  const latQueryRaw = searchParams.get("lat");
  const lonQueryRaw = searchParams.get("lon");
  const tQuery = searchParams.get("t");
  const latQuery = latQueryRaw !== null ? Number(latQueryRaw) : null;
  const lonQuery = lonQueryRaw !== null ? Number(lonQueryRaw) : null;
  const puntoQueryValido =
    latQuery !== null && lonQuery !== null && !Number.isNaN(latQuery) && !Number.isNaN(lonQuery);
  const puntoQueryCentradoRef = useRef<string | null>(null);

  const [posicion, setPosicion] = useState<{ lat: number; lon: number } | null>(null);
  // Solo true en el montaje realmente inicial de toda la sesión (sin vista de
  // cámara ni posición conocida todavía) — cubre el mapa hasta tener la
  // primera respuesta real del GPS, para no mostrar nunca el centro por
  // defecto (ver el efecto de centrado inicial más abajo).
  const [buscandoUbicacionInicial, setBuscandoUbicacionInicial] = useState(
    () => !ultimaVistaMapa && !ultimaPosicionConocida,
  );
  const [errorGeo, setErrorGeo] = useState("");
  // Mientras se pide el GPS para validar cercanía al punto de la rodada
  // antes de activar "Estoy en Ruta" (ver unirseARodadaActiva).
  const [verificandoCercaniaRodada, setVerificandoCercaniaRodada] = useState(false);
  const [otros, setOtros] = useState<OtroMiembro[]>([]);
  const [modo, setModo] = useState<Modo>(null);
  // "Patinar sin mapear": la grabación (grabandoRef) queda en true para
  // cualquier modo activo, mapeado o no (ver activarModo) — `mapeado` es lo
  // único que decide si el trazado se dibuja en vivo y si el detalle se
  // muestra después en Mis Rutas/Perfil.
  const [mapeado, setMapeado] = useState(false);
  const mapeadoRef = useRef(false);
  const [puntosGrabados, setPuntosGrabados] = useState<PuntoGps[]>([]);
  // Antes solo se calculaba la distancia una vez, al finalizar (ver
  // finalizarModo) -- no había forma de saber "cuánto llevo" a mitad de un
  // recorrido sin cortarlo. Se recalcula acá en cada punto nuevo (mismos
  // puntosGrabados que ya se usan para dibujar la línea) para mostrarlo en
  // vivo mientras el modo sigue activo.
  const distanciaActualKm = useMemo(() => distanciaTotalKm(puntosGrabados), [puntosGrabados]);
  // Comparte el mismo polling/estado que el candado de navegación y el
  // banner global (ver EmergenciaContext) -- antes el mapa pedía
  // /emergencias/activas por su cuenta cada 15s, así que activar/cancelar
  // una emergencia tardaba hasta 15s en reflejarse acá en vez de al
  // instante (el refrescar() que dispara SosButton no lo tocaba).
  const { activas: emergenciasActivas } = useEmergencias();
  const [mensaje, setMensaje] = useState("");
  const [limiteRutasAlcanzado, setLimiteRutasAlcanzado] = useState(false);
  const [rodadaActiva, setRodadaActiva] = useState<Publicacion | null>(null);
  const [candidatasRodada, setCandidatasRodada] = useState<RodadaCercana[]>([]);
  const [puntosPartida, setPuntosPartida] = useState<
    { id: number; tipo: string; titulo: string; lat: number; lon: number }[]
  >([]);

  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const [capaMapa, setCapaMapa] = useState<CapaMapa>(ultimaCapaMapa);
  const [mostrarSelectorCapa, setMostrarSelectorCapa] = useState(false);
  const [centroPara3D, setCentroPara3D] = useState<{ lat: number; lon: number; zoom: number } | null>(
    null,
  );
  const [soportaWebGL3D] = useState(soportaWebGL);
  const [soportaRoller] = useState(soportaWebGL2);
  const [vistaRoller, setVistaRoller] = useState<VistaRoller>(ultimaVistaRoller);
  const [ocultasRoller, setOcultasRoller] = useState<ReadonlySet<Simbolo>>(() => new Set());
  const [filtroReportes, setFiltroReportes] = useState<FiltroReportes>("todo");
  // Botón ☰ del Modo Roller: tarjeta abierta, hoja de leyenda y hoja de filtros de rutas.
  const [menuRoller, setMenuRoller] = useState(false);
  const [leyendaRoller, setLeyendaRoller] = useState(false);
  const [filtrandoRutas, setFiltrandoRutas] = useState(false);
  const rutasComunidad = useRutasComunidad(token);
  // Lo lee el callback de posición, que no ve el estado actualizado.
  const rollerActivoRef = useRef(false);
  const mapa3DRef = useRef<Mapa3DHandle | null>(null);

  const [miFotoUrl, setMiFotoUrl] = useState<string | null>(null);
  const [miEstadoTexto, setMiEstadoTexto] = useState<string | null>(null);
  const [mostrarEditorEstado, setMostrarEditorEstado] = useState(false);
  const [textoEstadoForm, setTextoEstadoForm] = useState("");
  const noAutofillEstado = useNoAutofill();
  const [guardandoEstado, setGuardandoEstado] = useState(false);

  const [mostrarPreguntaMapeo, setMostrarPreguntaMapeo] = useState(false);
  // Cuántas rutas mapeadas hay en «Mis rutas» (tope: MAX_RUTAS_MAPEADAS). Se
  // consulta solo mientras está abierta la pregunta «¿Quieres mapear tu ruta?»
  // para avisar ahí, antes de patinar, si el cupo está lleno o casi lleno.
  const [rutasMapeadas, setRutasMapeadas] = useState<number | null>(null);
  const [mostrarMisRutas, setMostrarMisRutas] = useState(false);
  // Los avisos de fin de recorrido viven fuera de esta pantalla (ver lib/finRecorrido).
  const { guardando } = useFinRecorrido();
  const montadoRef = useRef(true);
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);
  const [chatFlotante, setChatFlotante] = useState<{
    sala: string;
    nombre: string;
    fotoUrl: string | null;
  } | null>(null);
  const [reconocerA, setReconocerA] = useState<OtroMiembro | null>(null);
  const [clusterAbierto, setClusterAbierto] = useState<OtroMiembro[] | null>(null);
  const [textoReconocimiento, setTextoReconocimiento] = useState("");
  const noAutofillReconocimiento = useNoAutofill();
  const [enviandoReconocimiento, setEnviandoReconocimiento] = useState(false);
  const [reconocimientoEnviado, setReconocimientoEnviado] = useState(false);

  const posicionRef = useRef<{ lat: number; lon: number } | null>(null);
  const grabandoRef = useRef(false);
  const inicioGrabacionRef = useRef<number>(0);
  const mapRef = useRef<L.Map | null>(null);

  // Emergencias SOS activas ahora mismo, por miembroId -- se usa para hacer
  // parpadear en rojo el avatar de ese miembro (si se lo ve en el mapa) y
  // mostrar el motivo en vez del estado normal.
  const emergenciaPorMiembro = useMemo(
    () => new Map(emergenciasActivas.map((e) => [e.miembroId, e])),
    [emergenciasActivas],
  );
  const [zoomMapa, setZoomMapa] = useState<number | undefined>(undefined);
  // Quien tiene un SOS activo nunca queda dentro de un grupo. La vista 3D sigue
  // juntando solo a los que están en el mismo punto.
  const gruposOtros = useMemo(
    () =>
      capaMapa === "3d"
        ? agruparPatinadores(otros)
        : agruparPatinadores(otros, zoomMapa, (id) => emergenciaPorMiembro.has(id)),
    [otros, zoomMapa, capaMapa, emergenciaPorMiembro],
  );

  // Espejos en refs de estado/token, para poder leerlos desde callbacks de
  // geolocalización y temporizadores de larga duración sin closures obsoletas.
  const modoRef = useRef<Modo>(null);
  // Espejo local de estadoActivo.puntos (grabacionGps.ts) para renderizar --
  // la aceptación/rechazo de cada punto (incluido el filtro de "salto
  // sospechoso" que antes retenía un puntoPendienteConfirmarRef acá) ya no
  // ocurre en este archivo, ver grabacionGps.ts.
  const puntosGrabadosRef = useRef<PuntoGps[]>([]);
  const tokenRef = useRef<string | null>(null);
  const necesitaEnvioInicialRef = useRef(false);
  // Envío de la posición propia mientras hay movimiento real (ver comentario
  // junto a INTERVALO_MIN_ENVIO_MS más abajo) -- independiente del heartbeat
  // de 20s que ya existe (ese solo evita que expire UbicacionActiva).
  const ultimoEnvioEnRef = useRef(0);
  const ultimaPosEnviadaRef = useRef<{ lat: number; lon: number } | null>(null);
  const ultimaPosSignificativaRef = useRef<PuntoGps | null>(null);
  const necesitaCentrarInicialRef = useRef(false);
  // Marca desde cuándo viene un desplazamiento sostenido, para retomar el
  // seguimiento del mapa tras el modo Exploración (ver registrarMovimiento).
  const inicioDesplazamientoExploracionRef = useRef<number | null>(null);
  // Rodadas cercanas (asistencia confirmada): al activar "Estoy en Ruta" se
  // revisa una sola vez, con el primer fix GPS, si hay alguna rodada donde el
  // usuario marcó "Voy" dentro de la ventana horaria y radio de 2 km (ver
  // GET /mapa/rodadas-cercanas). rodadaUnidaIdRef guarda a cuál se unió, si
  // eligió alguna, para mandarla junto con el recorrido al finalizar.
  const necesitaRevisarRodadaRef = useRef(false);
  const rodadaUnidaIdRef = useRef<number | null>(null);
  const holdCentrarTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdCentrarActivadoRef = useRef(false);
  const restauroModoRef = useRef(false);
  // Modo seguimiento: mientras esté activo, el mapa se recentra solo con cada
  // posición nueva del GPS (como la navegación de Google Maps). Se desactiva
  // apenas el usuario arrastra el mapa a mano (evento "dragstart", que Leaflet
  // solo dispara ante gestos del usuario, nunca ante un panTo/flyTo programático)
  // y se reactiva al tocar "Centrar en mi ubicación".
  const siguiendoRef = useRef(false);

  // Un flyTo/setView propio con un zoom distinto al actual también dispara
  // "zoomstart" (Leaflet lo hace desde adentro de flyTo/setView mismos, de
  // forma síncrona, sin distinguir si el cambio de zoom vino de un gesto o
  // de código) -- ver el listener de "zoomstart" más abajo, agregado para
  // cubrir el pellizco (pinch) que no dispara "dragstart". Sin esto, un
  // flyTo propio a un zoom fijo (ej. al centrar automáticamente al arrancar
  // "Patinando") se auto-cancelaría al toque: dispara zoomstart, que apaga
  // el seguimiento que la misma línea siguiente acababa de prender.
  const moviendoCamaraProgramaticamenteRef = useRef(false);
  function moverCamaraProgramaticamente(fn: () => void) {
    moviendoCamaraProgramaticamenteRef.current = true;
    fn();
    moviendoCamaraProgramaticamenteRef.current = false;
  }

  // Mantiene en sincronía el ref local (para leer dentro de callbacks de
  // este montaje) y la variable de módulo (para que el próximo montaje, tras
  // un cambio de pestaña, sepa si debe volver a seguirte o respetar que
  // estabas explorando el mapa a mano).
  function marcarSiguiendo(valor: boolean) {
    siguiendoRef.current = valor;
    siguiendoAlRemontar = valor;
  }

  useEffect(() => {
    modoRef.current = modo;
  }, [modo]);
  useEffect(() => {
    puntosGrabadosRef.current = puntosGrabados;
  }, [puntosGrabados]);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Mi foto y estado (para mostrarme en el mapa apenas comparta ubicación).
  useEffect(() => {
    if (!token) return;
    apiGet<{ fotoUrl: string | null; estado: { texto: string } | null }>("/perfil/mio", token)
      .then((p) => {
        setMiFotoUrl(p.fotoUrl);
        setMiEstadoTexto(p.estado?.texto ?? null);
      })
      .catch(() => {});
  }, [token]);

  function registrarMovimiento(punto: { lat: number; lon: number }, precisionM: number) {
    const anterior = ultimaPosSignificativaRef.current;
    const ahora: PuntoGps = { ...punto, timestamp: Date.now() };
    if (!anterior) {
      ultimaPosSignificativaRef.current = ahora;
      return;
    }
    const distanciaKm = distanciaHaversineKm(anterior, ahora);
    // El GPS de un teléfono puede "saltar" varias decenas de metros entre dos
    // lecturas aunque la persona esté completamente quieta (ubicación por
    // red/Wi-Fi, rebotes entre edificios, primeros fixes al activar el modo).
    // Sin este piso dinámico, ese ruido se confundía con "empezó a moverse de
    // verdad" y sacaba al usuario del modo Exploración apenas soltaba el dedo
    // del mapa — exactamente el reporte de que el mapa "siempre" se recentraba.
    // Se exige superar no solo KM_MOVIMIENTO_SIGNIFICATIVO sino también un
    // múltiplo de la precisión que el propio GPS reportó en esa lectura.
    const umbralKm = Math.max(KM_MOVIMIENTO_SIGNIFICATIVO, (precisionM * 1.5) / 1000);
    if (distanciaKm >= umbralKm) {
      ultimaPosSignificativaRef.current = ahora;
      // Modo "Exploración": si el usuario arrastró el mapa a mano (seguimiento
      // apagado) y recién ahora se detecta que empezó a desplazarse de verdad
      // (no solo el ruido normal del GPS), se retoma el seguimiento solo — pero
      // recién cuando ese desplazamiento se sostiene por
      // MS_MOVIMIENTO_SOSTENIDO_EXPLORACION, no ante la primera lectura que
      // supera el umbral (ver constante arriba).
      if (!siguiendoRef.current && mapRef.current) {
        if (inicioDesplazamientoExploracionRef.current === null) {
          inicioDesplazamientoExploracionRef.current = Date.now();
        } else if (
          Date.now() - inicioDesplazamientoExploracionRef.current >=
          MS_MOVIMIENTO_SOSTENIDO_EXPLORACION
        ) {
          moverCamaraProgramaticamente(() =>
            mapRef.current!.flyTo([punto.lat, punto.lon], mapRef.current!.getZoom()),
          );
          marcarSiguiendo(true);
          inicioDesplazamientoExploracionRef.current = null;
        }
      }
    } else {
      // La lectura no superó el umbral: si venía acumulando tiempo sostenido,
      // era ruido puntual del GPS, no un desplazamiento real. Se reinicia.
      inicioDesplazamientoExploracionRef.current = null;
    }
  }

  // registrarPuntoGrabado (filtro de "salto sospechoso" con retención/
  // confirmación) ya NO vive acá -- se movió tal cual a
  // frontend/src/lib/grabacionGps.ts, junto con el estado de puntos que
  // antes vivía en puntosGrabadosRef/grabacionActivaModulo.

  // Centrado por GPS (sin modo activo): cada vez que se monta esta pantalla
  // (primer ingreso, o al volver tras cambiar de pestaña) se pide la
  // posición real en segundo plano (getCurrentPosition, no watchPosition) y,
  // si difiere de lo que ya se ve, la cámara se desliza suavemente hasta
  // ahí — nunca hay un salto al centro por defecto ni una foto vieja
  // congelada: `centro`/`zoomInicial` (más abajo) ya arrancan mostrando
  // `ultimaVistaMapa` o `ultimaPosicionConocida` si existen, así que esta
  // consulta solo confirma/corrige, no es la única fuente de la vista
  // inicial. Nunca llama a /mapa/patinando ni guarda nada en el backend:
  // solo mueve la cámara local, así que no hace visible al usuario para
  // nadie más (eso solo pasa al activar un modo). Se aborta si hay un modo
  // activo o si el usuario está explorando el mapa a mano
  // (`exploracionManualActiva`), para no pelearle la cámara.
  useEffect(() => {
    if (modoRef.current || exploracionManualActiva) {
      setBuscandoUbicacionInicial(false);
      return;
    }
    let cancelado = false;
    obtenerPosicionActual({ timeout: 8000, enableHighAccuracy: true })
      .then((pos) => {
        if (cancelado) return;
        const nueva = { lat: pos.lat, lon: pos.lon };
        const esPrimeraDeEstaSesion = !ultimaPosicionConocida;
        ultimaPosicionConocida = nueva;
        setBuscandoUbicacionInicial(false);
        if (modoRef.current || exploracionManualActiva || !mapRef.current) return;

        if (esPrimeraDeEstaSesion) {
          // Todavía no había nada visible (mapa cubierto por el indicador de
          // carga) — se ubica directo, sin animación, no hay nada de qué
          // "deslizarse" y ya se está ocultando el indicador en este mismo
          // instante.
          moverCamaraProgramaticamente(() =>
            mapRef.current!.setView([nueva.lat, nueva.lon], ZOOM_CENTRADO_AUTOMATICO),
          );
          return;
        }

        const actual = mapRef.current.getCenter();
        const distanciaKm = distanciaHaversineKm(
          { lat: actual.lat, lon: actual.lng, timestamp: 0 },
          { lat: nueva.lat, lon: nueva.lon, timestamp: 0 },
        );
        if (distanciaKm > UMBRAL_ACTUALIZACION_KM) {
          moverCamaraProgramaticamente(() =>
            mapRef.current!.flyTo([nueva.lat, nueva.lon], mapRef.current!.getZoom()),
          );
        }
      })
      .catch(() => {
        // sin permiso o sin señal: se deja de mostrar el indicador de carga
        // (si estaba) y el mapa se queda donde ya estaba (última vista
        // conocida o, si es la sesión recién empezando, el centro por defecto).
        if (!cancelado) setBuscandoUbicacionInicial(false);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  // Restauración desde grabacionGps -- cubre DOS casos con el mismo bloque
  // de estado (ver restaurarDesdeGrabacionActiva más abajo):
  //   (a) "MapaView se remontó pero el watcher real seguía corriendo"
  //       (cambio de pestaña, no una recarga real de página) -- síncrono,
  //       vía hayGrabacionActiva()/obtenerGrabacionActiva().
  //   (b) FASE 4.2B -- recarga/reapertura REAL del proceso (module state
  //       vacío): intentarRecuperarGrabacionActiva() consulta el estado
  //       nativo (getEstadoGrabacionNativa/getSesionesPendientes),
  //       clasifica, y si hay una sesión ACTIVA_NATIVA la reattacha y
  //       reconstruye grabacionActiva -- recién ENTONCES este efecto
  //       vuelve a leer obtenerGrabacionActiva() y restaura el estado de
  //       React. Ver auditoría del punto de entrada (grabacionGps.ts): esta
  //       llamada debe iniciarse ANTES que el polling de
  //       /mapa/patinando-ahora (más abajo) pueda disparar setModo() --
  //       aunque ese polling le gane la carrera, el guard síncrono
  //       (arranqueEnCurso, reutilizado por intentarRecuperarGrabacionActiva)
  //       impide que un iniciarGrabacionGps() concurrente cree un watcher
  //       duplicado (defensa en profundidad, ver grabacionGps.ts).
  useEffect(() => {
    function restaurarDesdeGrabacionActiva(estado: EstadoGrabacionGps) {
      setModo(estado.modo);
      setPuntosGrabados(estado.puntos);
      puntosGrabadosRef.current = estado.puntos;
      inicioGrabacionRef.current = estado.inicioGrabacion;
      grabandoRef.current = true;
      mapeadoRef.current = estado.mapeado;
      setMapeado(estado.mapeado);
      rodadaUnidaIdRef.current = estado.rodadaUnidaId;
      // Evita que el camino de /mapa/patinando-ahora (más abajo) repita
      // esta restauración -- ya comparte el mismo guard (restauroModoRef).
      restauroModoRef.current = true;
    }

    // El recorrido anterior se sigue guardando: no hay nada que restaurar.
    if (guardandoRecorrido()) return;

    if (hayGrabacionActiva() && !modoRef.current) {
      const estado = obtenerGrabacionActiva();
      if (estado) {
        restaurarDesdeGrabacionActiva(estado);
        console.log("[MapaView] remontado — watcher reutilizado");
      }
      return;
    }

    // FASE 4.2B -- sin nada que restaurar a nivel de módulo (recarga real
    // de proceso, no solo cambio de pestaña). NO se llama
    // iniciarGrabacionGps acá -- solo se intenta la recuperación nativa;
    // si termina en una sesión ACTIVA_NATIVA reattachada, se refleja recién
    // acá, después del await.
    let cancelado = false;
    intentarRecuperarGrabacionActiva().then(() => {
      if (cancelado || modoRef.current || guardandoRecorrido()) return;
      const estado = obtenerGrabacionActiva();
      if (estado) {
        restaurarDesdeGrabacionActiva(estado);
        console.log("[MapaView] sesión ACTIVA_NATIVA recuperada tras reapertura");
      }
    });
    return () => {
      cancelado = true;
    };
  }, []);

  // GPS: solo se activa mientras haya un modo seleccionado (privacidad primero).
  // Al desactivar un modo, la posición se borra de inmediato. El watcher REAL
  // (iniciarSeguimientoUbicacion) ya no vive en este efecto -- vive en
  // grabacionGps.ts, dueño único, y sigue corriendo aunque este componente se
  // desmonte (ver su comentario). Este efecto solo: (a) le pide al módulo que
  // haya un watcher activo (iniciarGrabacionGps es idempotente -- si ya había
  // uno corriendo de un montaje anterior, no crea otro) y (b) se suscribe a
  // recibir las posiciones mientras esta pantalla esté montada.
  useEffect(() => {
    if (!modo) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPosicion(null);
      posicionRef.current = null;
      ultimoEnvioEnRef.current = 0;
      ultimaPosEnviadaRef.current = null;
      marcarSiguiendo(false);
      return;
    }

    cancelarRevisionPrevia();
    iniciarGrabacionGps(modo, mapeadoRef.current, () =>
      setErrorGeo("No se pudo obtener tu ubicación (revisa los permisos)."),
    );

    const manejarPosicion = (pos: PosicionSimple) => {
      const punto = { lat: pos.lat, lon: pos.lon };
      posicionRef.current = punto;
      setPosicion(punto);
      ultimaPosicionConocida = punto;
      setErrorGeo("");
      registrarMovimiento(punto, pos.accuracy);

      // La aceptación/rechazo del punto (accuracy, ruido, salto sospechoso)
      // ya ocurrió dentro de grabacionGps.ts antes de llegar acá -- esto solo
      // refleja en la UI los puntos ya confirmados, si cambiaron.
      const estadoActual = obtenerGrabacionActiva();
      if (estadoActual && estadoActual.puntos !== puntosGrabadosRef.current) {
        puntosGrabadosRef.current = estadoActual.puntos;
        setPuntosGrabados(estadoActual.puntos);
      }

      if (necesitaEnvioInicialRef.current && tokenRef.current) {
        necesitaEnvioInicialRef.current = false;
        apiPost("/mapa/patinando", { ...punto, modo: modoRef.current }, tokenRef.current).catch(() => {});
        ultimoEnvioEnRef.current = Date.now();
        ultimaPosEnviadaRef.current = punto;
      } else if (tokenRef.current) {
        // Ver INTERVALO_MIN_ENVIO_MS/DISTANCIA_MIN_ENVIO_KM más arriba: esto
        // es lo que baja la latencia real de "los demás me ven moverme" --
        // el heartbeat de 20s de abajo sigue existiendo aparte, sin tocar.
        const ahora = Date.now();
        const pasoTiempoMinimo = ahora - ultimoEnvioEnRef.current >= INTERVALO_MIN_ENVIO_MS;
        const distanciaKm = ultimaPosEnviadaRef.current
          ? distanciaHaversineKm(
              { ...ultimaPosEnviadaRef.current, timestamp: 0 },
              { ...punto, timestamp: 0 },
            )
          : Infinity;
        if (pasoTiempoMinimo && distanciaKm >= DISTANCIA_MIN_ENVIO_KM) {
          ultimoEnvioEnRef.current = ahora;
          ultimaPosEnviadaRef.current = punto;
          apiPost("/mapa/patinando", { ...punto, modo: modoRef.current }, tokenRef.current).catch(() => {});
        }
      }

      if (necesitaRevisarRodadaRef.current && tokenRef.current) {
        necesitaRevisarRodadaRef.current = false;
        apiGet<RodadaCercana[]>(
          `/mapa/rodadas-cercanas?lat=${punto.lat}&lon=${punto.lon}`,
          tokenRef.current,
        )
          .then((candidatas) => {
            if (candidatas.length > 0) setCandidatasRodada(candidatas);
          })
          .catch(() => {});
      }

      if (necesitaCentrarInicialRef.current && mapRef.current) {
        necesitaCentrarInicialRef.current = false;
        // El primer fix real del GPS (sobre todo en frío, con el plugin
        // nativo en segundo plano) puede tardar bastante en llegar --
        // varios segundos, a veces más de 20. Si en ese lapso el usuario
        // ya agarró el mapa a mano para explorar (arrastre o pellizco,
        // ver exploracionManualActiva), este centrado automático no debe
        // pelearle la cámara: sin este chequeo, apenas llegaba ese primer
        // fix se descartaba de golpe cualquier exploración manual ya en
        // curso, aunque el usuario llevara rato mirando otra parte del
        // mapa tranquilo (reporte real: "al querer navegar por el mapa,
        // vuelve a mi avatar activado").
        if (!exploracionManualActiva) {
          moverCamaraProgramaticamente(() =>
            mapRef.current!.flyTo([punto.lat, punto.lon], ZOOM_CENTRADO_AUTOMATICO),
          );
          marcarSiguiendo(true);
        }
      } else if (siguiendoRef.current && mapRef.current) {
        // Modo seguimiento: recentra el mapa en cada posición nueva, como en
        // la navegación de Google Maps, mientras el usuario no lo haya
        // desactivado arrastrando el mapa a mano.
        // En Modo Roller sin animación: redibujar el mapa vectorial en cada
        // cuadro del desplazamiento gasta mucha más batería.
        mapRef.current.panTo([punto.lat, punto.lon], rollerActivoRef.current ? { animate: false } : undefined);
      }
    };

    registrarCallbackPosicion(manejarPosicion);
    console.log("[MapaView] watcher (re)conectado");

    return () => {
      // Desconecta ESTA pantalla de las posiciones -- nunca apaga el watcher
      // real (eso solo pasa en detenerGrabacionGps, desde finalizarModo). Si
      // esto corre porque el modo pasó a null (fin real de la ruta), el
      // watcher ya se apagó antes, acá; si corre por un desmontaje de
      // pantalla con la grabación todavía activa, el watcher sigue vivo.
      registrarCallbackPosicion(null);
      console.log("[MapaView] desmontado — watcher continúa");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);

  // Sin una ruta en curso, averigua si el celular tiene el ahorro de energía
  // activado, para avisar apenas se empiece a grabar (ver lib/ahorroEnergia.ts).
  const avisaAhorro = conAvisoAhorro(sesion?.rol);
  useEffect(() => {
    if (modo || guardando || !avisaAhorro) return;
    void revisarAhorroAntesDeGrabar();
    return suscribirseASegundoPlano((oculta) => {
      if (!oculta) void revisarAhorroAntesDeGrabar();
    });
  }, [modo, guardando, avisaAhorro]);

  // Ver quién más está patinando ahora (polling cada 15s).
  useEffect(() => {
    if (!token) return;

    async function cargarOtros() {
      try {
        const lista = await apiGet<OtroMiembro[]>("/mapa/patinando-ahora", token);
        setOtros(lista.filter((m) => m.miembroId !== sesion?.id));

        // Cada vez que se cambia de pestaña, SwipeNavigator desmonta y vuelve
        // a montar esta pantalla (misma ruta = mismo componente, pero el
        // estado local de React se pierde). Sin esto, "modo"/"posicion"
        // volvían a null y mi propio avatar desaparecía del mapa aunque el
        // backend todavía me tuviera como activo — se restaura una sola vez
        // por montaje a partir de mi propio registro en esta misma lista.
        if (!restauroModoRef.current && !guardandoRecorrido()) {
          restauroModoRef.current = true;
          const mia = lista.find((m) => m.miembroId === sesion?.id);
          if (mia && !modoRef.current) {
            setModo(mia.modo as Modo);
            setPosicion({ lat: mia.lat, lon: mia.lon });
            posicionRef.current = { lat: mia.lat, lon: mia.lon };
            ultimaPosicionConocida = { lat: mia.lat, lon: mia.lon };
            siguiendoRef.current = siguiendoAlRemontar;
            // Solo recentra si el usuario estaba en modo seguimiento antes de
            // cambiar de pestaña. Si estaba explorando el mapa a mano (ej.
            // mirando patinadores en otra ciudad), `ultimaVistaMapa` ya deja el
            // mapa recién creado justo donde lo había dejado (ver `centro` más
            // abajo) — forzar el centrado acá lo habría ignorado por completo.
            if (siguiendoAlRemontar) {
              moverCamaraProgramaticamente(() =>
                mapRef.current?.setView([mia.lat, mia.lon], ZOOM_CENTRADO_AUTOMATICO),
              );
            }

            // Respaldo para una recarga REAL de página -- el caso de "solo
            // cambié de pestaña" ya lo maneja el efecto de arriba (restaura
            // desde grabacionGps.hayGrabacionActiva() antes de que este
            // fetch async siquiera resuelva, y deja restauroModoRef en true
            // para que esto ni se evalúe). Acá solo queda por si en algún
            // momento grabacionGps ya tiene algo pero este camino corrió
            // primero -- mismo criterio de siempre: si no hay nada
            // coincidente, no hay nada que recuperar.
            const grabacionActiva = obtenerGrabacionActiva();
            if (grabacionActiva && grabacionActiva.modo === mia.modo) {
              setPuntosGrabados(grabacionActiva.puntos);
              puntosGrabadosRef.current = grabacionActiva.puntos;
              inicioGrabacionRef.current = grabacionActiva.inicioGrabacion;
              grabandoRef.current = true;
              mapeadoRef.current = grabacionActiva.mapeado;
              setMapeado(grabacionActiva.mapeado);
              rodadaUnidaIdRef.current = grabacionActiva.rodadaUnidaId;
            }
          }
        }
      } catch {
        // silencioso: no interrumpir la vista del mapa por un fallo de polling
      }
    }

    cargarOtros();
    // La sincronización en vivo ahora la hace el socket (ver el próximo
    // useEffect, evento "mapa:ubicaciones"/"mapa:detener") -- este polling
    // queda solo como respaldo de reconciliación (una desconexión breve del
    // socket, o alguien que expiró en el backend sin avisar), por eso el
    // intervalo se alargó bastante respecto al valor original (15s).
    const intervalo = setInterval(cargarOtros, 45000);
    return () => clearInterval(intervalo);
  }, [token, sesion?.id]);

  // Sincronización en vivo de "otros" por WebSocket -- baja la latencia de
  // ~15s (polling) a casi inmediata. cargarOtros (arriba) sigue haciendo la
  // carga inicial al montar y la restauración de "mi modo" tras remontar.
  useEffect(() => {
    if (!token) return;
    const socket = obtenerSocket(token);

    // El servidor junta las posiciones de todos en un paquete: se aplican de
    // una vez, para dibujar el mapa una sola vez por paquete.
    function alRecibirUbicaciones(lista: OtroMiembro[]) {
      const nuevas = new Map(
        lista.filter((m) => m.miembroId !== sesion?.id).map((m) => [m.miembroId, m]),
      );
      if (nuevas.size === 0) return;
      setOtros((prev) => {
        const conocidos = new Set(prev.map((m) => m.miembroId));
        return [
          ...prev.map((m) => nuevas.get(m.miembroId) ?? m),
          ...[...nuevas.values()].filter((m) => !conocidos.has(m.miembroId)),
        ];
      });
    }

    // Servidor anterior: una posición por aviso.
    function alRecibirUbicacion(actualizado: OtroMiembro) {
      alRecibirUbicaciones([actualizado]);
    }

    function alRecibirDetencion({ miembroId }: { miembroId: number }) {
      setOtros((prev) => prev.filter((m) => m.miembroId !== miembroId));
    }

    socket.on("mapa:ubicaciones", alRecibirUbicaciones);
    socket.on("mapa:ubicacion", alRecibirUbicacion);
    socket.on("mapa:detener", alRecibirDetencion);
    return () => {
      socket.off("mapa:ubicaciones", alRecibirUbicaciones);
      socket.off("mapa:ubicacion", alRecibirUbicacion);
      socket.off("mapa:detener", alRecibirDetencion);
    };
  }, [token, sesion?.id]);

  // Mientras haya un modo activo, reenvía la ubicación cada 20s para no expirar (HORAS_VIGENCIA_PATINANDO).
  useEffect(() => {
    if (!modo || !token) return;

    const intervalo = setInterval(() => {
      if (posicionRef.current) {
        apiPost("/mapa/patinando", { ...posicionRef.current, modo }, token).catch(() => {});
      }
    }, 20000);

    return () => clearInterval(intervalo);
  }, [modo, token]);

  // Solo lectura: no toca la grabación. Si la consulta falla, simplemente no se
  // muestra el aviso (la pregunta funciona igual que siempre).
  useEffect(() => {
    if (!mostrarPreguntaMapeo || !token) return;
    let vigente = true;
    apiGet<unknown[]>("/mapa/recorridos", token)
      .then((lista) => {
        if (vigente) setRutasMapeadas(lista.length);
      })
      .catch(() => {});
    return () => {
      vigente = false;
      setRutasMapeadas(null);
    };
  }, [mostrarPreguntaMapeo, token]);

  function activarModo(nuevoModo: "patinando" | "ruta") {
    // FASE 4.2B -- bloqueo funcional mínimo (§12, sin UI/diálogos todavía):
    // mientras la recuperación nativa sigue resolviendo si hay una sesión
    // ACTIVA_NATIVA, no se inicia una grabación nueva desde acá. El guard
    // real (nunca segundo watcher) ya está en grabacionGps.ts de todas
    // formas -- esto es solo para no confundir al usuario con un intento
    // que quedaría en espera.
    if (hayRecuperacionEnCurso() || guardandoRecorrido()) return;
    setMensaje("");
    setLimiteRutasAlcanzado(false);
    necesitaEnvioInicialRef.current = true;
    necesitaCentrarInicialRef.current = true;
    ultimaPosSignificativaRef.current = null;
    cerrarResumen();
    setModo(nuevoModo);
    setMostrarPreguntaMapeo(true);
    rodadaUnidaIdRef.current = null;
    setCandidatasRodada([]);
    necesitaRevisarRodadaRef.current = nuevoModo === "ruta";

    // El GPS se graba desde el instante en que se activa el modo, sin
    // esperar a que el usuario conteste "¿mapear?" — si no, se perderían los
    // puntos de ese lapso. "Patinar sin mapear" también necesita esta
    // grabación (para estadísticas y, si corresponde, validar asistencia a
    // una rodada); lo único que decide `mapeado` es si el trazado se dibuja
    // y se muestra después (ver confirmarMapeoSi/No).
    setPuntosGrabados([]);
    puntosGrabadosRef.current = [];
    inicioGrabacionRef.current = Date.now();
    grabandoRef.current = true;
    mapeadoRef.current = false;
    setMapeado(false);
    // Se llama acá, síncrono, y no solo desde el efecto de [modo] -- código
    // que corre justo después de activarModo (ej. unirseYActivarRuta, que
    // fija rodadaUnidaId en la grabación) necesita que ya exista de
    // inmediato, sin esperar al próximo render. iniciarGrabacionGps es
    // idempotente, así que cuando el efecto de [modo] corra después con este
    // mismo modo ya asignado, su propio llamado no hace nada de más.
    reiniciarDescansos();
    cancelarRevisionPrevia();
    iniciarGrabacionGps(nuevoModo, false, () =>
      setErrorGeo("No se pudo obtener tu ubicación (revisa los permisos)."),
    );
  }

  function unirseARodada(id: number) {
    rodadaUnidaIdRef.current = id;
    setCandidatasRodada([]);
    const grabacionActiva = obtenerGrabacionActiva();
    if (grabacionActiva) grabacionActiva.rodadaUnidaId = id;
  }

  // Atajo del banner "Tu rodada está por comenzar": a diferencia del botón
  // genérico "Estoy en Ruta" (que recién sabe a qué rodada unirse después de
  // detectarla por GPS y que el usuario confirme en un modal), acá ya
  // sabemos exactamente cuál es —por eso el banner puede mostrar su
  // nombre—, así que se activa el modo "ruta" (el único que puede generar
  // asistencia confirmada) y se une directo, sin repetir la detección ni
  // pedir una segunda confirmación.
  function unirseYActivarRuta(rodada: Publicacion) {
    activarModo("ruta");
    necesitaRevisarRodadaRef.current = false;
    rodadaUnidaIdRef.current = rodada.id;
    const grabacionActiva = obtenerGrabacionActiva();
    if (grabacionActiva) grabacionActiva.rodadaUnidaId = rodada.id;
  }

  // Exige estar cerca del punto de encuentro real (marcado por el Admin con
  // GPS) para poder activar "Estoy en Ruta" — antes esa cercanía solo se
  // detectaba/validaba después de terminar el recorrido, nunca bloqueaba el
  // botón. Si la rodada no tiene un punto GPS cargado (quedó solo el texto
  // libre "puntoEncuentro"), no hay contra qué validar y se activa directo,
  // como siempre.
  async function unirseARodadaActiva() {
    if (!rodadaActiva) return;
    const rodada = rodadaActiva;
    if (rodada.puntoLat === null || rodada.puntoLon === null) {
      unirseYActivarRuta(rodada);
      return;
    }
    setErrorGeo("");
    setVerificandoCercaniaRodada(true);
    try {
      const pos = await obtenerPosicionActual({ enableHighAccuracy: true, timeout: 10000 });
      setVerificandoCercaniaRodada(false);
      const distanciaKm = distanciaHaversineKm(
        { lat: pos.lat, lon: pos.lon, timestamp: 0 },
        { lat: rodada.puntoLat as number, lon: rodada.puntoLon as number, timestamp: 0 },
      );
      if (distanciaKm > RADIO_ASISTENCIA_KM) {
        setErrorGeo(
          `Estás a ${distanciaKm.toFixed(1)} km del punto de encuentro. Acércate (menos de ${RADIO_ASISTENCIA_KM} km) para activar "Estoy en Ruta".`,
        );
        return;
      }
      unirseYActivarRuta(rodada);
    } catch {
      setVerificandoCercaniaRodada(false);
      setErrorGeo("No pudimos confirmar tu ubicación (revisa los permisos) para validar la cercanía. Inténtalo de nuevo.");
    }
  }

  function descartarCandidatasRodada() {
    setCandidatasRodada([]);
  }

  // El mapeo de ruta ahora es independiente del modo elegido: se pregunta
  // apenas se activa cualquiera de los dos, en vez de asumirlo solo con "en
  // ruta". La grabación en sí ya está en curso desde activarModo — acá solo
  // se decide si el trazado se dibuja/muestra.
  function confirmarMapeoSi() {
    mapeadoRef.current = true;
    setMapeado(true);
    setMostrarPreguntaMapeo(false);
    const grabacionActiva = obtenerGrabacionActiva();
    if (grabacionActiva) grabacionActiva.mapeado = true;
  }

  function confirmarMapeoNo() {
    mapeadoRef.current = false;
    setMapeado(false);
    setMostrarPreguntaMapeo(false);
    const grabacionActiva = obtenerGrabacionActiva();
    if (grabacionActiva) grabacionActiva.mapeado = false;
  }

  // Espera un instante antes de cerrar la pregunta, para que se alcance a ver el
  // botón encendido. El primer toque manda: un segundo toque se ignora.
  const respondiendoMapeoRef = useRef(false);
  function responderMapeo(confirmar: () => void) {
    if (respondiendoMapeoRef.current) return;
    respondiendoMapeoRef.current = true;
    setTimeout(() => {
      respondiendoMapeoRef.current = false;
      confirmar();
    }, 250);
  }

  async function finalizarModo() {
    if (!empezarGuardado()) return;
    try {
      await guardarYCerrarRecorrido();
    } finally {
      terminarGuardado();
    }
  }

  async function guardarYCerrarRecorrido() {
    const tokenActual = tokenRef.current;
    const modoActual = modo;
    const eraMapeado = mapeadoRef.current;
    // Se toma antes de detener el grabador, que la borra.
    const inicioEnGrabador = obtenerGrabacionActiva()?.inicioGrabacion;
    // GPS V2 (Fase 2, modo sombra) -- snapshot capturado ANTES de
    // detenerGrabacionGps(), que internamente llama detenerPipelineV2() y
    // borra el estado del pipeline V2 (y los contadores diagnósticos de
    // abajo). Incluye la instrumentación diagnóstica nativa (auditoría ruta
    // 103, ver gpsV2/diagnosticoNativo.ts) -- consulta puntual, no bloquea
    // ni altera nada de lo que sigue. `obtenerDiagnosticoIniciarGrabacion()`
    // (auditoría ruta 104) es el lado JS de la misma investigación -- vive
    // en grabacionGps.ts, se fusiona acá porque ese módulo no puede
    // importar de gpsV2/index.ts sin generar un import circular.
    const resumenGpsV2 = await obtenerResumenGpsV2ConDiagnosticoNativo(obtenerDiagnosticoIniciarGrabacion());
    // Único lugar donde el watcher real se apaga -- ver grabacionGps.ts.
    // Devuelve los puntos ya confirmados (incluye el descarte de cualquier
    // punto pendiente de confirmar, mismo criterio de siempre: si la sesión
    // termina justo ahí, se descarta sin más porque no hay lectura
    // siguiente que lo confirme).
    // GPS-06: pausas del recorrido que termina (se toman antes de la reconciliacion).
    const descansos = descansosParaGuardar();
    reiniciarDescansos();
    //
    // FASE 4 -- ahora además cierra la sesión nativa de forma determinista
    // (frontera vía marcador de Handler, sin sleep/polling) y reconcilia
    // cualquier fix que haya quedado solo en SQLite (ej. Bridge/WebView
    // destruido momentáneamente durante la grabación, ver Fase 1.1) antes
    // de construir la ruta oficial -- ver reconciliacionGps.ts.
    const { puntos, reconciliacionOk, sesionId: sesionNativaId } = await detenerGrabacionGpsConReconciliacion();
    if (!reconciliacionOk) {
      // Invariante final no confirmado (ver diseño aprobado, "solo si el
      // invariante pasa" se construye la ruta oficial) -- no se pierde
      // nada: SQLite sigue intacta, la sesión no quedó BACKEND_CONFIRMADA,
      // así que sigue recuperable en una reconciliación futura. Se avisa
      // en vez de guardar una ruta potencialmente incompleta en silencio.
      const aviso = "No se pudo confirmar la reconciliación completa de esta ruta. Intentá guardarla de nuevo.";
      setMensaje(aviso);
      if (!montadoRef.current && sesion?.id != null) mostrarError(sesion.id, aviso);
    }
    setModo(null);
    setMostrarPreguntaMapeo(false);
    grabandoRef.current = false;
    setPuntosGrabados(puntos);
    puntosGrabadosRef.current = puntos;

    if (tokenActual) {
      try {
        await apiDelete("/mapa/patinando", tokenActual);
      } catch {
        // ya se limpia igual del lado del cliente
      }
    }

    // Ya no depende de si se eligió mapear: toda actividad "Patinando"/"Estoy
    // en Ruta" registra km/tiempo, se haya mostrado el trazado o no (ver
    // activarModo, que graba desde el inicio del modo en ambos casos).
    // La hora de inicio la tiene el grabador: la de esta pantalla queda en 0 si
    // se volvió a entrar durante la patinada, y la duración salía como la fecha
    // completa contada en segundos.
    const inicio = inicioEnGrabador || inicioGrabacionRef.current || puntos[0]?.timestamp || Date.now();
    const duracionSeg = Math.round((Date.now() - inicio) / 1000);
    const distanciaKm = distanciaTotalKm(puntos);

    if (tokenActual && puntos.length >= 2 && reconciliacionOk) {
      // Aviso de meta: se lee la mejor distancia ANTES de guardar para saber
      // si esta ruta cruza una meta nueva. Si falla o tarda más de 2,5 s, no
      // hay aviso (nunca retrasa ni afecta el guardado de la ruta).
      let mejorAntes: number | null = null;
      try {
        const perfilAntes = await Promise.race([
          apiGet<{ mejorDistanciaRuta: number }>("/perfil/mio", tokenActual),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        mejorAntes = perfilAntes ? perfilAntes.mejorDistanciaRuta : null;
      } catch {
        mejorAntes = null;
      }
      try {
        const resultado = await apiPost<{ id?: number | null; guardado?: boolean; guardadoDetalle?: boolean }>(
          "/mapa/recorridos",
          {
            tipo: modoActual === "ruta" ? "ruta" : "libre",
            distanciaKm,
            duracionSeg,
            puntos,
            mapeado: eraMapeado,
            publicacionId: rodadaUnidaIdRef.current ?? undefined,
            descansos: descansos.length > 0 ? descansos : undefined,
          },
          tokenActual,
        );
        // guardado === false: sesión demasiado corta (toque accidental), el
        // backend no guardó nada — no hay resumen que mostrar.
        if (resultado?.guardado !== false) {
          // FASE 4 -- único punto que marca BACKEND_CONFIRMADA, exclusivamente
          // después de un POST exitoso (ver diseño aprobado, punto 9.6). Si
          // esto falla (raro: solo la llamada nativa de marcado), no afecta
          // la ruta ya guardada -- SQLite simplemente sigue viendo la sesión
          // como pendiente, recuperable en una reconciliación futura.
          if (sesionNativaId) {
            try {
              await marcarBackendConfirmada(sesionNativaId);
            } catch {
              // silencioso -- la ruta ya se guardó igual, ver comentario arriba
            }
          }
          // El resumen sale en una ventana flotante; si la ruta se mapeó,
          // además ofrece compartirla.
          if (sesion?.id != null) mostrarResumen(sesion.id, {
            distanciaKm,
            duracionSeg,
            velocidadMaxima: velocidadMaximaValidadaV2(puntos).kmh,
            mapeado: eraMapeado,
            recorridoId: resultado?.guardadoDetalle === false ? null : (resultado?.id ?? null),
          });
          const metaNueva = metaCruzada(mejorAntes, distanciaKm);
          if (metaNueva !== null && sesion?.id != null) mostrarMeta(sesion.id, metaNueva);
          if (resultado?.guardadoDetalle === false) {
            setMensaje(
              "Tus estadísticas se guardaron, pero no el detalle de esta ruta: alcanzaste el máximo de 10 rutas mapeadas en Mis Rutas.",
            );
            setLimiteRutasAlcanzado(true);
          }
          // GPS V2 (Fase 2) -- envío separado y posterior al guardado real,
          // a propósito: un fallo acá nunca debe afectar la ruta ya guardada.
          if (resultado?.id) {
            try {
              await apiPost(`/mapa/recorridos/${resultado.id}/comparacion-v2`, resumenGpsV2, tokenActual);
            } catch (err) {
              // No bloquea nada ni se le muestra al usuario (la ruta real ya
              // quedó guardada), pero un fallo -- ej. 413 por tamaño -- ya no
              // es silencioso: queda en la consola (visible en logcat/CDP).
              console.error(
                "[comparacion-v2] el diagnóstico NO se guardó:",
                err instanceof ApiError ? `HTTP ${err.status}` : "sin respuesta del servidor",
              );
            }
          }
        }
      } catch (err) {
        const aviso = err instanceof ApiError ? err.message : "No se pudo guardar el recorrido.";
        setMensaje(aviso);
        // Si ya se cambió de pestaña, el aviso de arriba no se ve.
        if (!montadoRef.current && sesion?.id != null) mostrarError(sesion.id, aviso);
        setLimiteRutasAlcanzado(err instanceof ApiError && err.status === 409);
      }
    }

    // DIAGNÓSTICO TEMPORAL -- recién ahora, después del intento de envío
    // (haya salido bien, mal, o ni se haya intentado por sesión corta), se
    // limpia el acumulador para la próxima grabación.
    limpiarDiagnosticoGps();

    mapeadoRef.current = false;
    setMapeado(false);
    rodadaUnidaIdRef.current = null;
    setCandidatasRodada([]);
  }

  // Detecta si tienes una rodada confirmada (RSVP "Voy") dentro de la ventana
  // de 30 min antes hasta 3h después (sección 5 y 11 del PDF), para ofrecer compartir
  // tu ubicación específicamente para esa rodada. Solo "rodada": "Estoy en Ruta" es
  // exclusivamente para registrar kilómetros oficiales por GPS, no para confirmar
  // asistencia a eventos/actividades (eso usa su propio flujo, ver comunidad/page.tsx).
  useEffect(() => {
    if (!token) return;

    async function revisarRodadaActiva() {
      try {
        const [publicaciones, misRsvps] = await Promise.all([
          apiGet<Publicacion[]>("/publicaciones", token),
          apiGet<Record<number, string>>("/publicaciones/mis-rsvps", token),
        ]);

        const encontrada = publicaciones.find((p) => {
          if (p.tipo !== "rodada") return false;
          if (!p.activaEnMapa || misRsvps[p.id] !== "yes") return false;
          const fechaHora = combinarFechaHora(p.fecha, p.hora);
          return fechaHora ? rodadaEnVentana(fechaHora) : false;
        });

        setRodadaActiva(encontrada ?? null);

        // Punto de partida en el mapa (rodada o evento): visible para quien
        // respondió "Voy"/"Tal vez", desde 30 min antes (sincronizado con el
        // recordatorio push) hasta la hora exacta de inicio puesta por el Admin.
        const puntos = publicaciones
          .filter((p) => {
            if (p.tipo !== "rodada" && p.tipo !== "evento") return false;
            if (!p.activaEnMapa) return false;
            if (p.puntoLat === null || p.puntoLon === null) return false;
            const estado = misRsvps[p.id];
            if (estado !== "yes" && estado !== "maybe") return false;
            const fechaHora = combinarFechaHora(p.fecha, p.hora);
            return fechaHora ? puntoPartidaVisible(fechaHora) : false;
          })
          .map((p) => ({
            id: p.id,
            tipo: p.tipo,
            titulo: p.titulo,
            lat: p.puntoLat as number,
            lon: p.puntoLon as number,
          }));
        setPuntosPartida(puntos);
      } catch {
        // silencioso
      }
    }

    revisarRodadaActiva();
    const intervalo = setInterval(revisarRodadaActiva, 60000);
    return () => clearInterval(intervalo);
  }, [token]);

  // `ultimaVistaMapa` (si existe) manda: es la vista real que el usuario
  // dejó antes de que SwipeNavigator desmontara esta pantalla (incluye tanto
  // exploración manual como un centrado automático anterior), y tiene
  // prioridad para no secuestrar una exploración en curso. Si no hay vista
  // guardada pero sí una posición GPS conocida de esta sesión, se muestra de
  // inmediato — así nunca se vuelve a ver el centro por defecto al
  // reingresar, mientras el efecto de arriba confirma/actualiza en segundo
  // plano. Solo se cae a `CENTRO_DEFECTO` en el montaje realmente inicial de
  // toda la sesión, y ese caso queda cubierto por el indicador de carga
  // (`buscandoUbicacionInicial`) mientras se espera la primera respuesta.
  const centro: [number, number] = puntoQueryValido
    ? [latQuery as number, lonQuery as number]
    : ultimaVistaMapa
      ? [ultimaVistaMapa.lat, ultimaVistaMapa.lon]
      : ultimaPosicionConocida
        ? [ultimaPosicionConocida.lat, ultimaPosicionConocida.lon]
        : posicion
          ? [posicion.lat, posicion.lon]
          : CENTRO_DEFECTO;
  const zoomInicial = puntoQueryValido
    ? ZOOM_CENTRADO_AUTOMATICO
    : (ultimaVistaMapa?.zoom ?? (ultimaPosicionConocida ? ZOOM_CENTRADO_AUTOMATICO : 13));

  // Si ya se estaba en /mapa y se vuelve a tocar el aviso de la campana
  // (mismos route, nuevos query params — Next no remonta el componente), el
  // `centro` de arriba (solo usado al crear el <MapContainer>) no alcanza;
  // hay que mover la cámara a mano. El ref evita repetir el flyTo en cada
  // render mientras el valor de la URL no cambie. Se trata como una
  // exploración manual (mismo criterio que arrastrar el mapa) para que no la
  // pise el seguimiento automático si hay un modo activo en otra pestaña.
  useEffect(() => {
    if (!puntoQueryValido || !mapRef.current) return;
    const clave = `${latQuery},${lonQuery},${tQuery ?? ""}`;
    if (puntoQueryCentradoRef.current === clave) return;
    puntoQueryCentradoRef.current = clave;
    mapRef.current.flyTo([latQuery as number, lonQuery as number], ZOOM_CENTRADO_AUTOMATICO);
    marcarSiguiendo(false);
    exploracionManualActiva = true;
  }, [latQuery, lonQuery, puntoQueryValido, tQuery]);

  // "Estoy en Ruta" solo se ofrece cuando hay una rodada confirmada ("Voy") y
  // en su ventana horaria — es el único caso donde ese modo tiene sentido
  // (genera asistencia confirmada), así que ya no existe como opción genérica
  // aparte. "Patinando" sigue siempre disponible para salidas casuales.
  const rodadaFechaHora = rodadaActiva
    ? combinarFechaHora(rodadaActiva.fecha, rodadaActiva.hora)
    : null;
  const rodadaActivableAhora = rodadaFechaHora ? rodadaActivable(rodadaFechaHora) : false;
  const rodadaFaltanMin = rodadaFechaHora ? minutosHasta(rodadaFechaHora) : 0;

  function centrarEnMiUbicacion() {
    exploracionManualActiva = false;
    inicioDesplazamientoExploracionRef.current = null;
    // Sin un modo activo, `posicion` está vacío (privacidad primero); en ese
    // caso se usa la última posición GPS real que sí se conoce igual (ver
    // efecto de centrado por GPS más arriba), para que el botón funcione
    // también cuando el usuario solo está mirando el mapa sin "Patinando".
    const punto = posicion ?? ultimaPosicionConocida;
    if (!punto) return;
    if (capaMapa === "3d") {
      mapa3DRef.current?.centrarEn(punto.lat, punto.lon);
      return;
    }
    if (!mapRef.current) return;
    moverCamaraProgramaticamente(() =>
      mapRef.current!.flyTo([punto.lat, punto.lon], mapRef.current!.getZoom()),
    );
    marcarSiguiendo(true);
  }

  // Traspaso de cámara entre Leaflet y MapLibre para que cambiar de capa no
  // salte de posición: al entrar a "3d" se lee dónde estaba mirando Leaflet
  // para arrancar el mapa 3D ahí mismo; al salir, se escribe la cámara de
  // MapLibre en `ultimaVistaMapa` (la misma variable de módulo que ya usa
  // este archivo para sobrevivir los remontajes de SwipeNavigator), así el
  // cálculo de `centro`/`zoomInicial` de más abajo la recoge solo al volver
  // a montar <MapContainer>.
  function seleccionarCapa(nueva: CapaMapa) {
    setMostrarSelectorCapa(false);
    if (nueva === capaMapa) return;
    if (capaMapa === "3d") {
      const camara = mapa3DRef.current?.getCamara();
      if (camara) ultimaVistaMapa = camara;
    } else if (nueva === "3d" && mapRef.current) {
      const c = mapRef.current.getCenter();
      setCentroPara3D({ lat: c.lat, lon: c.lng, zoom: mapRef.current.getZoom() });
    }
    setCapaMapa(nueva);
    ultimaCapaMapa = nueva === "3d" ? "estandar" : nueva;
  }

  useEffect(() => {
    rollerActivoRef.current = capaMapa === "roller";
  }, [capaMapa]);

  function alFallarRoller() {
    ultimaCapaMapa = "estandar";
    setCapaMapa("estandar");
    setMensaje("Modo Roller no disponible; volviste al mapa estándar.");
  }

  function cambiarVistaRoller(vista: VistaRoller) {
    ultimaVistaRoller = vista;
    setVistaRoller(vista);
    setOcultasRoller(new Set());
  }

  function alFallarMapa3D() {
    ultimaCapaMapa = "estandar";
    setCapaMapa("estandar");
    setMensaje("No se pudo cargar el mapa 3D en este dispositivo.");
  }

  // Modo "Exploración": apenas el usuario arrastra el mapa a mano (ej. para
  // ver a otros patinadores cerca), se apaga el modo seguimiento (Leaflet
  // dispara "dragstart" ante un arrastre real, nunca ante un
  // panTo/flyTo/setView programático). La cámara queda fija ahí — aunque el
  // GPS siga actualizando mi posición en segundo plano — hasta que el
  // usuario toque "Centrar en mi ubicación" o se detecte que empezó a
  // desplazarse de verdad (ver registrarMovimiento).
  //
  // "zoomstart" se escucha además de "dragstart" porque un gesto de
  // pellizcar (pinch) para alejar/acercar en el celular no siempre arrastra
  // el centro del mapa -- si es un pellizco simétrico, Leaflet solo dispara
  // "zoomstart", nunca "dragstart". Sin este segundo listener, siguiendoRef
  // seguía en true durante ese gesto y la lectura GPS siguiente (llega casi
  // al instante mientras hay un modo activo) recentraba el mapa de golpe,
  // deshaciendo el pellizco apenas el dedo se levantaba (reporte real:
  // "al querer desplazarme por el mapa vuelve al punto de mi avatar").
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    function detenerSeguimiento() {
      if (moviendoCamaraProgramaticamenteRef.current) return;
      marcarSiguiendo(false);
      exploracionManualActiva = true;
      inicioDesplazamientoExploracionRef.current = null;
    }
    // Guarda continuamente dónde quedó la cámara (propia o de exploración) en
    // `ultimaVistaMapa`, para que si SwipeNavigator desmonta esta pantalla al
    // cambiar de pestaña, el próximo montaje recree el mapa exactamente ahí
    // en vez de saltar al centro por defecto o a mi propia ubicación.
    function guardarVista() {
      if (!map) return;
      const c = map.getCenter();
      ultimaVistaMapa = { lat: c.lat, lon: c.lng, zoom: map.getZoom() };
    }
    map.on("dragstart", detenerSeguimiento);
    map.on("zoomstart", detenerSeguimiento);
    map.on("moveend", guardarVista);
    return () => {
      map.off("dragstart", detenerSeguimiento);
      map.off("zoomstart", detenerSeguimiento);
      map.off("moveend", guardarVista);
    };
  }, []);

  // Mismo patrón tap-vs-hold que el botón central del bottom-nav: toque simple
  // centra el mapa, mantener presionado 1.5s abre el panel de "Mis rutas".
  function iniciarHoldCentrar() {
    holdCentrarActivadoRef.current = false;
    holdCentrarTimeoutRef.current = setTimeout(() => {
      holdCentrarActivadoRef.current = true;
      limpiarHoldCentrar();
      setMostrarMisRutas(true);
    }, HOLD_MS_CENTRAR);
  }

  function limpiarHoldCentrar() {
    if (holdCentrarTimeoutRef.current) clearTimeout(holdCentrarTimeoutRef.current);
    holdCentrarTimeoutRef.current = null;
  }

  function onPointerUpCentrar() {
    const seActivoElHold = holdCentrarActivadoRef.current;
    limpiarHoldCentrar();
    if (!seActivoElHold) {
      centrarEnMiUbicacion();
    }
  }

  // El contenedor del mapa cambia de tamaño al entrar/salir de pantalla completa;
  // Leaflet necesita que se le avise para no quedar con los tiles mal recortados.
  useEffect(() => {
    const id = setTimeout(() => mapRef.current?.invalidateSize(), 80);
    return () => clearTimeout(id);
  }, [pantallaCompleta]);

  function abrirEditorEstado() {
    setTextoEstadoForm(miEstadoTexto ?? "");
    setMostrarEditorEstado(true);
  }

  // Compartidas entre el Popup individual y la lista del cluster (mismas
  // acciones, dos puntos de entrada distintos).
  function abrirChatCon(m: OtroMiembro) {
    if (sesion?.id == null) return;
    setChatFlotante({
      sala: salaIndividual(sesion.id, m.miembroId),
      nombre: m.nombre,
      fotoUrl: m.fotoUrl,
    });
  }

  // Perfil de otro patinador (la tarjeta solo existe para OTROS, nunca para
  // uno mismo). Funciona como un cambio de pestaña: esta pantalla se desmonta
  // y la grabación sigue (ver el comentario de "watcher continúa").
  function abrirPerfilDe(m: OtroMiembro) {
    router.push(`/perfil/${m.miembroId}`);
  }

  function abrirReconocimientoPara(m: OtroMiembro) {
    setTextoReconocimiento("");
    setReconocimientoEnviado(false);
    setReconocerA(m);
  }

  async function guardarEstadoMapa() {
    if (!token || !textoEstadoForm.trim()) return;
    setGuardandoEstado(true);
    try {
      await apiPut("/perfil/estado", { texto: textoEstadoForm.trim() }, token);
      setMiEstadoTexto(textoEstadoForm.trim());
      setMostrarEditorEstado(false);
    } catch (err) {
      setMensaje(err instanceof ApiError ? err.message : "No se pudo publicar el estado.");
    } finally {
      setGuardandoEstado(false);
    }
  }

  async function quitarEstadoMapa() {
    if (!token) return;
    setGuardandoEstado(true);
    try {
      await apiDelete("/perfil/estado", token);
      setMiEstadoTexto(null);
      setMostrarEditorEstado(false);
    } catch (err) {
      setMensaje(err instanceof ApiError ? err.message : "No se pudo quitar el estado.");
    } finally {
      setGuardandoEstado(false);
    }
  }

  async function enviarReconocimiento() {
    if (!token || !reconocerA || !textoReconocimiento.trim()) return;
    setEnviandoReconocimiento(true);
    try {
      await apiPost(
        `/perfil/${reconocerA.miembroId}/reconocimientos`,
        { texto: textoReconocimiento.trim() },
        token,
      );
      setReconocimientoEnviado(true);
      setTextoReconocimiento("");
    } catch (err) {
      setMensaje(err instanceof ApiError ? err.message : "No se pudo enviar el reconocimiento.");
    } finally {
      setEnviandoReconocimiento(false);
    }
  }

  // Sobre el mapa estándar (calles claras) el negro se distingue mejor;
  // sobre la vista satelital (imágenes más oscuras/saturadas), el dorado
  // característico de la app es el que más resalta — se adapta solo.
  // Color vía estilo inline (no clase de Tailwind) para que gane sin
  // ambigüedad frente a cualquier otra regla de color en cascada.
  const estiloControlesMapa =
    capaMapa !== "estandar"
      ? { color: "#e7c168", filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.8))" }
      : { color: "#000000", filter: "drop-shadow(0 0 3px rgba(255,255,255,0.9))" };

  return (
    <div className={pantallaCompleta ? "fixed inset-0 z-50 bg-page-bg" : "flex flex-col gap-3"}>
      <div
        className={
          pantallaCompleta
            ? "relative isolate h-dvh w-full"
            : "card relative isolate overflow-hidden"
        }
        style={pantallaCompleta ? undefined : { height: 320 }}
        data-atrib-propia={capaMapa === "estandar" || capaMapa === "satelite" ? "true" : undefined}
      >
        {capaMapa === "3d" && (
          <Mapa3D
            ref={mapa3DRef}
            centroInicial={
              centroPara3D ?? { lat: centro[0], lon: centro[1], zoom: zoomInicial }
            }
            posicion={posicion}
            miFotoUrl={miFotoUrl}
            miNombre={sesion?.nombre ?? "Yo"}
            miEstadoTexto={miEstadoTexto}
            miModo={modo}
            onClickMiMarcador={abrirEditorEstado}
            gruposOtros={gruposOtros}
            onAbrirChat={abrirChatCon}
            onAbrirReconocimiento={abrirReconocimientoPara}
            onAbrirPerfil={abrirPerfilDe}
            onAbrirCluster={(grupo) => setClusterAbierto(grupo)}
            puntosPartida={puntosPartida}
            puntosGrabados={puntosGrabados}
            mapeado={mapeado}
            emergenciasActivas={emergenciasActivas}
            miMiembroId={sesion?.id ?? null}
            pantallaCompleta={pantallaCompleta}
            onError={alFallarMapa3D}
          />
        )}
        {capaMapa !== "3d" && (
        <MapContainer
          ref={mapRef}
          center={centro}
          zoom={zoomInicial}
          zoomControl={false}
          style={{ height: "100%", width: "100%" }}
        >
          <ZoomDelMapa onZoom={setZoomMapa} />
          {capaMapa === "roller" ? (
            <CapaRoller vista={vistaRoller} ocultas={ocultasRoller} onFallo={alFallarRoller} />
          ) : (
            <TileLayer
              key={capaMapa}
              attribution={CAPAS_MAPA[capaMapa].attribution}
              url={CAPAS_MAPA[capaMapa].url}
            />
          )}
          {capaMapa === "roller" && token && sesion?.id != null && (
            <CapaReportes token={token} miembroId={sesion.id} filtro={filtroReportes} ampliado={pantallaCompleta} posicion={posicion} />
          )}
          {capaMapa === "roller" && token && sesion?.id != null && rutasComunidad.activas && (
            <CapaRutasComunidad
              token={token}
              filtro={rutasComunidad.filtro}
              seleccionada={rutasComunidad.seleccionada}
              version={rutasComunidad.version}
              ajustar={rutasComunidad.ajustar}
              onSeleccionar={rutasComunidad.seleccionar}
            />
          )}
          {capaMapa === "satelite" && (
            // Capa transparente con calles/nombres/límites, para no perder la
            // orientación sobre la imagen satelital (pedido del usuario).
            <TileLayer key="etiquetas-satelite" url={CAPA_ETIQUETAS_SATELITE_URL} />
          )}
          {posicion && (() => {
            const miEmergencia = sesion?.id != null ? emergenciaPorMiembro.get(sesion.id) : undefined;
            return (
              <Marker
                position={[posicion.lat, posicion.lon]}
                icon={crearIconoAvatar({
                  fotoUrl: miFotoUrl,
                  nombre: sesion?.nombre ?? "Yo",
                  estado: miEmergencia ? textoEstadoEmergencia(miEmergencia) : miEstadoTexto,
                  modo: modo ?? "patinando",
                  emergencia: !!miEmergencia,
                })}
                eventHandlers={{ click: abrirEditorEstado }}
              />
            );
          })()}
          {gruposOtros.map((grupo) => {
            const representante = grupo[0];
            const extra = grupo.length - 1;
            const emergenciaGrupo = grupo
              .map((m) => emergenciaPorMiembro.get(m.miembroId))
              .find((e) => e !== undefined);
            return (
              <MarcadorAnimado
                key={representante.miembroId}
                position={[representante.lat, representante.lon]}
                icon={crearIconoAvatar({
                  fotoUrl: representante.fotoUrl,
                  nombre: representante.nombre,
                  estado: emergenciaGrupo ? textoEstadoEmergencia(emergenciaGrupo) : representante.estado,
                  modo: representante.modo,
                  masPersonas: extra > 0 ? extra : undefined,
                  emergencia: !!emergenciaGrupo,
                })}
                eventHandlers={extra > 0 ? { click: () => setClusterAbierto(grupo) } : undefined}
                zIndexOffset={emergenciaGrupo ? 1000 : undefined}
              >
                {extra === 0 && (
                  <Popup className="popup-patinador" closeButton={false} offset={[0, -14]}>
                    <PopupOtroMiembro
                      miembro={representante}
                      onAbrirChat={abrirChatCon}
                      onAbrirReconocimiento={abrirReconocimientoPara}
                      onAbrirPerfil={abrirPerfilDe}
                    />
                  </Popup>
                )}
              </MarcadorAnimado>
            );
          })}
          {puntosPartida.map((p) => (
            <Marker key={`punto-${p.id}`} position={[p.lat, p.lon]} icon={iconoPuntoPartida}>
              <Popup closeButton={false}>
                <p className="text-xs font-semibold text-text-primary">
                  {p.tipo === "rodada" ? "Punto de partida de ruta" : "Punto del evento"}
                </p>
                <p className="text-xs text-text-secondary">{p.titulo}</p>
              </Popup>
            </Marker>
          ))}
          {mapeado &&
            puntosGrabados.length > 1 &&
            // Se divide en tramos ANTES de simplificar (ver
            // dividirEnTramosParaDibujo): cada hueco por un salto de GPS
            // implausible o un tramo descartado por velocidad sospechosa se
            // dibuja como un corte real en el trazado, nunca como una línea
            // recta uniendo el punto válido previo con el posterior.
            dividirEnTramosParaDibujo(puntosGrabados)
              .filter((tramo) => tramo.length > 1)
              .map((tramo, i) => (
                <Polyline
                  key={`tramo-${i}-${tramo[0].timestamp}`}
                  // Solo para el dibujo -- distancia/duracion siguen calculandose
                  // sobre puntosGrabados sin tocar (ver finalizarModo/registrarMovimiento).
                  positions={simplificarRutaParaDibujo(tramo).map((p) => [p.lat, p.lon])}
                  pathOptions={{ color: "#C99A3D", weight: 4 }}
                />
              ))}
          {emergenciasActivas
            // Si ese miembro ya se ve con su propio avatar parpadeando en
            // rojo (arriba), no hace falta el pin aparte -- solo se dibuja
            // para quien tiene una emergencia pero no está "patinando ahora"
            // (última ubicación conocida, sin avatar visible en el mapa).
            // El propio marcador de "arriba" solo existe con `posicion`
            // truthy (requiere un modo activo, ver el efecto que lo pone en
            // null al desactivar el modo) -- si activaste el SOS sin estar
            // en Patinando/Estoy en Ruta, tu propio avatar tampoco se
            // dibuja ahí, así que este pin de respaldo tiene que cubrirte
            // igual (antes se excluía sin fijarse en esto).
            .filter(
              (e) =>
                e.lat !== null &&
                e.lon !== null &&
                !(e.miembroId === sesion?.id && posicion) &&
                !otros.some((o) => o.miembroId === e.miembroId),
            )
            .map((e) => (
              <Marker
                key={e.id}
                position={[e.lat!, e.lon!]}
                icon={crearIconoAvatar({
                  fotoUrl: e.fotoUrl,
                  nombre: e.nombre,
                  estado: textoEstadoEmergencia(e),
                  modo: "patinando",
                  emergencia: true,
                })}
              >
                <Popup>
                  <div className="flex flex-col gap-1">
                    <p className="font-semibold text-red-700">
                      🚨 {e.nombre === sesion?.nombre ? "Tú" : e.nombre}
                    </p>
                    <p className="text-xs">
                      {ETIQUETA_MOTIVO[e.motivo as keyof typeof ETIQUETA_MOTIVO] ?? e.motivo}
                    </p>
                    <a href="tel:131" className="text-xs font-semibold text-red-700 underline">
                      Llamar 131
                    </a>
                  </div>
                </Popup>
              </Marker>
            ))}
        </MapContainer>
        )}

        {capaMapa === "roller" && (
          <>
            <MenuMapaRoller
              abierto={menuRoller}
              onAlternar={() => setMenuRoller((a) => !a)}
              vista={vistaRoller}
              onVista={cambiarVistaRoller}
              onLeyenda={() => {
                setMenuRoller(false);
                setLeyendaRoller(true);
              }}
              filtroReportes={filtroReportes}
              onFiltroReportes={setFiltroReportes}
              rutas={token && sesion?.id != null ? rutasComunidad : null}
              onFiltros={() => {
                setMenuRoller(false);
                setFiltrandoRutas(true);
              }}
            />
            <PanelRoller
              vista={vistaRoller}
              ocultas={ocultasRoller}
              onOcultas={setOcultasRoller}
              leyendaAbierta={leyendaRoller}
              onLeyenda={setLeyendaRoller}
            />
          </>
        )}
        {capaMapa === "roller" && token && sesion?.id != null && (
          <PanelRutasComunidad token={token} rutas={rutasComunidad} filtrando={filtrandoRutas} onFiltrando={setFiltrandoRutas} />
        )}

        {(capaMapa === "estandar" || capaMapa === "satelite") && (
          <AtribucionMapa html={CAPAS_MAPA[capaMapa].attribution} ampliado={pantallaCompleta} />
        )}

        {/* Cubre el mapa (que por debajo ya está en CENTRO_DEFECTO) mientras se
            espera la primera respuesta real del GPS de toda la sesión, para
            que el usuario nunca llegue a ver ese centro por defecto. */}
        {buscandoUbicacionInicial && (
          <div className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-2 bg-page-bg">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-fill-primary" />
            <p className="text-sm text-text-secondary">Buscando tu ubicación...</p>
          </div>
        )}

        {mostrarSelectorCapa && (
          <div
            className="absolute inset-0 z-[999]"
            onClick={() => setMostrarSelectorCapa(false)}
          />
        )}

        {/* Controles del mapa: sin caja/fondo — íconos dorados flotando
            directo sobre el mapa, con solo una sombra suave para que se
            distingan del terreno de abajo (patrón tipo Google/Apple Maps),
            en vez de un bloque sólido compitiendo visualmente con el mapa. */}
        <div className="absolute bottom-2 right-2 z-[1000] flex flex-col items-center gap-2.5">
          {/* Zoom +/- ocultos en la vista normal (menos ruido visual, más
              espacio útil); solo aparecen en pantalla completa, donde hay
              espacio de sobra y tiene más sentido controlar el zoom a mano. */}
          {pantallaCompleta && (
            <>
              <button
                type="button"
                aria-label="Acercar"
                onClick={() => mapRef.current?.zoomIn()}
                className="flex h-9 w-9 items-center justify-center transition active:scale-90 hover:scale-110"
                style={estiloControlesMapa}
              >
                <IconPlus size={20} />
              </button>
              <button
                type="button"
                aria-label="Alejar"
                onClick={() => mapRef.current?.zoomOut()}
                className="flex h-9 w-9 items-center justify-center transition active:scale-90 hover:scale-110"
                style={estiloControlesMapa}
              >
                <IconMinus size={20} />
              </button>
            </>
          )}

          <div className="relative">
            <button
              type="button"
              aria-label="Elegir capa del mapa"
              onClick={() => setMostrarSelectorCapa((v) => !v)}
              className="flex h-9 w-9 items-center justify-center transition active:scale-90 hover:scale-110"
              style={estiloControlesMapa}
            >
              {capaMapa === "estandar" && <IconMap2 size={20} />}
              {capaMapa === "satelite" && <IconSatellite size={20} />}
              {capaMapa === "3d" && <IconCube3dSphere size={20} />}
              {capaMapa === "roller" && <IconRollerSkating size={20} />}
            </button>
            {mostrarSelectorCapa && (
              <div className="card absolute bottom-11 right-0 z-10 flex w-36 flex-col gap-0.5 p-1.5">
                <button
                  type="button"
                  onClick={() => seleccionarCapa("estandar")}
                  className={`flex items-center gap-2 rounded-[var(--radius)] px-2.5 py-1.5 text-left text-xs ${capaMapa === "estandar" ? "bg-amber-bg text-amber-text" : "text-text-secondary"}`}
                >
                  <IconMap2 size={16} /> Estándar
                </button>
                <button
                  type="button"
                  onClick={() => seleccionarCapa("satelite")}
                  className={`flex items-center gap-2 rounded-[var(--radius)] px-2.5 py-1.5 text-left text-xs ${capaMapa === "satelite" ? "bg-amber-bg text-amber-text" : "text-text-secondary"}`}
                >
                  <IconSatellite size={16} /> Satélite
                </button>
                {soportaWebGL3D && (
                  <button
                    type="button"
                    onClick={() => seleccionarCapa("3d")}
                    className={`flex items-center gap-2 rounded-[var(--radius)] px-2.5 py-1.5 text-left text-xs ${capaMapa === "3d" ? "bg-amber-bg text-amber-text" : "text-text-secondary"}`}
                  >
                    <IconCube3dSphere size={16} /> 3D
                  </button>
                )}
                {soportaRoller && (
                  <button
                    type="button"
                    onClick={() => seleccionarCapa("roller")}
                    className={`flex items-center gap-2 rounded-[var(--radius)] px-2.5 py-1.5 text-left text-xs ${capaMapa === "roller" ? "bg-amber-bg text-amber-text" : "text-text-secondary"}`}
                  >
                    <IconRollerSkating size={16} /> Roller
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={pantallaCompleta ? "Salir de pantalla completa" : "Ver mapa en pantalla completa"}
            onClick={() => setPantallaCompleta((v) => !v)}
            className="flex h-9 w-9 items-center justify-center transition active:scale-90 hover:scale-110"
            style={estiloControlesMapa}
          >
            {pantallaCompleta ? <IconX size={20} /> : <IconMaximize size={20} />}
          </button>
          <button
            type="button"
            aria-label="Centrar en mi ubicación: mantén presionado para ver tus rutas"
            disabled={!posicion}
            onPointerDown={iniciarHoldCentrar}
            onPointerUp={onPointerUpCentrar}
            onPointerLeave={limpiarHoldCentrar}
            onPointerCancel={limpiarHoldCentrar}
            className="flex h-9 w-9 items-center justify-center transition active:scale-90 hover:scale-110 disabled:opacity-30"
            style={estiloControlesMapa}
          >
            <IconCurrentLocation size={20} />
          </button>
        </div>

        {pantallaCompleta && modo && (
          <CintaAhorroEnergia
            className={`absolute right-12 top-[calc(0.5rem+env(safe-area-inset-top))] z-[998] bg-page-bg/90 ${capaMapa === "roller" ? "left-14" : "left-2"}`}
          />
        )}

        {pantallaCompleta && (
          <PanelMapaAmpliado key={modo ?? "sin-modo"} km={modo ? distanciaActualKm : null}>
            {mensaje && (
              <p className="rounded-app bg-page-bg/95 px-2 py-1 text-xs text-fill-warning">{mensaje}</p>
            )}
            {!modo ? (
              <>
                <BotonRecorrido
                  variante="patinar"
                  onClick={() => activarModo("patinando")}
                  disabled={guardando}
                  className="disabled:opacity-60"
                >
                  <span className="btn-logo btn-logo-patin" aria-hidden="true" />
                  {guardando ? "Guardando…" : "Patinando"}
                </BotonRecorrido>
                {rodadaActiva && rodadaActivableAhora && (
                  <BotonRecorrido
                    variante="patinar"
                    onClick={unirseARodadaActiva}
                    disabled={verificandoCercaniaRodada || guardando}
                    className="disabled:opacity-60"
                  >
                    <span className="btn-logo btn-logo-ruta" aria-hidden="true" />
                    Estoy en ruta
                  </BotonRecorrido>
                )}
              </>
            ) : (
              <ControlDescanso vertical>
                <BotonRecorrido
                  variante="finalizar"
                  onClick={finalizarModo}
                  disabled={guardando}
                  className="disabled:opacity-60"
                >
                  {guardando ? "Guardando…" : mapeado ? "Finalizar recorrido" : "Terminar de patinar"}
                </BotonRecorrido>
              </ControlDescanso>
            )}
          </PanelMapaAmpliado>
        )}
      </div>

      {!pantallaCompleta && modo && <CintaAhorroEnergia className="bg-bg-accent" />}

      {!pantallaCompleta && emergenciasActivas.length > 0 && (
        <div className="card -mx-4 border-fill-warning bg-red-700/10 px-3 py-3 text-xs text-fill-warning">
          🚨 {emergenciasActivas.length === 1 ? "Hay una emergencia activa" : `Hay ${emergenciasActivas.length} emergencias activas`} en el mapa.
        </div>
      )}

      {!pantallaCompleta && (
        <>
          {errorGeo && <p className="text-xs text-fill-warning">{errorGeo}</p>}
          {mensaje && (
            <p className="text-xs text-fill-warning">
              {mensaje}
              {limiteRutasAlcanzado && (
                <>
                  {" "}
                  <button
                    type="button"
                    onClick={() => setMostrarMisRutas(true)}
                    className="underline"
                  >
                    Ir a Mis rutas
                  </button>
                </>
              )}
            </p>
          )}

          {rodadaActiva && modo && (
            <p className="text-xs text-fill-success">
              Estás compartiendo tu ubicación para &quot;{rodadaActiva.titulo}&quot;.
            </p>
          )}

          <div className="card -mx-4 flex flex-col gap-2 px-3 py-4">
            <h2 className="text-sm font-semibold text-text-accent">Compartir mi ubicación</h2>
            {!modo ? (
              <>
                <p className="text-xs text-text-secondary">
                  Tu ubicación solo se usa mientras uno de estos modos está activo. Al finalizar,
                  desapareces del mapa y el GPS deja de usarse para esto.
                </p>
                {rodadaActiva && !rodadaActivableAhora && (
                  <p className="text-xs text-amber-text">
                    Confirmaste &quot;Voy&quot; a <strong>{rodadaActiva.titulo}</strong>. Podrás
                    compartir tu ubicación a partir de las {rodadaActiva.hora} (en{" "}
                    {rodadaFaltanMin} min).
                  </p>
                )}
                <div className="flex justify-center gap-2">
                  <BotonRecorrido
                    variante="patinar"
                    onClick={() => activarModo("patinando")}
                    disabled={guardando}
                    className="w-[48%] disabled:opacity-60"
                  >
                    <span className="btn-logo btn-logo-patin" aria-hidden="true" />
                    {guardando ? "Guardando…" : "Patinando"}
                  </BotonRecorrido>
                  {rodadaActiva && rodadaActivableAhora && (
                    <BotonRecorrido
                      variante="patinar"
                      onClick={unirseARodadaActiva}
                      disabled={verificandoCercaniaRodada || guardando}
                      className="w-[48%] disabled:opacity-60"
                    >
                      <span className="btn-logo btn-logo-ruta" aria-hidden="true" />
                      Estoy en ruta
                    </BotonRecorrido>
                  )}
                </div>
                {verificandoCercaniaRodada && (
                  <p className="text-center text-xs text-text-secondary">
                    Verificando tu cercanía al punto de encuentro...
                  </p>
                )}
              </>
            ) : (
              <>
                {!mapeado && (
                  <span className="flex items-center gap-1 self-center rounded-full border border-border px-2.5 py-0.5 text-xs text-text-secondary">
                    <IconRouteOff size={14} aria-hidden="true" />
                    Sin mapa
                  </span>
                )}
                {!posicion && (
                  <p className="text-xs text-text-secondary">Obteniendo tu ubicación por GPS...</p>
                )}
                <p className="text-center text-2xl font-bold text-text-accent">
                  {distanciaActualKm.toFixed(2)} <span className="text-sm font-normal">km recorridos</span>
                </p>
                <ControlDescanso>
                  <BotonRecorrido
                    variante="finalizar"
                    onClick={finalizarModo}
                    disabled={guardando}
                    className="disabled:opacity-60"
                  >
                    {guardando ? "Guardando…" : mapeado ? "Finalizar recorrido" : "Terminar de patinar"}
                  </BotonRecorrido>
                </ControlDescanso>
              </>
            )}
          </div>

          <PatinadoresActivosPanel
            patinadores={otros.filter((o) => o.modo === "patinando")}
          />
        </>
      )}

      {mostrarEditorEstado && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
          onClick={() => setMostrarEditorEstado(false)}
        >
          <div
            className="card flex w-full max-w-xs flex-col gap-3 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold text-text-accent">Tu estado en el mapa</h2>
            <textarea
              autoComplete="off"
              {...noAutofillEstado}
              value={textoEstadoForm}
              onChange={(e) => setTextoEstadoForm(e.target.value.slice(0, 50))}
              maxLength={50}
              rows={2}
              placeholder="Ej: Descansando 5 min ☕"
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
            />
            <p className="text-right text-[10px] text-text-muted">{textoEstadoForm.length}/50</p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={guardandoEstado || !textoEstadoForm.trim()}
                onClick={guardarEstadoMapa}
                className="btn-hero flex-1 rounded-app px-4 py-2 text-sm disabled:opacity-50"
              >
                Guardar
              </button>
              {miEstadoTexto && (
                <button
                  type="button"
                  disabled={guardandoEstado}
                  onClick={quitarEstadoMapa}
                  className="rounded-app border border-border px-4 py-2 text-sm text-fill-warning"
                >
                  Quitar
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMostrarEditorEstado(false)}
              className="text-xs text-text-secondary underline"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {reconocerA && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
          onClick={() => setReconocerA(null)}
        >
          <div
            className="card flex w-full max-w-xs flex-col gap-3 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold text-text-accent">
              Reconocimiento para {reconocerA.nombre}
            </h2>
            {reconocimientoEnviado ? (
              <p className="text-sm text-green-500">¡Reconocimiento enviado!</p>
            ) : (
              <>
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  {...noAutofillReconocimiento}
                  placeholder="Ej: Tremendo avance 💪"
                  value={textoReconocimiento}
                  maxLength={MAX_CARACTERES_RECONOCIMIENTO}
                  onChange={(e) => setTextoReconocimiento(e.target.value)}
                  className="rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
                />
                <p className="text-right text-[10px] text-text-muted">
                  {textoReconocimiento.length}/{MAX_CARACTERES_RECONOCIMIENTO}
                </p>
                <button
                  type="button"
                  disabled={enviandoReconocimiento || !textoReconocimiento.trim()}
                  onClick={enviarReconocimiento}
                  className="btn-hero rounded-app px-4 py-2 text-sm disabled:opacity-50"
                >
                  {enviandoReconocimiento ? "Enviando..." : "Reconocer"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setReconocerA(null)}
              className="text-xs text-text-secondary underline"
            >
              {reconocimientoEnviado ? "Cerrar" : "Cancelar"}
            </button>
          </div>
        </div>
      )}

      {clusterAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
          onClick={() => setClusterAbierto(null)}
        >
          <div
            className="card flex w-full max-w-xs flex-col gap-2 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold text-text-accent">
              {clusterAbierto.length} patinadores en esta zona
            </h2>
            <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
              {clusterAbierto.map((m) => (
                <FilaMiembroCluster
                  key={m.miembroId}
                  miembro={m}
                  onAbrirChat={(miembro) => {
                    setClusterAbierto(null);
                    abrirChatCon(miembro);
                  }}
                  onAbrirReconocimiento={(miembro) => {
                    setClusterAbierto(null);
                    abrirReconocimientoPara(miembro);
                  }}
                  onAbrirPerfil={(miembro) => {
                    setClusterAbierto(null);
                    abrirPerfilDe(miembro);
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setClusterAbierto(null)}
              className="text-xs text-text-secondary underline"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {mostrarPreguntaMapeo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">¿Quieres mapear tu ruta?</h2>
            {rutasMapeadas !== null && rutasMapeadas >= MAX_RUTAS_MAPEADAS && (
              <p className="text-xs text-amber-text">
                Mis rutas está llena: si mapeas, el trazado de esta ruta no se guardará.
              </p>
            )}
            {rutasMapeadas === MAX_RUTAS_MAPEADAS - 1 && (
              <p className="text-xs text-text-secondary">Te queda 1 espacio en Mis rutas.</p>
            )}
            <div className="flex flex-col gap-2">
              <BotonRecorrido variante="principal" onClick={() => responderMapeo(confirmarMapeoSi)}>
                <IconMap2 size={18} aria-hidden="true" />
                Sí, mapear ruta
              </BotonRecorrido>
              <BotonRecorrido variante="secundario" onClick={() => responderMapeo(confirmarMapeoNo)}>
                <IconRouteOff size={18} aria-hidden="true" />
                No, gracias
              </BotonRecorrido>
            </div>
          </div>
        </div>
      )}

      {/* Después de las preguntas del recorrido, nunca encima de ellas. */}
      {modo && !mostrarPreguntaMapeo && candidatasRodada.length === 0 && <VentanaAhorroEnergia />}

      {candidatasRodada.length === 1 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">
              Se detectó la rodada &quot;{candidatasRodada[0].titulo}&quot;. ¿Deseas unirte?
            </h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => unirseARodada(candidatasRodada[0].id)}
                className="btn-hero rounded-app px-4 py-2 text-sm"
              >
                Unirse
              </button>
              <button
                type="button"
                onClick={descartarCandidatasRodada}
                className="rounded-app border border-border px-4 py-2 text-sm text-text-primary"
              >
                Ahora no
              </button>
            </div>
          </div>
        </div>
      )}

      {candidatasRodada.length > 1 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">
              Hay varias rodadas cerca. ¿A cuál te uniste?
            </h2>
            <div className="flex flex-col gap-2">
              {candidatasRodada.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => unirseARodada(r.id)}
                  className="flex flex-col rounded-app border border-border px-3 py-2 text-left text-sm text-text-primary"
                >
                  <span>{r.titulo}</span>
                  <span className="text-xs text-text-secondary">
                    {r.hora ? `${r.hora} · ` : ""}
                    {r.distanciaKm} km
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={descartarCandidatasRodada}
                className="rounded-app border border-border px-4 py-2 text-sm text-text-secondary"
              >
                Ninguna es la mía
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarMisRutas && (
        <MisRutasPanel
          token={token}
          onClose={() => {
            setMostrarMisRutas(false);
          }}
        />
      )}

      {chatFlotante && (
        <ChatFlotante
          sala={chatFlotante.sala}
          nombreOtro={chatFlotante.nombre}
          fotoOtro={chatFlotante.fotoUrl}
          token={token}
          onClose={() => setChatFlotante(null)}
        />
      )}
    </div>
  );
}
