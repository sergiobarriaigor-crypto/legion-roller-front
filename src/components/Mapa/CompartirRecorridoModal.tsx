"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Camera, MediaTypeSelection, type MediaResult } from "@capacitor/camera";
import {
  IconShare,
  IconUpload,
  IconCube3dSphere,
  IconPhoto,
  IconTrash,
  IconMusic,
  IconVolume,
  IconVolumeOff,
  IconCirclePlus,
  IconPalette,
  IconChartBar,
  IconTag,
  IconCrop,
  IconPencil,
  IconCheck,
  IconMapPin,
  IconPlayerPlay,
  IconBuildingSkyscraper,
  IconWorld,
  IconShieldCheck,
} from "@tabler/icons-react";
import type { GrupoPerfil, InsigniaGrupo } from "@/lib/grupo";
import { cargarImagenComoDataUrl } from "@/lib/imagenDataUrl";
import { apiGet, apiUpload, apiPost, ApiError } from "@/lib/api";
import {
  generarTarjetaRecorrido,
  generarVideoRecorrido,
  DURACION_VIDEO_ESTIMADA_SEG,
  OPCIONES_TARJETA_DEFECTO,
  crearMiniaturaTarjeta,
  type DatosTarjetaRecorrido,
  type CacheMapaTarjeta,
  type EstiloMapaTarjeta,
  type FormatoTarjeta,
  type OpcionesTarjetaRecorrido,
  type PlantillaTarjeta,
  type StatsVisiblesTarjeta,
} from "@/lib/tarjetaRecorrido";
import { calcularInsignias } from "@/lib/insigniasRecorrido";
import { generarVideoRecorridoV2, type EtapaVideoRecorridoV2 } from "@/lib/video2dV2/generarVideoRecorridoV2";
import { verificarCompatibilidadV2 } from "@/lib/video2dV2/compatibilidadV2";
import {
  descartarTrabajoVideo,
  iniciarTrabajoVideo,
  marcarModalVideoVisible,
  useTrabajoVideo,
} from "@/lib/videoRecorridoTrabajo";
import { EditorEncuadreFoto } from "@/components/EditorEncuadreFoto";
import { VisorImagenCompleta } from "@/components/Mapa/VisorImagenCompleta";
import { VistaPreviaTrazado } from "@/components/Mapa/VistaPreviaTrazado";
import {
  solicitarFlyover,
  estadoFlyoverPorRecorrido,
  estadoFlyoverPorId,
  type EstadoFlyover,
  type EstiloFlyover,
} from "@/lib/flyover";
import { olvidarVideoPedido } from "@/lib/videosPedidos";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { formatearDuracionCorta } from "@/lib/duracion";
import { generarVideoImagenMusica, type VideoImagen } from "@/lib/videoImagenMusica";
import { compartirArchivoNativo } from "@/lib/compartirNativo";
import { useSession } from "@/context/SessionContext";
import { crearHistoria, MARCA_HISTORIA_DE_RUTA } from "@/lib/historias";
import { SelectorMusicaHistoria } from "@/components/Historias/SelectorMusicaHistoria";
import type { CancionHistoria } from "@/lib/musicaHistorias";

type Estado = "editando" | "publicando";
type Tab = "imagen" | "video" | "video3d";

// Máximo de "fotos en el mapa" para Video 2D V2 (ver fotosPinDataUrl) --
// mismo límite ya usado en overlayFase6.ts/fraccionesFotosRuta.
const LIMITE_FOTOS_PIN = 3;

const ETIQUETAS_ETAPA_VIDEO: Record<EtapaVideoRecorridoV2, string> = {
  preparando: "Preparando recorrido...",
  generando: "Generando video...",
  finalizando: "Finalizando...",
};

// Opciones de la pestaña Imagen (ver OpcionesTarjetaRecorrido en
// tarjetaRecorrido.ts).
const FORMATOS_TARJETA: { valor: FormatoTarjeta; etiqueta: string }[] = [
  { valor: "story", etiqueta: "Story 9:16" },
  { valor: "vertical", etiqueta: "Post 4:5" },
  { valor: "cuadrado", etiqueta: "Cuadrado 1:1" },
];
const PLANTILLAS_TARJETA: { valor: PlantillaTarjeta; etiqueta: string }[] = [
  { valor: "legion", etiqueta: "Legión" },
  { valor: "mapaCompleto", etiqueta: "Mapa completo" },
];
const ESTILOS_MAPA: { valor: EstiloMapaTarjeta; etiqueta: string }[] = [
  { valor: "satelite", etiqueta: "Satélite" },
  { valor: "oscuro", etiqueta: "Oscuro" },
  { valor: "calles", etiqueta: "Calles" },
];
const ESTADISTICAS_TARJETA: { clave: keyof StatsVisiblesTarjeta; etiqueta: string }[] = [
  { clave: "distancia", etiqueta: "Distancia" },
  { clave: "tiempo", etiqueta: "Tiempo" },
  { clave: "promedio", etiqueta: "Vel. promedio" },
  { clave: "maxima", etiqueta: "Vel. máxima" },
];

// Pestaña «Imagen»: cada botón redondo sobre la imagen abre un panel.
type Panel = "estilo" | "datos" | "extras" | "formato" | "musica" | "texto";
const PANELES: { valor: Panel; etiqueta: string; Icono: typeof IconPalette }[] = [
  { valor: "estilo", etiqueta: "Estilo", Icono: IconPalette },
  { valor: "formato", etiqueta: "Formato", Icono: IconCrop },
  { valor: "datos", etiqueta: "Datos", Icono: IconChartBar },
  { valor: "extras", etiqueta: "Extras", Icono: IconTag },
  { valor: "musica", etiqueta: "Música", Icono: IconMusic },
  { valor: "texto", etiqueta: "Título y comentario", Icono: IconPencil },
];
// Duraciones del video «imagen + canción».
const DURACIONES_VIDEO_IMAGEN = [10, 15, 30];
const CLASE_BOTON_FLOTANTE = "flex h-10 w-10 items-center justify-center rounded-full border border-border-accent";

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border px-3 py-1.5 text-xs ${
        activo ? "border-transparent bg-fill-primary font-semibold text-on-primary" : "border-border text-text-secondary"
      }`}
    >
      {children}
    </button>
  );
}

function FilaInterruptor({
  titulo,
  detalle,
  activo,
  onCambio,
}: {
  titulo: string;
  detalle?: string;
  activo: boolean;
  onCambio: (valor: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={() => onCambio(!activo)}
      className="flex items-center justify-between gap-3 py-1 text-left"
    >
      <span className="flex flex-col">
        <span className="text-xs text-text-primary">{titulo}</span>
        {detalle && <span className="text-[11px] text-text-secondary">{detalle}</span>}
      </span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full ${activo ? "bg-fill-primary" : "border border-border bg-surface-1"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full ${
            activo ? "right-0.5 bg-on-primary" : "left-0.5 bg-text-muted"
          }`}
        />
      </span>
    </button>
  );
}

export function CompartirRecorridoModal({
  datos,
  recorridoId,
  token,
  onClose,
  onPublicado,
  distanciaMaximaPreviaKm,
  tabInicial,
}: {
  datos: DatosTarjetaRecorrido;
  recorridoId: number;
  token: string | null;
  onClose: () => void;
  onPublicado?: () => void;
  // Pestaña con la que abre (la cinta global abre directo en "video").
  tabInicial?: Tab;
  // Distancia del recorrido más largo entre los otros del usuario -- solo
  // para la insignia "Tu recorrido más largo" de la tarjeta de imagen.
  distanciaMaximaPreviaKm?: number;
}) {
  const { sesion } = useSession();
  // Foto de perfil para la portada del video (ver generarVideo) -- no viaja
  // en la sesión (esa solo guarda nombre/rol/token), así que se pide una
  // vez al abrir el modal, igual que hace MapaView.tsx para su propio uso.
  const [miFotoUrl, setMiFotoUrl] = useState<string | null>(null);
  // Insignia del grupo de patines (ver «Mi grupo» en Editar perfil). Si la
  // persona la usa en su contenido, va en vez del logo de la Legión.
  const router = useRouter();
  const [grupo, setGrupo] = useState<InsigniaGrupo | null>(null);
  const [usarGrupo, setUsarGrupo] = useState(false);
  // «sin» = no ha puesto insignia: el botón «Grupo» lleva al perfil.
  const [estadoGrupo, setEstadoGrupo] = useState<"cargando" | "listo" | "sin">("cargando");
  useEffect(() => {
    if (!token) return;
    apiGet<{ fotoUrl: string | null; grupo?: GrupoPerfil }>("/perfil/mio", token)
      .then(async (p) => {
        setMiFotoUrl(p.fotoUrl);
        if (!p.grupo?.insigniaUrl) return setEstadoGrupo("sin");
        const insigniaDataUrl = await cargarImagenComoDataUrl(p.grupo.insigniaUrl);
        if (!insigniaDataUrl) return;
        setGrupo({ insigniaDataUrl, nombre: p.grupo.nombre });
        setUsarGrupo(p.grupo.enContenido);
        setEstadoGrupo("listo");
      })
      .catch(() => {});
  }, [token]);
  const grupoActivo = usarGrupo ? grupo : null;

  function alternarGrupo() {
    if (estadoGrupo === "sin") router.push("/perfil/editar");
    else setUsarGrupo((v) => !v);
  }

  const [titulo, setTitulo] = useState("");
  const [comentario, setComentario] = useState("");
  const noAutofillTitulo = useNoAutofill();
  const noAutofillComentario = useNoAutofill();
  // previewUrl = miniatura para la vista previa chica; previewCompletaUrl = la
  // tarjeta original a resolución completa (visor a pantalla completa).
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewCompletaUrl, setPreviewCompletaUrl] = useState<string | null>(null);
  const miniUrlRef = useRef<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [cargandoInicial, setCargandoInicial] = useState(true);
  const [estado, setEstado] = useState<Estado>("editando");
  const [error, setError] = useState("");
  // Solo importa para "video3d": ese caso hace un fetch() del mp4 (puede
  // pesar varios MB) antes de poder compartirlo -- sin este estado, el botón
  // no daba ninguna señal mientras tanto y parecía que "no hacía nada".
  const [compartiendo, setCompartiendo] = useState(false);
  const blobUrlRef = useRef<string | null>(null);
  const generacionIdRef = useRef(0);
  const primeraVezRef = useRef(true);

  // Video para redes sociales: es una pieza aparte (no depende de
  // título/comentario, que no se dibujan en la tarjeta), se genera una sola
  // vez bajo demanda al entrar a la pestaña "Video" — a diferencia de la
  // imagen no se regenera solo, porque tarda varios segundos reales.
  const [tab, setTab] = useState<Tab>(tabInicial ?? "imagen");
  // El video ya NO se genera con estado local de esta ventana: el trabajo vive
  // en videoRecorridoTrabajo.ts, así sigue corriendo si se cierra la ventana o
  // se navega por la app (la cinta global muestra el avance). Acá solo se lee,
  // y solo si el trabajo es de ESTE recorrido.
  const trabajoVideo = useTrabajoVideo();
  const trabajoEsMio = trabajoVideo.contexto?.recorridoId === recorridoId;
  const videoUrl = trabajoEsMio ? trabajoVideo.url : null;
  const videoBlob = trabajoEsMio ? trabajoVideo.blob : null;
  const generandoVideo = trabajoEsMio && trabajoVideo.estado === "generando";
  // Otro recorrido ya está generando su video: solo se genera uno a la vez.
  const otroVideoGenerando = !trabajoEsMio && trabajoVideo.estado === "generando";
  // Etapa simple de progreso (Preparando/Generando/Finalizando) -- ver
  // generarVideoRecorridoV2.ts. El motor clásico (V1, usado como fallback)
  // no reporta etapas propias, así que para ese camino se deja fija en
  // "generando" durante toda la espera.
  const etapaVideo = trabajoVideo.etapa;
  const porcentajeVideo = trabajoVideo.porcentaje;
  const errorVideo = trabajoEsMio && trabajoVideo.estado === "error" ? trabajoVideo.error : "";

  // Mientras esta ventana está abierta, la cinta y el aviso globales se ocultan.
  useEffect(() => {
    marcarModalVideoVisible(true);
    return () => marcarModalVideoVisible(false);
  }, []);
  // Fotos opcionales del video (nunca obligatorias, ver tarjetaRecorrido.ts)
  // -- se eligen ANTES de generar, en la pantalla de configuración de la
  // pestaña "Video". Las dos secciones son independientes entre sí (se puede
  // elegir una, la otra, ambas, o ninguna) pero ya no comparten el mismo
  // camino: "Foto de cierre" (0 o 1, a pantalla completa en el cuadro final)
  // sigue pasando por el editor de encuadre (arrastrar/zoom, ver
  // EditorEncuadreFoto, aspecto "vertical") antes de sumarse --
  // archivoEditandoFoto/tipoFotoEditando son del File crudo mientras ese
  // editor está abierto, ver manejarSeleccionFotoFinal/confirmarFotoEditada.
  // "Fotos en el mapa" (0 a 3) en cambio se leen directo como data URL (ver
  // manejarSeleccionFotoPin) sin pasar por ningún editor ni recorte
  // circular -- Video 2D V2 las dibuja con "contain" respetando su
  // proporción original.
  const [fotoFinalDataUrl, setFotoFinalDataUrl] = useState<string | null>(null);
  const [fotosPinDataUrl, setFotosPinDataUrl] = useState<string[]>([]);
  // Aviso cuando la selección múltiple de la galería trae más fotos de las
  // que quedan disponibles hasta LIMITE_FOTOS_PIN -- se recortan en vez de
  // rechazar toda la selección.
  const [avisoFotosPin, setAvisoFotosPin] = useState("");
  const [archivoEditandoFoto, setArchivoEditandoFoto] = useState<File | null>(null);
  const [tipoFotoEditando, setTipoFotoEditando] = useState<"final" | "pin" | null>(null);
  const inputFotoFinalRef = useRef<HTMLInputElement>(null);
  const inputFotoPinRef = useRef<HTMLInputElement>(null);

  // Música de fondo opcional para el video (mismo catálogo/selector que ya
  // usan las Historias, ver SelectorMusicaHistoria) -- se elige ANTES de
  // generar, igual que las fotos. Sin canción, el video sale mudo como
  // siempre.
  const [musicaElegida, setMusicaElegida] = useState<{ cancion: CancionHistoria; inicioSeg: number } | null>(null);
  const [mostrarSelectorMusica, setMostrarSelectorMusica] = useState(false);
  // La vista previa arranca silenciada (autoplay con audio suele bloquearlo
  // el navegador) -- este botón deja escuchar la mezcla real antes de
  // publicarla en cualquier lado.
  const [previewSilenciado, setPreviewSilenciado] = useState(true);

  // Publicar el video (a diferencia de la imagen, que solo tiene "Publicar
  // en Post") también puede ir a Historia -- estado aparte porque ambas
  // acciones son independientes entre sí (no se bloquean mutuamente).
  const [publicandoHistoria, setPublicandoHistoria] = useState(false);

  // Video 3D (flyover): a diferencia del video de arriba, se renderiza en el
  // servidor (navegador headless + MapLibre) porque muchos celulares no
  // soportan WebGL/GPU -- tarda 1-3 min, así que en vez de una barra de
  // progreso bloqueante se dispara el pedido y se hace polling del estado,
  // permitiendo que el usuario cierre el modal mientras tanto (el aviso de
  // "listo" llega igual por push).
  const [estadoFlyover, setEstadoFlyover] = useState<EstadoFlyover | null>(null);
  const [cargandoFlyover, setCargandoFlyover] = useState(false);
  const [errorFlyover, setErrorFlyover] = useState("");
  const [estiloFlyover, setEstiloFlyover] = useState<EstiloFlyover>("edificios");
  const pollingFlyoverRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flyoverGenerando =
    !!estadoFlyover && (estadoFlyover.estado === "pendiente" || estadoFlyover.estado === "procesando");
  const flyoverListo = estadoFlyover?.estado === "listo" && !!estadoFlyover.videoUrl;
  const flyoverError = estadoFlyover?.estado === "error";
  // El servidor solo informa pendiente / procesando / listo y la duración depende del
  // largo del recorrido: no se muestra un porcentaje inventado, sino una barra animada.

  // Opciones de la tarjeta de imagen (pestaña Imagen). Arrancan en lo que ya
  // se veía antes de existir las opciones: 4:5, plantilla Legión, satélite,
  // todas las estadísticas.
  // Arranca en Story; se cambia con el botón de formato.
  const [formato, setFormato] = useState<FormatoTarjeta>("story");
  const [plantilla, setPlantilla] = useState<PlantillaTarjeta>(OPCIONES_TARJETA_DEFECTO.plantilla);
  const [estiloMapa, setEstiloMapa] = useState<EstiloMapaTarjeta>(OPCIONES_TARJETA_DEFECTO.estiloMapa);
  const [rutaPorVelocidad, setRutaPorVelocidad] = useState(OPCIONES_TARJETA_DEFECTO.rutaPorVelocidad);
  const [ocultarExtremos, setOcultarExtremos] = useState(OPCIONES_TARJETA_DEFECTO.ocultarExtremos);
  // Casillas con el nombre de los lugares: activadas en la plantilla Legión
  // (donde antes el satélite traía sus propias etiquetas) y apagadas en Mapa
  // completo, que busca ser lo más limpio -- ver elegirPlantilla().
  const [etiquetasLugares, setEtiquetasLugares] = useState(true);
  const [statsVisibles, setStatsVisibles] = useState<StatsVisiblesTarjeta>(OPCIONES_TARJETA_DEFECTO.stats);
  const [mostrarInsignias, setMostrarInsignias] = useState(true);
  const [etiquetaVelMax, setEtiquetaVelMax] = useState(false);
  // La línea de descanso de la imagen (solo existe en recorridos con pausas).
  const [mostrarDescanso, setMostrarDescanso] = useState(true);
  // Foto propia como fondo de la imagen. Se queda en el teléfono: solo se usa
  // para dibujar la tarjeta.
  const [fotoFondo, setFotoFondo] = useState<string | null>(null);
  const [usarFoto, setUsarFoto] = useState(false);
  const inputFotoFondoRef = useRef<HTMLInputElement>(null);
  const [actualizandoTarjeta, setActualizandoTarjeta] = useState(false);
  // Visor a pantalla completa con zoom (tocar la imagen). Es solo una capa
  // encima: todo el estado de las opciones sigue en este componente.
  const [verImagenCompleta, setVerImagenCompleta] = useState(false);
  // Pestaña «Imagen»: panel de opciones abierto (null = ninguno).
  const [panel, setPanel] = useState<Panel | null>(null);
  // Mapas ya armados, mientras la ventana siga abierta.
  const [cacheMapa] = useState<CacheMapaTarjeta>(() => new Map());
  // Música de la pestaña «Imagen»: con el interruptor encendido, Compartir y
  // Publicar convierten la imagen en un video corto (ver videoImagenMusica.ts).
  const [musicaActiva, setMusicaActiva] = useState(false);
  // La canción se recuerda aunque se apague el interruptor.
  const [cancionImagen, setCancionImagen] = useState<{ cancion: CancionHistoria; inicioSeg: number } | null>(null);
  const musicaImagen = musicaActiva ? cancionImagen : null;
  const [duracionImagen, setDuracionImagen] = useState(15);
  const [eligiendoMusicaImagen, setEligiendoMusicaImagen] = useState(false);
  // Avance (0 a 100) mientras se crea el video.
  const [avanceVideoImagen, setAvanceVideoImagen] = useState<number | null>(null);
  const videoImagenRef = useRef<{ imagen: Blob; clave: string; video: VideoImagen } | null>(null);
  const abortarVideoImagenRef = useRef<AbortController | null>(null);
  // Cerrar la ventana a mitad de la grabación la cancela.
  useEffect(() => () => abortarVideoImagenRef.current?.abort(), []);

  // Devuelve null si se canceló o falló (el error queda a la vista).
  async function prepararVideoImagen(): Promise<VideoImagen | null> {
    if (!blob || !musicaImagen) return null;
    const clave = `${musicaImagen.cancion.id}|${musicaImagen.inicioSeg}|${duracionImagen}`;
    const guardado = videoImagenRef.current;
    if (guardado && guardado.imagen === blob && guardado.clave === clave) return guardado.video;
    const control = new AbortController();
    abortarVideoImagenRef.current = control;
    setPanel(null);
    setAvanceVideoImagen(0);
    try {
      const video = await generarVideoImagenMusica({
        imagen: blob,
        musicaUrl: musicaImagen.cancion.archivo,
        inicioSeg: musicaImagen.inicioSeg,
        duracionSeg: duracionImagen,
        onProgreso: setAvanceVideoImagen,
        senal: control.signal,
      });
      videoImagenRef.current = { imagen: blob, clave, video };
      return video;
    } catch {
      if (!control.signal.aborted) setError("No se pudo crear el video con música. Inténtalo de nuevo.");
      return null;
    } finally {
      setAvanceVideoImagen(null);
    }
  }

  // Arrastre de la barrita del panel de opciones (mismo gesto que la ventana).
  const [arrastrePanel, setArrastrePanel] = useState(0);
  const inicioArrastrePanelRef = useRef<number | null>(null);

  function iniciarCierrePanel(e: React.PointerEvent<HTMLButtonElement>) {
    inicioArrastrePanelRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moverCierrePanel(e: React.PointerEvent<HTMLButtonElement>) {
    if (inicioArrastrePanelRef.current === null) return;
    setArrastrePanel(Math.max(0, e.clientY - inicioArrastrePanelRef.current));
  }

  function soltarCierrePanel(e: React.PointerEvent<HTMLButtonElement>) {
    if (inicioArrastrePanelRef.current === null) return;
    const recorrido = e.clientY - inicioArrastrePanelRef.current;
    cancelarCierrePanel();
    if (recorrido > 40) setPanel(null);
  }

  function cancelarCierrePanel() {
    inicioArrastrePanelRef.current = null;
    setArrastrePanel(0);
  }

  const insigniasDisponibles = useMemo(
    () =>
      calcularInsignias({
        distanciaKm: datos.distanciaKm,
        duracionSeg: datos.duracionSeg,
        velocidadMaxima: datos.velocidadMaxima,
        distanciaMaximaPreviaKm,
      }).slice(0, 2),
    [datos.distanciaKm, datos.duracionSeg, datos.velocidadMaxima, distanciaMaximaPreviaKm],
  );

  const opcionesTarjeta = useMemo<OpcionesTarjetaRecorrido>(
    () => ({
      formato,
      plantilla,
      estiloMapa,
      rutaPorVelocidad,
      ocultarExtremos,
      etiquetasLugares,
      stats: statsVisibles,
      insignias: mostrarInsignias ? insigniasDisponibles : [],
      fotoFondo: usarFoto ? fotoFondo : null,
      etiquetaVelMax,
      insigniaGrupo: grupoActivo?.insigniaDataUrl ?? null,
    }),
    [
      grupoActivo,
      usarFoto,
      fotoFondo,
      etiquetaVelMax,
      formato,
      plantilla,
      estiloMapa,
      rutaPorVelocidad,
      ocultarExtremos,
      etiquetasLugares,
      statsVisibles,
      mostrarInsignias,
      insigniasDisponibles,
    ],
  );

  // Cada plantilla arranca con su valor por defecto de etiquetas (el usuario
  // puede cambiarlo después con el interruptor).
  function elegirPlantilla(nueva: PlantillaTarjeta) {
    setPlantilla(nueva);
    setEtiquetasLugares(nueva === "legion");
  }

  // Deslizar el encabezado hacia abajo cierra la ventana; si el recorrido del
  // dedo es corto, vuelve a su lugar.
  const [arrastre, setArrastre] = useState(0);
  const inicioArrastreRef = useRef<number | null>(null);

  function iniciarCierre(e: React.PointerEvent) {
    inicioArrastreRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moverCierre(e: React.PointerEvent) {
    if (inicioArrastreRef.current === null) return;
    setArrastre(Math.max(0, e.clientY - inicioArrastreRef.current));
  }

  function soltarCierre(e: React.PointerEvent) {
    if (inicioArrastreRef.current === null) return;
    const recorrido = e.clientY - inicioArrastreRef.current;
    inicioArrastreRef.current = null;
    if (recorrido > 100) onClose();
    else setArrastre(0);
  }

  function cancelarCierre() {
    inicioArrastreRef.current = null;
    setArrastre(0);
  }

  // Tocar «Foto»: la primera vez (o estando ya activa) abre la galería; si ya
  // había una elegida y se estaba viendo el mapa, solo vuelve a la foto.
  function tocarFoto() {
    if (fotoFondo && !usarFoto) setUsarFoto(true);
    else inputFotoFondoRef.current?.click();
  }

  function manejarSeleccionFotoFondo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    leerBlobComoDataUrl(archivo).then((dataUrl) => {
      if (!dataUrl) return;
      setFotoFondo(dataUrl);
      setUsarFoto(true);
    });
  }

  // Al menos una estadística tiene que quedar visible (una tarjeta sin
  // ninguna quedaría vacía): el último chip activo no se puede apagar.
  function alternarEstadistica(clave: keyof StatsVisiblesTarjeta) {
    setStatsVisibles((prev) => {
      const activas = Object.values(prev).filter(Boolean).length;
      if (prev[clave] && activas === 1) return prev;
      return { ...prev, [clave]: !prev[clave] };
    });
  }

  // Genera la tarjeta apenas se abre el modal (sin espera), y la vuelve a
  // generar cuando el usuario cambia cualquier opción, con un pequeño
  // debounce (por si toca varias seguidas). El título y el comentario ya no
  // están en las dependencias: no se dibujan en la imagen (viajan aparte,
  // como texto del post o del panel de compartir), así que regenerarla al
  // escribir era trabajo perdido. Mientras se regenera, la imagen anterior se
  // mantiene visible; recién se reemplaza cuando la nueva está lista, así
  // nunca queda en blanco.
  // Los nombres de lugar se piden a internet y pueden llegar con el editor ya
  // abierto (al entrar desde el fin de una patinada): la tarjeta se rehace.
  const claveLugares = [datos.sector, datos.ciudad, ...(datos.sectoresRuta ?? []).map((s) => s.nombre)].join("|");

  useEffect(() => {
    const demora = primeraVezRef.current ? 0 : 150;
    primeraVezRef.current = false;

    const timeoutId = setTimeout(() => {
      const idGeneracion = ++generacionIdRef.current;
      setActualizandoTarjeta(true);
      generarTarjetaRecorrido(mostrarDescanso ? datos : { ...datos, descanso: undefined }, opcionesTarjeta, cacheMapa)
        .then(async (nuevoBlob) => {
          if (generacionIdRef.current !== idGeneracion) return; // ya hay una más nueva en curso
          // Miniatura bien reducida para la vista previa (la imagen de 1600 px
          // achicada de golpe por el navegador se veía pixelada); el visor a
          // pantalla completa y lo que se comparte usan la original.
          const miniatura = await crearMiniaturaTarjeta(nuevoBlob);
          if (generacionIdRef.current !== idGeneracion) return;
          if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
          if (miniUrlRef.current) URL.revokeObjectURL(miniUrlRef.current);
          const url = URL.createObjectURL(nuevoBlob);
          blobUrlRef.current = url;
          const urlMini = miniatura ? URL.createObjectURL(miniatura) : null;
          miniUrlRef.current = urlMini;
          setBlob(nuevoBlob);
          setPreviewCompletaUrl(url);
          setPreviewUrl(urlMini ?? url);
          setError((e) => (e === "No se pudo generar la tarjeta del recorrido." ? "" : e));
        })
        .catch(() => {
          if (generacionIdRef.current === idGeneracion) {
            setError("No se pudo generar la tarjeta del recorrido.");
          }
        })
        .finally(() => {
          if (generacionIdRef.current === idGeneracion) {
            setCargandoInicial(false);
            setActualizandoTarjeta(false);
          }
        });
    }, demora);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opcionesTarjeta, mostrarDescanso, claveLugares]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      if (miniUrlRef.current) URL.revokeObjectURL(miniUrlRef.current);
      detenerPollingFlyover();
    };
  }, []);

  function detenerPollingFlyover() {
    if (pollingFlyoverRef.current) {
      clearInterval(pollingFlyoverRef.current);
      pollingFlyoverRef.current = null;
    }
  }

  function iniciarPollingFlyover(id: number) {
    detenerPollingFlyover();
    pollingFlyoverRef.current = setInterval(async () => {
      if (!token) return;
      try {
        const estado = await estadoFlyoverPorId(id, token);
        setEstadoFlyover(estado);
        if (estado.estado === "listo" || estado.estado === "error") {
          detenerPollingFlyover();
        }
      } catch {
        detenerPollingFlyover();
      }
    }, 4000);
  }

  async function consultarEstadoFlyoverInicial() {
    if (!token) return;
    setCargandoFlyover(true);
    try {
      const estado = await estadoFlyoverPorRecorrido(recorridoId, token);
      setEstadoFlyover(estado);
      if (estado && (estado.estado === "pendiente" || estado.estado === "procesando")) {
        iniciarPollingFlyover(estado.id);
      }
    } catch {
      // Sin video previo (o error de red) -- se deja en null, el usuario puede generar uno nuevo.
    } finally {
      setCargandoFlyover(false);
    }
  }

  // Si se entra directo a la pestaña 3D (desde la campana), hay que pedir el
  // estado igual que al tocarla.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tabInicial === "video3d") consultarEstadoFlyoverInicial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si el video 3D ya se está viendo aquí, la campana no tiene que avisarlo.
  useEffect(() => {
    if (tab === "video3d" && estadoFlyover?.estado === "listo") olvidarVideoPedido(estadoFlyover.id);
  }, [tab, estadoFlyover]);

  async function generarFlyover() {
    if (!token || cargandoFlyover) return;
    setCargandoFlyover(true);
    setErrorFlyover("");
    try {
      const estado = await solicitarFlyover(recorridoId, token, estiloFlyover);
      setEstadoFlyover(estado);
      if (estado.estado === "pendiente" || estado.estado === "procesando") {
        iniciarPollingFlyover(estado.id);
      }
    } catch (err) {
      setErrorFlyover(
        err instanceof ApiError ? err.message : "No se pudo iniciar la generación del video 3D.",
      );
    } finally {
      setCargandoFlyover(false);
    }
  }

  // Motor V2 (Video 2D V2, laboratorio /debug-video-v2 ya validado en
  // celular real) como motor activo, con V1 (tarjetaRecorrido.ts) como
  // respaldo temporal. Regla de fallback: si el preflight de compatibilidad
  // detecta algo incompatible ANTES de empezar (o si se pidió música y no
  // hay una combinación de video+audio realmente soportada), se usa V1
  // directamente y de forma transparente. Si en cambio V2 ya arrancó y
  // falla a mitad de generación, se muestra el error y el usuario puede
  // tocar "Generar video" de nuevo para reintentar V2 -- nunca se cae a V1
  // automáticamente después de un intento de V2 ya iniciado.
  //
  // La generación corre en videoRecorridoTrabajo.ts (fuera de esta ventana):
  // si se cierra la ventana o se navega por la app, sigue y la cinta global
  // muestra el avance. La lógica de qué motor usar no cambia.
  function generarVideo() {
    if (videoBlob || generandoVideo || otroVideoGenerando) return;
    const conMusica = !!musicaElegida;
    const fotoFinal = fotoFinalDataUrl ?? undefined;
    const fotosPin = fotosPinDataUrl.length ? fotosPinDataUrl : undefined;
    const musica = musicaElegida;
    const avatarUrl = miFotoUrl;
    const nombreUsuario = sesion?.nombre;
    const insigniaDelVideo = grupoActivo ?? undefined;
    void iniciarTrabajoVideo({ recorridoId, token, datos, distanciaMaximaPreviaKm }, async (control) => {
      const preflight = verificarCompatibilidadV2(conMusica);
      if (preflight.compatible) {
        const resultado = await generarVideoRecorridoV2(datos, {
          fotoFinalDataUrl: fotoFinal,
          fotosPinDataUrl: fotosPin,
          musicaUrl: musica?.cancion.archivo,
          musicaInicioSeg: musica?.inicioSeg,
          grupo: insigniaDelVideo,
          onEtapa: control.onEtapa,
          onDuracionEsperada: control.onDuracionEsperada,
        });
        return resultado.blob;
      }
      console.warn("[video-v2] preflight incompatible, usando V1:", preflight.motivo);
      control.onEtapa("generando");
      return generarVideoRecorrido(datos, {
        fotoFinalDataUrl: fotoFinal,
        fotosPinDataUrl: fotosPin,
        avatarUrl,
        nombreUsuario,
        musicaUrl: musica?.cancion.archivo,
        musicaInicioSeg: musica?.inicioSeg,
        grupo: insigniaDelVideo,
      });
    });
  }

  function generarVideoDeNuevo() {
    descartarTrabajoVideo();
  }

  // Ya NO pasa por EditorEncuadreFoto -- ese editor fuerza un recorte fijo
  // 9:16 (EXPORT_VERTICAL) que "cover"-recorta cualquier foto que no sea ya
  // vertical (hasta ~68% perdido en una foto horizontal 16:9). Se lee
  // directo como data URL, igual que ya hace manejarSeleccionFotoPin, y se
  // deja que dibujarFotoFinalV2() (overlayFase6.ts) haga su propio
  // "contain" ya implementado -- sin tocar ese archivo.
  function manejarSeleccionFotoFinal(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    leerBlobComoDataUrl(archivo).then((dataUrl) => {
      if (dataUrl) setFotoFinalDataUrl(dataUrl);
    });
  }

  // A diferencia de la foto de cierre, esta ya NO pasa por
  // EditorEncuadreFoto -- Video 2D V2 dibuja estas fotos con "contain"
  // dentro de una tarjeta fija de proporción propia (ver overlayFase6.ts),
  // respetando la orientación real de cada una; forzarlas antes a un
  // cuadrado 480x480 con máscara circular (pensado para el pin circular de
  // V1) le rompía la proporción a V2. V1 sigue funcionando igual con la
  // foto original sin tocar, porque dibujarPinFoto ya hace su propio
  // cover + clip circular en tiempo de dibujo (tarjetaRecorrido.ts).
  // Lee un Blob/File como data URL -- compartido por las dos vías de
  // selección (web: File crudo del <input>; nativa: Blob obtenido de
  // MediaResult.webPath vía fetch) para no duplicar la conversión.
  function leerBlobComoDataUrl(blob: Blob): Promise<string | null> {
    return new Promise((resolve) => {
      const lector = new FileReader();
      lector.onload = () => resolve(typeof lector.result === "string" ? lector.result : null);
      lector.onerror = () => resolve(null);
      lector.readAsDataURL(blob);
    });
  }

  // Mensaje de aviso cuando la cantidad recibida (de la galería, nativa o
  // web) supera el espacio disponible hasta LIMITE_FOTOS_PIN -- misma
  // redacción para las dos vías.
  function avisoRecorteFotosPin(cantidadRecibida: number, cantidadAceptada: number): string {
    if (cantidadRecibida <= cantidadAceptada) return "";
    if (cantidadAceptada === 0) return `Ya tenés el máximo de ${LIMITE_FOTOS_PIN} fotos.`;
    return `Se agregaron ${cantidadAceptada} foto${cantidadAceptada === 1 ? "" : "s"} -- el máximo es ${LIMITE_FOTOS_PIN}.`;
  }

  // Selección múltiple desde la galería del NAVEGADOR (<input type="file"
  // multiple>) -- acá no hay forma de limitar cuántas marca el usuario en
  // la propia pantalla del sistema (ver manejarSeleccionFotoPinNativa para
  // la vía nativa, que sí puede). Se lee cada archivo con su propio
  // FileReader (en paralelo) pero el orden final respeta el orden de
  // FileList (el mismo en que el usuario las marcó, hasta donde la API/
  // navegador lo garantice), porque Promise.all conserva el orden del
  // array de entrada sin importar cuál FileReader termine primero. Si
  // trae más fotos de las que quedan hasta LIMITE_FOTOS_PIN, se recortan
  // ANTES de leerlas (no se lee de más) y se avisa cuántas entraron.
  function manejarSeleccionFotoPin(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (archivos.length === 0) return;

    const espacioDisponible = Math.max(0, LIMITE_FOTOS_PIN - fotosPinDataUrl.length);
    const aLeer = archivos.slice(0, espacioDisponible);
    setAvisoFotosPin(avisoRecorteFotosPin(archivos.length, aLeer.length));
    if (aLeer.length === 0) return;

    Promise.all(aLeer.map((archivo) => leerBlobComoDataUrl(archivo))).then((dataUrls) => {
      const validas = dataUrls.filter((u): u is string => u !== null);
      setFotosPinDataUrl((prev) => [...prev, ...validas].slice(0, LIMITE_FOTOS_PIN));
    });
  }

  // Selección múltiple desde la galería NATIVA (Capacitor) -- a diferencia
  // del <input> web, Camera.chooseFromGallery() con allowMultipleSelection
  // + limit SÍ puede bloquear al usuario dentro de la propia pantalla del
  // selector para que no marque más del cupo (Android 13+/iOS; en
  // versiones más viejas el sistema puede ignorar `limit`, por eso igual
  // se recorta y avisa acá abajo como respaldo, mismo criterio que la vía
  // web). `chooseFromGallery` es la reemplazante no-deprecada de
  // `pickImages` en esta versión de @capacitor/camera (8.2.2) -- pickImages
  // sigue existiendo pero su propio tipo de opciones ya está marcado
  // @deprecated en el plugin.
  async function manejarSeleccionFotoPinNativa() {
    const espacioDisponible = Math.max(0, LIMITE_FOTOS_PIN - fotosPinDataUrl.length);
    if (espacioDisponible === 0) {
      setAvisoFotosPin(`Ya tenés el máximo de ${LIMITE_FOTOS_PIN} fotos.`);
      return;
    }

    let resultados: MediaResult[];
    try {
      const { results } = await Camera.chooseFromGallery({
        mediaType: MediaTypeSelection.Photo,
        allowMultipleSelection: true,
        limit: espacioDisponible,
      });
      resultados = results;
    } catch {
      // Cancelar el picker nativo rechaza la promesa -- mismo criterio ya
      // usado por elegirDeGaleriaNativa() en camaraNativa.ts: cualquier
      // error (cancelar o fallo real) se traga en silencio, sin distinguir
      // por texto de mensaje (no verificable de forma confiable entre
      // Android/iOS).
      return;
    }
    if (resultados.length === 0) return;

    const aLeer = resultados.slice(0, espacioDisponible);
    setAvisoFotosPin(avisoRecorteFotosPin(resultados.length, aLeer.length));

    const dataUrls = await Promise.all(
      aLeer.map(async (resultado) => {
        if (!resultado.webPath) return null;
        try {
          const blob = await (await fetch(resultado.webPath)).blob();
          return leerBlobComoDataUrl(blob);
        } catch {
          return null;
        }
      }),
    );
    const validas = dataUrls.filter((u): u is string => u !== null);
    setFotosPinDataUrl((prev) => [...prev, ...validas].slice(0, LIMITE_FOTOS_PIN));
  }

  function confirmarFotoEditada(dataUrl: string) {
    if (tipoFotoEditando === "final") {
      setFotoFinalDataUrl(dataUrl);
    } else {
      setFotosPinDataUrl((prev) => [...prev, dataUrl].slice(0, 3));
    }
    setArchivoEditandoFoto(null);
    setTipoFotoEditando(null);
  }

  function quitarFotoPin(indice: number) {
    setFotosPinDataUrl((prev) => prev.filter((_, i) => i !== indice));
    setAvisoFotosPin("");
  }

  function elegirTab(nuevoTab: Tab) {
    setTab(nuevoTab);
    if (nuevoTab === "video3d" && estadoFlyover === null && !cargandoFlyover) {
      consultarEstadoFlyoverInicial();
    }
  }

  async function publicarEnPost() {
    let esVideo = tab === "video";
    let archivo = esVideo ? videoBlob : blob;
    let extensionVideo = "webm";
    if (!token || !archivo) return;
    setEstado("publicando");
    setError("");
    if (tab === "imagen" && musicaImagen) {
      const video = await prepararVideoImagen();
      if (!video) {
        setEstado("editando");
        return;
      }
      esVideo = true;
      archivo = video.blob;
      extensionVideo = video.extension;
    }
    try {
      const nombreArchivo = esVideo
        ? `recorrido.${extensionVideo}`
        : archivo.type === "image/jpeg"
          ? "recorrido.jpg"
          : "recorrido.png";
      const subida = await apiUpload<{ url: string }>("/uploads", archivo, token, nombreArchivo);
      await apiPost(
        "/posts",
        {
          titulo: titulo.trim() || "Mi recorrido en Legión Roller",
          resena: comentario.trim() || "¡Otro recorrido completado! 🛼",
          ubicacion: datos.sector,
          ...(esVideo ? { tipo: "video", videoUrl: subida.url } : { fotos: [subida.url] }),
        },
        token,
      );
      onPublicado?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo publicar el recorrido.");
      setEstado("editando");
    }
  }

  // Pestaña "Video": sube el video generado. Pestaña "Imagen": sube la tarjeta
  // como foto de Historia; si hay música elegida se arma el mismo video corto
  // que usan "Compartir" y "Publicar" y se sube como video.
  async function compartirEnHistoria() {
    if (!token) return;
    setPublicandoHistoria(true);
    setError("");
    try {
      let archivo: Blob | null = null;
      let tipoHistoria: "foto" | "video" = "video";
      let nombreArchivo = "recorrido.webm";
      if (tab === "imagen") {
        if (musicaImagen) {
          const video = await prepararVideoImagen();
          if (video) {
            archivo = video.blob;
            nombreArchivo = `recorrido.${video.extension}`;
          }
        } else if (blob) {
          archivo = blob;
          tipoHistoria = "foto";
          nombreArchivo = blob.type === "image/jpeg" ? "recorrido.jpg" : "recorrido.png";
        }
      } else {
        archivo = videoBlob;
      }
      if (!archivo) return;
      const subida = await apiUpload<{ url: string }>("/uploads", archivo, token, nombreArchivo);
      await crearHistoria(
        {
          tipo: tipoHistoria,
          mediaUrl: subida.url,
          textoEstilo: tipoHistoria === "video" ? MARCA_HISTORIA_DE_RUTA : undefined,
          ubicacion: datos.sector,
        },
        token,
      );
      onPublicado?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo compartir en tu historia.");
    } finally {
      setPublicandoHistoria(false);
    }
  }

  async function compartirEnRedes() {
    setError("");
    setCompartiendo(true);
    try {
      await compartirEnRedesInterno();
    } finally {
      setCompartiendo(false);
    }
  }

  async function compartirEnRedesInterno() {
    let blobActivo: Blob | null;
    let nombreArchivo: string;
    let tipoArchivo: string;

    if (tab === "imagen" && musicaImagen) {
      const video = await prepararVideoImagen();
      if (!video) return;
      blobActivo = video.blob;
      nombreArchivo = `recorrido-legion-roller.${video.extension}`;
      tipoArchivo = video.blob.type;
    } else if (tab === "video3d") {
      if (!estadoFlyover?.videoUrl) return;
      try {
        const controlador = new AbortController();
        const idTimeout = setTimeout(() => controlador.abort(), 20000);
        try {
          const res = await fetch(estadoFlyover.videoUrl, { signal: controlador.signal });
          if (!res.ok) throw new Error("respuesta no OK");
          blobActivo = await res.blob();
        } finally {
          clearTimeout(idTimeout);
        }
      } catch {
        setError("No se pudo descargar el video 3D para compartir. Probá de nuevo.");
        return;
      }
      nombreArchivo = "recorrido-3d-legion-roller.mp4";
      tipoArchivo = "video/mp4";
    } else {
      const esVideo = tab === "video";
      blobActivo = esVideo ? videoBlob : blob;
      const esJpg = blob?.type === "image/jpeg";
      nombreArchivo = esVideo ? "recorrido-legion-roller.webm" : `recorrido-legion-roller.${esJpg ? "jpg" : "png"}`;
      tipoArchivo = esVideo ? "video/webm" : esJpg ? "image/jpeg" : "image/png";
    }
    if (!blobActivo) return;

    const archivo = new File([blobActivo], nombreArchivo, { type: tipoArchivo });
    const textoCompartir = [titulo.trim(), comentario.trim()].filter(Boolean).join("\n");

    // En la app nativa (Capacitor), la Web Share API y el fallback de
    // descarga de más abajo fallan en silencio -- ver compartirNativo.ts.
    if (Capacitor.isNativePlatform()) {
      try {
        await compartirArchivoNativo(archivo, { titulo: titulo || "Mi recorrido", texto: textoCompartir });
      } catch {
        setError("No se pudo compartir el archivo. Probá de nuevo.");
      }
      return;
    }

    try {
      if (
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [archivo] })
      ) {
        await navigator.share({ files: [archivo], title: titulo || "Mi recorrido", text: textoCompartir });
        return;
      }
    } catch {
      // el usuario canceló el panel de compartir, o el navegador lo rechazó: seguimos con la descarga
    }

    // Si no hay soporte para compartir archivos (navegador de escritorio, etc.),
    // descargamos el archivo para que el usuario lo comparta a mano.
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blobActivo);
    enlace.download = nombreArchivo;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  }

  const camposTexto = (
    <>
      <input
        type="text"
        autoComplete="off"
        {...noAutofillTitulo}
        placeholder="Título (opcional)"
        value={titulo}
        maxLength={60}
        onChange={(e) => setTitulo(e.target.value)}
        className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
      />
      <textarea
        autoComplete="off"
        {...noAutofillComentario}
        placeholder="Un breve comentario (opcional)"
        value={comentario}
        maxLength={140}
        rows={2}
        onChange={(e) => setComentario(e.target.value)}
        className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
      />
    </>
  );

  if (typeof document === "undefined") return null;

  // En un portal a <body>: así ocupa la pantalla completa de verdad, sin
  // quedar contenida por el panel de «Mis rutas» ni por el layout.
  return createPortal(
    // Pantalla completa, con el encabezado y las pestañas fijos arriba, el
    // contenido con scroll propio en el medio y los botones de compartir fijos
    // abajo. Se cierra deslizando hacia abajo la barrita de arriba.
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
      onClick={onClose}
    >
      <div
        className="card relative flex w-full max-w-md flex-col gap-3 overflow-hidden px-5 pb-4"
        style={{
          height: "100dvh",
          borderRadius: 0,
          transform: arrastre ? `translateY(${arrastre}px)` : undefined,
          transition: arrastre ? "none" : "transform 150ms",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="-mx-5 flex shrink-0 cursor-grab touch-none select-none flex-col gap-2 px-5 active:cursor-grabbing"
          style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
          onPointerDown={iniciarCierre}
          onPointerMove={moverCierre}
          onPointerUp={soltarCierre}
          onPointerCancel={cancelarCierre}
        >
          {/* El click sin puntero (teclado o lector de pantalla) también cierra. */}
          <button
            type="button"
            aria-label="Cerrar"
            onClick={(e) => {
              if (e.detail === 0) onClose();
            }}
            className="mx-auto flex h-5 w-24 items-center justify-center"
          >
            <span className="h-1.5 w-12 rounded-full bg-text-muted" />
          </button>
          <h2 className="text-sm font-semibold text-text-accent">Compartir recorrido</h2>
        </div>

        <div className="flex shrink-0 gap-1.5 rounded-app bg-surface-2 p-1">
          <button
            type="button"
            onClick={() => elegirTab("imagen")}
            className={`flex-1 rounded-app py-1.5 text-xs font-semibold ${
              tab === "imagen" ? "bg-fill-primary text-on-primary" : "text-text-secondary"
            }`}
          >
            Imagen
          </button>
          <button
            type="button"
            onClick={() => elegirTab("video")}
            className={`flex-1 rounded-app py-1.5 text-xs font-semibold ${
              tab === "video" ? "bg-fill-primary text-on-primary" : "text-text-secondary"
            }`}
          >
            Video
            {/* Aviso dentro de la ventana: el video sigue generándose aunque se
                mire otra pestaña. */}
            {generandoVideo && tab !== "video" && <span className="ml-1 font-normal">{porcentajeVideo} %</span>}
            {!generandoVideo && !!videoUrl && tab !== "video" && (
              <IconCheck size={12} className="ml-1 inline text-text-accent" />
            )}
          </button>
          <button
            type="button"
            onClick={() => elegirTab("video3d")}
            className={`flex flex-1 items-center justify-center gap-1 rounded-app py-1.5 text-xs font-semibold ${
              tab === "video3d" ? "bg-fill-primary text-on-primary" : "text-text-secondary"
            }`}
          >
            <IconCube3dSphere size={13} />
            3D
          </button>
        </div>

        {/* Contenido con scroll propio (entre las pestañas fijas de arriba y
            los botones fijos de abajo). */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {tab === "imagen" && (
          <>
            {/* La imagen ocupa el alto libre, con los botones de opciones
                encima. Un toque la abre en grande. */}
            <div className="relative min-h-[300px] flex-1">
              <button
                type="button"
                aria-label="Ver la imagen en grande"
                onClick={() => previewUrl && setVerImagenCompleta(true)}
                className="absolute inset-0 rounded-app bg-surface-2"
              >
                {!previewUrl && <span className="text-xs text-text-secondary">Generando tarjeta...</span>}
                {previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="Vista previa del recorrido"
                    className={`absolute left-2 top-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] object-contain object-top ${
                      actualizandoTarjeta ? "opacity-60" : ""
                    }`}
                  />
                )}
              </button>
              <div className="absolute right-1.5 top-1.5 flex flex-col gap-1.5">
                {PANELES.map(({ valor, etiqueta, Icono }) => (
                  <button
                    key={valor}
                    type="button"
                    aria-label={etiqueta}
                    aria-pressed={panel === valor}
                    onClick={() => setPanel(panel === valor ? null : valor)}
                    className={`${CLASE_BOTON_FLOTANTE} ${
                      panel === valor ? "bg-fill-primary text-on-primary" : "bg-black/70 text-text-accent"
                    }`}
                  >
                    <Icono size={19} />
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Grupo"
                  title="Grupo"
                  aria-pressed={!!grupoActivo}
                  onClick={alternarGrupo}
                  className={`${CLASE_BOTON_FLOTANTE} ${
                    grupoActivo ? "bg-fill-primary text-on-primary" : "bg-black/70 text-text-accent"
                  }`}
                >
                  <IconShieldCheck size={19} />
                </button>
              </div>
              {musicaImagen && avanceVideoImagen === null && (
                <span className="pointer-events-none absolute bottom-2 left-2 flex max-w-[70%] items-center gap-1 rounded-full border border-border-accent bg-black/70 px-2 py-1 text-[11px] text-text-accent">
                  <IconMusic size={12} className="shrink-0" />
                  <span className="truncate">{musicaImagen.cancion.nombre}</span>
                  <span className="shrink-0">· {duracionImagen} s</span>
                </span>
              )}
              {avanceVideoImagen !== null && (
                <span
                  role="status"
                  className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/80 px-3 py-1.5 text-xs text-white"
                >
                  Creando video… {avanceVideoImagen} %
                </span>
              )}
              {actualizandoTarjeta && previewUrl && (
                <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white">
                  Actualizando...
                </span>
              )}
              <input
                ref={inputFotoFondoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={manejarSeleccionFotoFondo}
              />
            </div>

          </>
        )}

        {/* Mientras se eligen fotos/música (antes de generar), el contenido ya
            no entra en 320px fijos -- en vez de recortarlo (overflow-hidden),
            se le da scroll propio para esta sub-pantalla, así "Generar video"
            nunca queda tapado sin forma de llegar a él. La vista previa real
            (video ya generado, 3D) sigue con su tamaño fijo normal. */}
        {tab === "video" && (
          // Opción C (inmersiva): la vista previa ocupa el alto libre; las tres
          // opciones (cierre, fotos en el mapa, música) quedan en una columna a
          // la derecha y «Generar video» al centro. Mientras se genera, el
          // trazado se va pintando según el avance (ver videoRecorridoTrabajo.ts).
          <div className="relative flex min-h-[340px] flex-1 flex-col overflow-hidden rounded-app bg-surface-2">
            {!videoUrl && (
              <>
                {/* Marca de agua con el logo de la Legión: llena el fondo y, mientras
                    se genera, respira suave (se apaga con «reducir movimiento»). Va
                    debajo del trazado, que sigue viéndose encima. */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-[26%] flex -translate-y-1/2 justify-center ${
                    generandoVideo ? "motion-safe:animate-pulse" : ""
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={grupoActivo?.insigniaDataUrl ?? "/logo-legion-roller-mini.png"}
                    alt=""
                    className="w-[46%] max-w-[190px] opacity-40"
                  />
                </div>
                <div className="absolute inset-0">
                  <VistaPreviaTrazado puntos={datos.puntos} progreso={generandoVideo ? porcentajeVideo : undefined} />
                </div>
              </>
            )}
            {videoUrl && (
              <>
                <video
                  src={videoUrl}
                  className="absolute inset-0 h-full w-full object-contain"
                  autoPlay
                  loop
                  muted={previewSilenciado}
                  playsInline
                />
                {musicaElegida && (
                  <button
                    type="button"
                    onClick={() => setPreviewSilenciado((s) => !s)}
                    aria-label={previewSilenciado ? "Activar sonido" : "Silenciar"}
                    className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"
                  >
                    {previewSilenciado ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
                  </button>
                )}
              </>
            )}

            <input ref={inputFotoFinalRef} type="file" accept="image/*" className="hidden" onChange={manejarSeleccionFotoFinal} />
            <input
              ref={inputFotoPinRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={manejarSeleccionFotoPin}
            />
            {archivoEditandoFoto && (
              <EditorEncuadreFoto
                archivo={archivoEditandoFoto}
                aspecto={tipoFotoEditando === "final" ? "vertical" : "circular"}
                onConfirmar={confirmarFotoEditada}
                onCancelar={() => {
                  setArchivoEditandoFoto(null);
                  setTipoFotoEditando(null);
                }}
              />
            )}

            {!videoUrl && (
              <div className="absolute left-2 top-2 flex gap-1.5 text-[11px] text-text-primary">
                <span className="rounded-md bg-surface-1/85 px-1.5 py-0.5">{datos.distanciaKm.toFixed(1).replace(".", ",")} km</span>
                <span className="rounded-md bg-surface-1/85 px-1.5 py-0.5">{formatearDuracionCorta(Math.max(1, Math.round(datos.duracionSeg / 60)))}</span>
              </div>
            )}

            {!videoUrl && !generandoVideo && !archivoEditandoFoto && (
              <>
                {/* Columna de opciones: un ícono distinto por opción, con el nombre
                    debajo, y una marca cuando ya hay algo elegido. */}
                <div className="absolute right-1.5 top-1.5 flex w-10 flex-col items-center gap-3">
                  <button
                    type="button"
                    disabled={!!fotoFinalDataUrl}
                    onClick={() => inputFotoFinalRef.current?.click()}
                    className="flex flex-col items-center gap-0.5 text-[11px] text-text-primary disabled:opacity-60"
                  >
                    <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-accent bg-surface-1/85 text-text-accent">
                      <IconPhoto size={19} />
                      {fotoFinalDataUrl && <IconCheck size={12} className="absolute -right-0.5 -top-0.5 rounded-full bg-fill-primary p-0.5 text-on-primary" />}
                    </span>
                    Cierre
                  </button>
                  <button
                    type="button"
                    disabled={fotosPinDataUrl.length >= LIMITE_FOTOS_PIN}
                    aria-label="Fotos en el mapa"
                    onClick={() =>
                      Capacitor.isNativePlatform() ? manejarSeleccionFotoPinNativa() : inputFotoPinRef.current?.click()
                    }
                    className="flex flex-col items-center gap-0.5 text-[11px] text-text-primary disabled:opacity-60"
                  >
                    <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-accent bg-surface-1/85 text-text-accent">
                      <IconMapPin size={19} />
                      {fotosPinDataUrl.length > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-fill-primary px-1 text-[10px] text-on-primary">
                          {fotosPinDataUrl.length}
                        </span>
                      )}
                    </span>
                    Mapa
                  </button>
                  <button
                    type="button"
                    disabled={!!musicaElegida}
                    onClick={() => setMostrarSelectorMusica(true)}
                    className="flex flex-col items-center gap-0.5 text-[11px] text-text-primary disabled:opacity-60"
                  >
                    <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-accent bg-surface-1/85 text-text-accent">
                      <IconMusic size={19} />
                      {musicaElegida && <IconCheck size={12} className="absolute -right-0.5 -top-0.5 rounded-full bg-fill-primary p-0.5 text-on-primary" />}
                    </span>
                    Música
                  </button>
                  <button
                    type="button"
                    aria-pressed={!!grupoActivo}
                    onClick={alternarGrupo}
                    className="flex flex-col items-center gap-0.5 text-[11px] text-text-primary"
                  >
                    <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-accent bg-surface-1/85 text-text-accent">
                      <IconShieldCheck size={19} />
                      {grupoActivo && <IconCheck size={12} className="absolute -right-0.5 -top-0.5 rounded-full bg-fill-primary p-0.5 text-on-primary" />}
                    </span>
                    Grupo
                  </button>
                </div>

                <div className="absolute inset-x-0 top-[42%] flex -translate-y-1/2 justify-center px-14">
                  <button
                    type="button"
                    onClick={generarVideo}
                    disabled={otroVideoGenerando}
                    className="btn-hero flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm disabled:opacity-50"
                  >
                    <IconPlayerPlay size={16} />
                    Generar video
                  </button>
                </div>

                <div className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
                  {avisoFotosPin && <p className="text-center text-xs text-fill-warning">{avisoFotosPin}</p>}
                  {errorVideo && <p className="text-center text-xs text-fill-warning">{errorVideo}</p>}
                  {otroVideoGenerando && (
                    <p className="text-center text-xs text-text-secondary">
                      Hay otro video generándose. Espera a que termine.
                    </p>
                  )}
                  {(fotoFinalDataUrl || fotosPinDataUrl.length > 0 || musicaElegida) && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {fotoFinalDataUrl && (
                        <div className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={fotoFinalDataUrl}
                            alt="Foto de cierre elegida"
                            className="h-10 w-10 rounded-app border border-border-accent object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setFotoFinalDataUrl(null)}
                            aria-label="Quitar foto de cierre"
                            className="absolute -right-1 -top-1 rounded-full bg-surface-2 p-0.5 text-text-secondary"
                          >
                            <IconTrash size={10} />
                          </button>
                        </div>
                      )}
                      {fotosPinDataUrl.map((foto, i) => (
                        <div key={i} className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={foto}
                            alt="Foto elegida"
                            className="h-10 w-10 rounded-full border border-border-accent object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => quitarFotoPin(i)}
                            aria-label="Quitar foto"
                            className="absolute -right-1 -top-1 rounded-full bg-surface-2 p-0.5 text-text-secondary"
                          >
                            <IconTrash size={10} />
                          </button>
                        </div>
                      ))}
                      {musicaElegida && (
                        <div className="flex items-center gap-1 rounded-full border border-border-accent bg-surface-1/85 px-2 py-1 text-[10px] text-text-accent">
                          <IconMusic size={12} />
                          <span className="max-w-[90px] truncate">{musicaElegida.cancion.nombre}</span>
                          <button
                            type="button"
                            onClick={() => setMusicaElegida(null)}
                            aria-label="Quitar música"
                            className="text-text-secondary"
                          >
                            <IconTrash size={10} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {tab === "video3d" && (
          // Mismo diseño que la pestaña «Video»: vista previa grande con el logo y el
          // trazado, estilos en una columna a la derecha y «Generar video 3D» al centro.
          // El video se arma en el servidor: aquí solo se pide y se consulta el estado,
          // y el aviso de «listo» llega por notificación aunque se cierre la ventana.
          <div className="relative flex min-h-[340px] flex-1 flex-col overflow-hidden rounded-app bg-surface-2">
            {!flyoverListo && (
              <>
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-[26%] flex -translate-y-1/2 justify-center ${
                    flyoverGenerando ? "motion-safe:animate-pulse" : ""
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-legion-roller-mini.png" alt="" className="w-[46%] max-w-[190px] opacity-40" />
                </div>
                <div className="absolute inset-0">
                  <VistaPreviaTrazado puntos={datos.puntos} />
                </div>
                <div className="absolute left-2 top-2 flex gap-1.5 text-[11px] text-text-primary">
                  <span className="rounded-md bg-surface-1/85 px-1.5 py-0.5">{datos.distanciaKm.toFixed(1).replace(".", ",")} km</span>
                  <span className="rounded-md bg-surface-1/85 px-1.5 py-0.5">{formatearDuracionCorta(Math.max(1, Math.round(datos.duracionSeg / 60)))}</span>
                </div>
              </>
            )}
            {flyoverListo && estadoFlyover?.videoUrl && (
              <video
                src={estadoFlyover.videoUrl}
                className="absolute inset-0 h-full w-full object-contain"
                autoPlay
                loop
                muted
                playsInline
              />
            )}
            {cargandoFlyover && !flyoverGenerando && !flyoverListo && (
              <p className="absolute inset-x-0 top-[42%] -translate-y-1/2 px-14 text-center text-xs text-text-secondary">
                Un momento...
              </p>
            )}
            {!flyoverListo && !flyoverGenerando && !cargandoFlyover && (
              <>
                <div className="absolute right-1.5 top-1.5 flex w-10 flex-col items-center gap-3">
                  {(
                    [
                      ["edificios", "Edificios", IconBuildingSkyscraper, "Edificios 3D"],
                      ["satelital", "Satelital", IconWorld, "Satelital"],
                    ] as const
                  ).map(([id, nombre, Icono, etiquetaAria]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={estiloFlyover === id}
                      aria-label={etiquetaAria}
                      onClick={() => setEstiloFlyover(id)}
                      className="flex flex-col items-center gap-0.5 text-[11px] text-text-primary"
                    >
                      <span
                        className={`relative flex h-10 w-10 items-center justify-center rounded-full border border-border-accent ${
                          estiloFlyover === id ? "bg-fill-primary text-on-primary" : "bg-surface-1/85 text-text-accent"
                        }`}
                      >
                        <Icono size={19} />
                      </span>
                      {nombre}
                    </button>
                  ))}
                </div>

                <div className="absolute inset-x-0 top-[42%] flex -translate-y-1/2 justify-center px-14">
                  <button
                    type="button"
                    onClick={generarFlyover}
                    className="btn-hero flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm"
                  >
                    <IconPlayerPlay size={16} />
                    {flyoverError || errorFlyover ? "Reintentar" : "Generar video 3D"}
                  </button>
                </div>

                <div className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
                  {errorFlyover && <p className="text-center text-xs text-fill-warning">{errorFlyover}</p>}
                  {flyoverError && (
                    <>
                      <p className="text-center text-xs text-fill-warning">No se pudo generar el video 3D.</p>
                      {estadoFlyover?.errorMsg && (
                        // El motivo real queda al final del mensaje técnico, por eso se
                        // recorta desde el final y va plegado.
                        <details className="w-full">
                          <summary className="cursor-pointer text-center text-[11px] text-text-muted">Detalle técnico</summary>
                          <pre className="mt-1 max-h-24 w-full overflow-y-auto whitespace-pre-wrap break-words rounded-app bg-surface-1/85 p-2 text-left text-[10px] text-text-muted">
                            {estadoFlyover.errorMsg.slice(-800)}
                          </pre>
                        </details>
                      )}
                    </>
                  )}
                  {!errorFlyover && !flyoverError && (
                    <p className="text-center text-[11px] text-text-secondary">
                      Se genera en el servidor. Te avisaremos con una notificación cuando esté listo: puedes seguir navegando por la app y usar otras apps del celular.
                    </p>
                  )}
                  {/* Solo se guarda un video 3D por persona: el nuevo reemplaza al anterior
                      cuando termina bien, y cada video dura 7 días. */}
                  <p className="text-center text-[11px] font-semibold text-text-accent">
                    Al generar un video 3D nuevo se reemplaza el anterior. Cada video se conserva 7 días.
                  </p>
                </div>
              </>
            )}
          </div>
        )}
        {/* Una vez que hay un video "listo" para esta ruta, esa pestaña
            siempre muestra ese video de entrada (ver arriba) -- sin este
            link no había forma de volver a elegir estilo y generar el otro,
            solo se podía ver el que ya existía. */}
        {tab === "video3d" && estadoFlyover?.estado === "listo" && (
          <button
            type="button"
            onClick={() => setEstadoFlyover(null)}
            className="self-center text-[11px] text-text-secondary underline"
          >
            Generar en otro estilo
          </button>
        )}
        {tab === "video" && videoUrl && (
          <button
            type="button"
            onClick={generarVideoDeNuevo}
            className="self-center text-[11px] text-text-secondary underline"
          >
            Generar de nuevo
          </button>
        )}

        {tab === "video3d" && flyoverListo && (
          <details className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer text-xs text-text-secondary">Título y comentario (opcional)</summary>
            <div className="mt-2 flex flex-col gap-3">{camposTexto}</div>
          </details>
        )}
        {tab === "video" && videoUrl && (
          <details className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer text-xs text-text-secondary">Título y comentario (opcional)</summary>
            <div className="mt-2 flex flex-col gap-3">{camposTexto}</div>
          </details>
        )}
        </div>

        {/* Botones fijos abajo: siempre a la vista, sin importar cuánto
            scroll haya arriba. */}
        <div className="flex shrink-0 flex-col gap-2">
          {error && <p className="text-xs text-fill-warning">{error}</p>}

          {tab === "imagen" && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={
                  compartiendo || publicandoHistoria || estado === "publicando" || cargandoInicial || !blob || actualizandoTarjeta
                }
                onClick={compartirEnRedes}
                className="btn-hero flex flex-1 flex-col items-center justify-center gap-0.5 px-2 py-2 text-xs disabled:opacity-40"
              >
                <IconShare size={18} />
                {compartiendo ? "Preparando..." : actualizandoTarjeta ? "Actualizando..." : "Compartir"}
              </button>
              <button
                type="button"
                disabled={
                  estado === "publicando" || compartiendo || publicandoHistoria || cargandoInicial || !blob || actualizandoTarjeta
                }
                onClick={publicarEnPost}
                className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-app border border-border-accent px-2 py-2 text-xs text-text-accent disabled:opacity-40"
              >
                <IconUpload size={18} />
                {estado === "publicando" ? "Publicando..." : "Post"}
              </button>
              <button
                type="button"
                disabled={
                  publicandoHistoria || estado === "publicando" || compartiendo || cargandoInicial || !blob || actualizandoTarjeta
                }
                onClick={compartirEnHistoria}
                className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-app border border-border-accent px-2 py-2 text-xs text-text-accent disabled:opacity-40"
              >
                <IconCirclePlus size={18} />
                {publicandoHistoria ? "Compartiendo..." : "Historia"}
              </button>
            </div>
          )}
          {tab === "video" && generandoVideo && (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-xs text-text-secondary">
                <span>{ETIQUETAS_ETAPA_VIDEO[etapaVideo]}</span>
                <span className="text-base font-semibold text-text-accent">{porcentajeVideo} %</span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={porcentajeVideo}
                aria-label="Avance del video"
                className="h-2 overflow-hidden rounded-full bg-surface-2"
              >
                <div className="h-2 rounded-full bg-fill-primary" style={{ width: `${porcentajeVideo}%` }} />
              </div>
              <p className="text-[11px] text-text-secondary">
                Puedes seguir usando la app. Te avisamos cuando esté listo. Mantén la app abierta: si la cierras, se pausa.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-app border border-border-accent px-3 py-2 text-xs text-text-accent"
              >
                Seguir navegando
              </button>
            </div>
          )}
          {tab === "video" && !generandoVideo && (
            <div className="flex flex-col gap-1.5">
              {!videoUrl && !otroVideoGenerando && (
                <p className="text-center text-[11px] text-text-secondary">Genera el video y compártelo desde aquí</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={compartiendo || !videoBlob}
                  onClick={compartirEnRedes}
                  className="btn-hero flex flex-1 flex-col items-center justify-center gap-0.5 px-2 py-2 text-xs disabled:opacity-40"
                >
                  <IconShare size={18} />
                  {compartiendo ? "Preparando..." : "Compartir"}
                </button>
                <button
                  type="button"
                  disabled={estado === "publicando" || !videoBlob}
                  onClick={publicarEnPost}
                  className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-app border border-border-accent px-2 py-2 text-xs text-text-accent disabled:opacity-40"
                >
                  <IconUpload size={18} />
                  {estado === "publicando" ? "Publicando..." : "Post"}
                </button>
                <button
                  type="button"
                  disabled={publicandoHistoria || !videoBlob}
                  onClick={compartirEnHistoria}
                  className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-app border border-border-accent px-2 py-2 text-xs text-text-accent disabled:opacity-40"
                >
                  <IconCirclePlus size={18} />
                  {publicandoHistoria ? "Compartiendo..." : "Historia"}
                </button>
              </div>
            </div>
          )}
          {tab === "video3d" && flyoverGenerando && (
            <div className="flex flex-col gap-2">
              <div className="text-xs text-text-secondary">Generando tu video 3D en el servidor</div>
              <div
                role="progressbar"
                aria-label="Generando el video 3D"
                className="h-2 overflow-hidden rounded-full bg-surface-2"
              >
                <div className="barra-indeterminada h-2 w-2/5 rounded-full bg-fill-primary" />
              </div>
              <p className="text-[11px] text-text-secondary">
                Puede tardar varios minutos según el largo del recorrido. Te avisaremos con una notificación cuando esté
                listo: puedes seguir navegando por la app y usar otras apps del celular.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-app border border-border-accent px-3 py-2 text-xs text-text-accent"
              >
                Seguir navegando
              </button>
            </div>
          )}
          {tab === "video3d" && !flyoverGenerando && (
            <button
              type="button"
              disabled={compartiendo || !flyoverListo}
              onClick={compartirEnRedes}
              className="btn-hero flex flex-col items-center justify-center gap-0.5 px-2 py-2 text-xs disabled:opacity-40"
            >
              <IconShare size={18} />
              {compartiendo ? "Preparando..." : "Compartir"}
            </button>
          )}
        </div>
        {/* Panel que sube desde abajo, encima de la imagen y los botones: así
            la imagen no cambia de tamaño. Se cierra deslizando la barrita. */}
        {tab === "imagen" && panel && (
          <div
            className={`absolute inset-x-0 bottom-0 z-10 flex max-h-[55%] flex-col rounded-t-2xl border-t border-border-accent bg-surface-2 starting:translate-y-full ${
              arrastrePanel ? "" : "transition-[translate,transform] duration-200"
            }`}
            style={{ transform: arrastrePanel ? `translateY(${arrastrePanel}px)` : undefined }}
          >
            <button
              type="button"
              aria-label="Cerrar panel"
              onClick={(e) => {
                if (e.detail === 0) setPanel(null);
              }}
              onPointerDown={iniciarCierrePanel}
              onPointerMove={moverCierrePanel}
              onPointerUp={soltarCierrePanel}
              onPointerCancel={cancelarCierrePanel}
              className="flex h-8 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
            >
              <span className="h-1.5 w-12 rounded-full bg-text-muted" />
            </button>
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto px-5 pb-5">
                {panel === "estilo" && (
                  <>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {PLANTILLAS_TARJETA.map((p) => (
                        <Chip
                          key={p.valor}
                          activo={!usarFoto && plantilla === p.valor}
                          onClick={() => {
                            setUsarFoto(false);
                            elegirPlantilla(p.valor);
                          }}
                        >
                          {p.etiqueta}
                        </Chip>
                      ))}
                      <Chip activo={usarFoto} onClick={tocarFoto}>
                        {usarFoto ? "Foto · cambiar" : "Foto"}
                      </Chip>
                    </div>
                    {!usarFoto && (
                      <>
                        <span className="text-center text-[11px] text-text-secondary">Mapa</span>
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {ESTILOS_MAPA.map((m) => (
                            <Chip key={m.valor} activo={estiloMapa === m.valor} onClick={() => setEstiloMapa(m.valor)}>
                              {m.etiqueta}
                            </Chip>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
                {panel === "datos" && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {ESTADISTICAS_TARJETA.map((s) => (
                      <FilaInterruptor
                        key={s.clave}
                        titulo={s.etiqueta}
                        activo={statsVisibles[s.clave]}
                        onCambio={() => alternarEstadistica(s.clave)}
                      />
                    ))}
                    {datos.descanso && (
                      <FilaInterruptor titulo="Descanso" activo={mostrarDescanso} onCambio={setMostrarDescanso} />
                    )}
                  </div>
                )}
                {panel === "extras" && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <FilaInterruptor
                      titulo="Etiqueta vel. máx."
                      activo={etiquetaVelMax}
                      onCambio={setEtiquetaVelMax}
                    />
                    {datos.sectoresRuta && datos.sectoresRuta.length > 0 && (
                      <FilaInterruptor
                        titulo="Lugares"
                        detalle={
                          usarFoto || estiloMapa === "satelite" ? undefined : "El mapa ya trae nombres"
                        }
                        activo={etiquetasLugares}
                        onCambio={setEtiquetasLugares}
                      />
                    )}
                    {insigniasDisponibles.length > 0 && (
                      <FilaInterruptor
                        titulo="Insignias"
                        activo={mostrarInsignias}
                        onCambio={setMostrarInsignias}
                      />
                    )}
                    <FilaInterruptor titulo="Ruta por velocidad" activo={rutaPorVelocidad} onCambio={setRutaPorVelocidad} />
                    <FilaInterruptor titulo="Ocultar inicio y fin" activo={ocultarExtremos} onCambio={setOcultarExtremos} />
                  </div>
                )}
                {panel === "formato" && (
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {FORMATOS_TARJETA.map((f) => (
                      <Chip key={f.valor} activo={formato === f.valor} onClick={() => setFormato(f.valor)}>
                        {f.etiqueta}
                      </Chip>
                    ))}
                  </div>
                )}
                {panel === "musica" && (
                  <>
                    <FilaInterruptor
                      titulo="Música"
                      activo={musicaActiva}
                      onCambio={(activa) => {
                        setMusicaActiva(activa);
                        if (activa && !cancionImagen) setEligiendoMusicaImagen(true);
                      }}
                    />
                    {musicaImagen && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEligiendoMusicaImagen(true)}
                          className="flex min-w-0 items-center gap-2 rounded-app border border-border-accent px-3 py-2 text-left text-xs text-text-accent"
                        >
                          <IconMusic size={16} className="shrink-0" />
                          <span className="truncate">{musicaImagen.cancion.nombre}</span>
                          <span className="ml-auto shrink-0 text-text-secondary">Cambiar</span>
                        </button>
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="text-[11px] text-text-secondary">Duración</span>
                          {DURACIONES_VIDEO_IMAGEN.map((s) => (
                            <Chip key={s} activo={duracionImagen === s} onClick={() => setDuracionImagen(s)}>
                              {s} s
                            </Chip>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
                {panel === "texto" && camposTexto}
            </div>
          </div>
        )}
      </div>
      {/* Pantalla completa propia (mismo motivo que EditorEncuadreFoto): si
          esto se anidara dentro de la caja de 320px de la vista previa,
          quedaría cortado y sin forma de llegar al botón de confirmar --
          ver el bug que ya resolvimos ahí. El z-[60] lo pone por encima del
          backdrop del modal (z-50) sin depender del orden en el DOM. */}
      {verImagenCompleta && previewUrl && tab === "imagen" && (
        <VisorImagenCompleta
          src={previewCompletaUrl ?? previewUrl}
          alt="Vista previa del recorrido a pantalla completa"
          actualizando={actualizandoTarjeta}
          onCerrar={() => setVerImagenCompleta(false)}
        />
      )}
      {eligiendoMusicaImagen && (
        <div className="fixed inset-0 z-[60]" onClick={(e) => e.stopPropagation()}>
          <SelectorMusicaHistoria
            duracionHistoriaSeg={duracionImagen}
            onSeleccionar={(cancion, inicioSeg) => {
              setCancionImagen({ cancion, inicioSeg });
              setEligiendoMusicaImagen(false);
            }}
            onCerrar={() => {
              setEligiendoMusicaImagen(false);
              // Sin canción elegida el interruptor vuelve a quedar apagado.
              if (!cancionImagen) setMusicaActiva(false);
            }}
          />
        </div>
      )}
      {mostrarSelectorMusica && (
        <div className="fixed inset-0 z-[60]" onClick={(e) => e.stopPropagation()}>
          <SelectorMusicaHistoria
            duracionHistoriaSeg={DURACION_VIDEO_ESTIMADA_SEG}
            onSeleccionar={(cancion, inicioSeg) => {
              setMusicaElegida({ cancion, inicioSeg });
              setMostrarSelectorMusica(false);
            }}
            onCerrar={() => setMostrarSelectorMusica(false)}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}
