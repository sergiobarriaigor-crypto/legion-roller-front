"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBell,
  IconBellOff,
  IconCheck,
  IconChevronLeft,
  IconCloud,
  IconCopy,
  IconDots,
  IconInfoCircle,
  IconMicrophone,
  IconMoodSmile,
  IconPaperclip,
  IconPhoto,
  IconPin,
  IconPinnedOff,
  IconSend,
  IconX,
} from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { apiGet, apiUploadConProgreso, ApiError } from "@/lib/api";
import { comprimirFotoChat } from "@/lib/comprimirImagen";
import { obtenerSocket } from "@/lib/socket";
import { tiempoTranscurrido } from "@/lib/tiempo";
import { pushDisponible, estaSuscrito } from "@/lib/push";
import { Capacitor } from "@capacitor/core";
import { estaSuscritoNativo } from "@/lib/pushNativo";
import type { PuntoGps } from "@/lib/geo";
import {
  actualizarSilenciado,
  estadoDeMiembro,
  fijarMensaje,
  mensajesFijados,
  obtenerSilenciado,
  type Conversaciones,
  type EstadoMiembro,
  type EventoFijado,
  type EventoPresencia,
  type MensajeChat,
  type MensajeFijado,
  type MiembroSimple,
} from "@/lib/chat";
import { useConversacion } from "@/hooks/useConversacion";
import { useSetChatHeader } from "@/context/ChatHeaderContext";
import { BurbujaMensaje } from "@/components/Chat/BurbujaMensaje";
import { SelectorReenviarMensaje } from "@/components/Chat/SelectorReenviarMensaje";
import { SelectorEmojiMensaje } from "@/components/Chat/SelectorEmojiMensaje";
import { SelectorUbicacionChat } from "@/components/Chat/SelectorUbicacionChat";
import { SelectorRutaMensaje } from "@/components/Chat/SelectorRutaMensaje";
import { VisorClima } from "@/components/Chat/VisorClima";
import { AlbumChatPanel } from "@/components/Chat/AlbumChatPanel";
import { CrearEncuestaModal } from "@/components/Chat/CrearEncuestaModal";
import { NormasChatGrupal } from "@/components/Chat/NormasChatGrupal";
import { DenunciarMensajeSheet } from "@/components/Chat/DenunciarMensajeSheet";
import { ModerarMensajeSheet } from "@/components/Chat/ModerarMensajeSheet";
import { aceptarNormasChat, estadoConvivencia, mensajeDeError } from "@/lib/convivencia";
import { useGrabadorAudio, soportaGrabarAudio } from "@/components/Chat/GrabadorNotaVoz";
import { PanelGrabacion } from "@/components/Chat/PanelGrabacion";
import { CamaraHistoria, soportaCamaraEnVivo } from "@/components/Historias/CamaraHistoria";
import { Avatar } from "@/components/Avatar";
import { useNoAutofill } from "@/lib/useNoAutofill";

const MS_PAUSA_ESCRIBIENDO = 2000;
const IMAGEN_CHAT_GRUPAL = "/avatar-chat-grupal.png";
// Alto máximo del campo de texto antes de que empiece a scrollear por dentro
// en vez de seguir creciendo (~5-6 líneas).
const ALTURA_MAX_TEXTAREA = 120;
// Mismo criterio que las notas de voz (2 min) e Historias (30s): un tope
// razonable para no depender solo del límite de tamaño de /uploads (40MB),
// que con buena calidad de cámara se puede alcanzar en pocos segundos.
const DURACION_MAX_VIDEO_CHAT_SEG = 60;

// Lee la duración real del video antes de subirlo (igual que CamaraHistoria/
// SelectorMusicaHistoria hacen con audio): un <video> descartable con la
// metadata basta, no hace falta reproducirlo.
function leerDuracionVideo(archivo: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer el video"));
    };
    video.src = url;
  });
}

interface OtroParticipante {
  id: number;
  nombre: string;
  fotoUrl: string | null;
}

function formatearReloj(segundos: number): string {
  const min = Math.floor(segundos / 60);
  const seg = segundos % 60;
  return `${min}:${String(seg).padStart(2, "0")}`;
}

function lineaEstado(estado: EstadoMiembro | null): string | null {
  if (!estado) return null;
  if (estado.patinando === "patinando") return "Patinando ahora";
  if (estado.patinando === "ruta") return "En ruta";
  if (estado.enLinea) return "En línea";
  if (estado.ultimaConexion) return `Últ. conexión ${tiempoTranscurrido(estado.ultimaConexion)}`;
  return null;
}

export default function ConversacionPage() {
  const params = useParams<{ sala: string }>();
  const sala = params.sala;
  // Desde el botón «Enviar mensaje» de un perfil, la flecha vuelve a ese perfil.
  const desdePerfil = useSearchParams().get("desde") === "perfil";
  const router = useRouter();
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const propioId = sesion?.id ?? null;
  const esAdmin = sesion?.rol === "admin";

  const [titulo, setTitulo] = useState("Chat");
  const [otro, setOtro] = useState<OtroParticipante | null>(null);
  const [estado, setEstado] = useState<EstadoMiembro | null>(null);
  const [texto, setTexto] = useState("");
  const noAutofillMensaje = useNoAutofill();
  const [mensajeMenu, setMensajeMenu] = useState<MensajeChat | null>(null);
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null);
  const [posicionMenu, setPosicionMenu] = useState<{ left: number; barTop: number; subTop: number } | null>(
    null,
  );
  const [mostrarMasOpciones, setMostrarMasOpciones] = useState(false);
  const [mensajeAReenviar, setMensajeAReenviar] = useState<MensajeChat | null>(null);
  const [mensajeAReaccionar, setMensajeAReaccionar] = useState<MensajeChat | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [mostrarAdjuntos, setMostrarAdjuntos] = useState(false);
  const [mostrarCamaraExpress, setMostrarCamaraExpress] = useState(false);
  const [mostrarClima, setMostrarClima] = useState(false);
  const [mostrarUbicacion, setMostrarUbicacion] = useState(false);
  const [mostrarRuta, setMostrarRuta] = useState(false);
  const [mostrarAlbum, setMostrarAlbum] = useState(false);
  const [silenciado, setSilenciado] = useState(false);
  const [puedeSilenciar, setPuedeSilenciar] = useState(false);
  const [mostrarEncuesta, setMostrarEncuesta] = useState(false);
  const [fijados, setFijados] = useState<MensajeFijado[]>([]);
  const [subida, setSubida] = useState<{ etiqueta: string; pct: number } | null>(null);
  const [errorAdjunto, setErrorAdjunto] = useState("");
  // Normas de convivencia del grupal: null mientras se consulta. Sin aceptarlas
  // no se puede escribir (el servidor también lo exige).
  const [normasAceptadas, setNormasAceptadas] = useState<boolean | null>(null);
  const [mostrarNormas, setMostrarNormas] = useState(false);
  const [aceptandoNormas, setAceptandoNormas] = useState(false);
  const [errorNormas, setErrorNormas] = useState("");
  const [mensajeADenunciar, setMensajeADenunciar] = useState<MensajeChat | null>(null);
  const [mensajeAModerar, setMensajeAModerar] = useState<MensajeChat | null>(null);
  const raizRef = useRef<HTMLDivElement>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cantidadAnteriorRef = useRef(0);
  const composerEnfocadoRef = useRef(false);
  const propioEscribiendoRef = useRef(false);
  const pausaEscribiendoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const inputVideoRef = useRef<HTMLInputElement>(null);
  const inputArchivoRef = useRef<HTMLInputElement>(null);

  const {
    mensajes,
    error,
    enviando,
    escribiendo,
    respondiendoA,
    setRespondiendoA,
    enviar,
    eliminar,
    reaccionar,
    reenviar,
    crearEncuesta,
    votarEncuesta,
    notificarEscribiendo,
    estadoEnvio,
  } = useConversacion({ sala, token, propioId });
  const setChatHeader = useSetChatHeader();
  const {
    grabando,
    pausado: grabacionEnPausa,
    segundos: segundosGrabando,
    iniciar: iniciarGrabacion,
    pausar: pausarGrabacion,
    continuar: continuarGrabacion,
    cancelar: cancelarGrabacion,
    enviar: detenerYEnviarGrabacion,
    leerNivel: leerNivelMicrofono,
    puedePausar: puedePausarGrabacion,
  } = useGrabadorAudio({ onGrabada: onNotaVozGrabada, onError: setErrorAdjunto });

  async function cargarTitulo() {
    if (!token) return;
    if (sala === "grupal") {
      setTitulo("Chat grupal");
      setOtro(null);
      return;
    }
    try {
      const conv = await apiGet<Conversaciones>("/chat/conversaciones", token);
      const encontrada = conv.individuales.find((c) => c.sala === sala);
      if (encontrada) {
        setTitulo(encontrada.otroNombre);
        setOtro({
          id: encontrada.otroMiembroId,
          nombre: encontrada.otroNombre,
          fotoUrl: encontrada.otroFotoUrl,
        });
      } else {
        // Conversación nueva (todavía sin mensajes): no sale en la lista, así
        // que la persona se busca entre los integrantes.
        const otroId = sala.split("-").slice(1).map(Number).find((id) => id !== propioId);
        const persona = (await apiGet<MiembroSimple[]>("/chat/miembros", token)).find((m) => m.id === otroId);
        if (persona) {
          setTitulo(persona.nombre);
          setOtro({ id: persona.id, nombre: persona.nombre, fotoUrl: persona.fotoUrl ?? null });
        }
      }
    } catch {
      // ignorar
    }
  }

  useEffect(() => {
    cantidadAnteriorRef.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarTitulo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sala]);

  useEffect(() => {
    if (!token || !otro) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEstado(null);
      return;
    }
    let cancelado = false;
    estadoDeMiembro(otro.id, token).then((datos) => {
      if (!cancelado) setEstado(datos);
    });
    const socket = obtenerSocket(token);
    function onPresencia(ev: EventoPresencia) {
      if (!otro || ev.miembroId !== otro.id) return;
      setEstado((prev) => ({
        patinando: prev?.patinando ?? null,
        enLinea: ev.enLinea,
        ultimaConexion: ev.ultimaConexion ?? prev?.ultimaConexion ?? null,
      }));
    }
    socket.on("chat:presencia", onPresencia);
    return () => {
      cancelado = true;
      socket.off("chat:presencia", onPresencia);
    };
  }, [token, otro]);

  // Normas de convivencia: solo el chat grupal las pide. La primera vez se
  // abren solas; después quedan disponibles desde el botón «i».
  useEffect(() => {
    if (sala !== "grupal" || !token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNormasAceptadas(null);
      return;
    }
    let cancelado = false;
    estadoConvivencia(token).then(
      (e) => {
        if (cancelado) return;
        setNormasAceptadas(e.normasAceptadas);
        if (!e.normasAceptadas) setMostrarNormas(true);
      },
      () => {
        // sin conexión: no se bloquea nada en la pantalla; el servidor decide al enviar
      },
    );
    return () => {
      cancelado = true;
    };
  }, [token, sala]);

  async function aceptarNormas() {
    if (!token) return;
    setAceptandoNormas(true);
    setErrorNormas("");
    try {
      await aceptarNormasChat(token);
      setNormasAceptadas(true);
      setMostrarNormas(false);
    } catch (e) {
      setErrorNormas(mensajeDeError(e));
    } finally {
      setAceptandoNormas(false);
    }
  }

  async function cargarFijados() {
    if (!token) return;
    try {
      const lista = await mensajesFijados(sala, token);
      setFijados(lista);
    } catch {
      // ignorar — el banner de fijados simplemente no aparece
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarFijados();
    if (!token) return;
    const socket = obtenerSocket(token);
    function onFijado(ev: EventoFijado) {
      if (ev.sala === sala) cargarFijados();
    }
    socket.on("chat:fijado", onFijado);
    return () => {
      socket.off("chat:fijado", onFijado);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sala]);

  useEffect(() => {
    let cancelado = false;
    // Dentro de la app nativa las notificaciones van por FCM, no por Web
    // Push/PushManager -- estaSuscrito() (chequeo del navegador) siempre da
    // false ahí, aunque el push sí esté activo, y el botón quedaba oculto.
    const suscripcion = Capacitor.isNativePlatform()
      ? Promise.resolve(estaSuscritoNativo())
      : pushDisponible()
        ? estaSuscrito()
        : Promise.resolve(false);
    suscripcion.then((suscrito) => {
      if (cancelado) return;
      setPuedeSilenciar(suscrito);
      if (!suscrito || !token) return;
      obtenerSilenciado(sala, token).then((datos) => {
        if (!cancelado) setSilenciado(datos.silenciado);
      });
    });
    return () => {
      cancelado = true;
    };
  }, [token, sala]);

  async function alSilenciar() {
    if (!token) return;
    const nuevo = !silenciado;
    setSilenciado(nuevo);
    try {
      await actualizarSilenciado(sala, nuevo, token);
    } catch {
      setSilenciado(!nuevo);
    }
  }

  function irAMensaje(mensajeId: number) {
    document.getElementById(`mensaje-${mensajeId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  async function alFijarDesfijar() {
    if (!mensajeMenu || !token) return;
    try {
      await fijarMensaje(mensajeMenu.id, token);
      cargarFijados();
    } catch (err) {
      setErrorAdjunto(err instanceof ApiError ? err.message : "No se pudo fijar el mensaje.");
    }
    cerrarMenuMensaje();
  }

  // El contenedor de mensajes tiene su propio scroll interno (overflow-y-auto
  // real, ver contenedorRef más abajo) — se baja directo por scrollTop en vez
  // de scrollIntoView: es inmediato (sin animación "smooth" compitiendo con
  // el redimensionado del viewport cuando el teclado se abre/cierra) y no
  // depende de qué ancestro decida scrollear.
  function scrollAlFondo() {
    const el = contenedorRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }

  // Las fotos adjuntas no reservan alto propio, así que crecen recién cuando
  // terminan de cargar -- si eso pasa justo después de haber bajado al
  // fondo (por ejemplo, al entrar al chat), el último mensaje queda tapado
  // de nuevo sin que el usuario haya hecho nada. Solo reajusta si ya se
  // estaba cerca del fondo (no molesta a quien scrolleó arriba a leer algo
  // viejo cuando una foto de más arriba recién termina de cargar).
  function alCargarAdjunto() {
    const el = contenedorRef.current;
    if (!el) return;
    const cercaDelFondo = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    if (cercaDelFondo) scrollAlFondo();
  }

  // Solo baja cuando llegaron mensajes nuevos de verdad — y nunca mientras el
  // compositor tiene el foco (con el teclado del celular abierto), porque
  // forzar un scroll ahí hace que Android cierre el teclado solo a mitad de
  // escritura (el mensaje nuevo puede ser de cualquiera del grupo, no solo
  // el propio, así que esto pasaba aunque uno no estuviera enviando nada).
  useEffect(() => {
    if (mensajes.length > cantidadAnteriorRef.current && !composerEnfocadoRef.current) {
      scrollAlFondo();
    }
    cantidadAnteriorRef.current = mensajes.length;
  }, [mensajes]);

  // Si el mensaje citado quedó arriba, fuera de vista, "Responder" (desde el
  // menú flotante o desde el swipe) debe bajar el chat hasta el compositor
  // para que la barra de cita quede visible sin scroll manual.
  useEffect(() => {
    if (respondiendoA) scrollAlFondo();
  }, [respondiendoA]);

  // El panel de grabación es más alto que el compositor: si se estaba al final
  // de la conversación, el último mensaje sigue a la vista.
  useEffect(() => {
    if (grabando) alCargarAdjunto();
  }, [grabando]);

  // (Se intentó enganchar el resize del viewport visual para reubicar el
  // scroll al abrir/cerrar el teclado y mantener visible el último mensaje,
  // pero en la práctica terminó bloqueando el teclado por completo en
  // Android — se revirtió. El salto de posición al abrir/cerrar el teclado
  // queda pendiente de resolver con otro enfoque; priorizar poder escribir.)

  // Posiciona la barra flotante de acciones pegada al mensaje presionado, en
  // vez de la hoja inferior anterior que oscurecía toda la conversación. Se
  // ancla contra `raizRef` (no contra el viewport ni con `position: fixed`)
  // para no toparse con la trampa de "transform:translateX(0) también crea
  // containing block" que ya causó un bug real en el visor de ubicación.
  useLayoutEffect(() => {
    if (!mensajeMenu || !menuRect || !raizRef.current) {
      setPosicionMenu(null);
      return;
    }
    const raiz = raizRef.current.getBoundingClientRect();
    const ANCHO_BARRA = 224;
    const ALTO_BARRA = 44;
    // Al Admin, en un mensaje ajeno del grupal, el submenú le suma «Moderar mensaje».
    const ALTO_SUB = 96 + (esAdmin && sala === "grupal" && mensajeMenu.autorId !== propioId ? 36 : 0);
    const GAP = 8;
    let left = menuRect.left + menuRect.width / 2 - raiz.left - ANCHO_BARRA / 2;
    left = Math.max(8, Math.min(left, raiz.width - ANCHO_BARRA - 8));
    const espacioArriba = menuRect.top - raiz.top;
    const arriba = espacioArriba > ALTO_BARRA + ALTO_SUB + GAP * 2 + 20;
    const barTop = arriba ? espacioArriba - ALTO_BARRA - GAP : menuRect.bottom - raiz.top + GAP;
    const subTop = arriba ? barTop - ALTO_SUB - GAP : barTop + ALTO_BARRA + GAP;
    setPosicionMenu({ left, barTop, subTop });
  }, [mensajeMenu, menuRect, esAdmin, sala, propioId]);

  function onCambioTexto(valor: string) {
    setTexto(valor);
    if (!propioEscribiendoRef.current) {
      propioEscribiendoRef.current = true;
      notificarEscribiendo(true);
    }
    if (pausaEscribiendoRef.current) clearTimeout(pausaEscribiendoRef.current);
    pausaEscribiendoRef.current = setTimeout(() => {
      propioEscribiendoRef.current = false;
      notificarEscribiendo(false);
    }, MS_PAUSA_ESCRIBIENDO);
  }

  async function onEnviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    if (pausaEscribiendoRef.current) clearTimeout(pausaEscribiendoRef.current);
    propioEscribiendoRef.current = false;
    notificarEscribiendo(false);
    await enviar({ texto });
    setTexto("");
    if (textareaRef.current) textareaRef.current.style.height = "";
    // Al tocar "Enviar" el textarea pierde el foco (dispara onBlur) y el
    // teclado se cierra -- mismo caso que abrir el teclado (ver onFocus más
    // arriba) pero al revés: sin este reajuste, el compositor quedaba fuera
    // de la vista hasta que el usuario tocaba la pantalla de nuevo. Mismo
    // patrón ya probado (llamada inmediata + una demorada, porque la
    // animación del teclado tarda más que el evento).
    scrollAlFondo();
    setTimeout(scrollAlFondo, 300);
  }

  async function subirYEnviarFoto(archivo: File) {
    if (!token) return;
    setSubida({ etiqueta: "Subiendo foto...", pct: 0 });
    setErrorAdjunto("");
    try {
      // Se comprime antes de subir (misma razón que Historias): una foto de
      // cámara sin tocar pesa varios MB, y el chat la muestra siempre chica.
      // Si la compresión falla (formato raro, etc.) se sube el original.
      let paraSubir: Blob = archivo;
      let nombreArchivo = archivo.name;
      try {
        paraSubir = await comprimirFotoChat(archivo);
        nombreArchivo = archivo.name.replace(/\.\w+$/, "") + ".jpg";
      } catch {
        // sigue con el archivo original
      }
      const res = await apiUploadConProgreso<{ url: string }>("/uploads", paraSubir, token, nombreArchivo, (pct) =>
        setSubida({ etiqueta: "Subiendo foto...", pct }),
      );
      await enviar({ adjuntoTipo: "foto", adjuntoUrl: res.url });
    } catch (err) {
      setErrorAdjunto(err instanceof ApiError ? err.message : "No se pudo subir la foto.");
    } finally {
      setSubida(null);
    }
  }

  async function onElegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (inputFotoRef.current) inputFotoRef.current.value = "";
    if (!archivo) return;
    setMostrarAdjuntos(false);
    await subirYEnviarFoto(archivo);
  }

  function onCapturaExpress(archivo: File) {
    setMostrarCamaraExpress(false);
    subirYEnviarFoto(archivo);
  }

  async function onElegirVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (inputVideoRef.current) inputVideoRef.current.value = "";
    if (!archivo || !token) return;
    setMostrarAdjuntos(false);
    setErrorAdjunto("");

    try {
      const duracionSeg = await leerDuracionVideo(archivo);
      if (duracionSeg > DURACION_MAX_VIDEO_CHAT_SEG) {
        setErrorAdjunto(
          `El video dura ${Math.round(duracionSeg)}s. El máximo permitido en el chat es ${DURACION_MAX_VIDEO_CHAT_SEG}s.`,
        );
        return;
      }
    } catch {
      // Si no se puede leer la duración (formato raro, etc.) se sigue con la
      // subida — queda el límite de tamaño de /uploads (40MB) de respaldo.
    }

    setSubida({ etiqueta: "Subiendo video...", pct: 0 });
    try {
      const res = await apiUploadConProgreso<{ url: string }>("/uploads", archivo, token, archivo.name, (pct) =>
        setSubida({ etiqueta: "Subiendo video...", pct }),
      );
      await enviar({ adjuntoTipo: "video", adjuntoUrl: res.url });
    } catch (err) {
      setErrorAdjunto(err instanceof ApiError ? err.message : "No se pudo subir el video.");
    } finally {
      setSubida(null);
    }
  }

  async function onElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (inputArchivoRef.current) inputArchivoRef.current.value = "";
    if (!archivo || !token) return;
    setMostrarAdjuntos(false);
    setSubida({ etiqueta: "Subiendo archivo...", pct: 0 });
    setErrorAdjunto("");
    try {
      const res = await apiUploadConProgreso<{ url: string }>("/uploads", archivo, token, archivo.name, (pct) =>
        setSubida({ etiqueta: "Subiendo archivo...", pct }),
      );
      await enviar({
        adjuntoTipo: "archivo",
        adjuntoUrl: res.url,
        adjuntoArchivoNombre: archivo.name,
        adjuntoArchivoTamanoKb: Math.round(archivo.size / 1024),
      });
    } catch (err) {
      setErrorAdjunto(err instanceof ApiError ? err.message : "No se pudo subir el archivo.");
    } finally {
      setSubida(null);
    }
  }

  async function onNotaVozGrabada(archivo: File, duracionSeg: number) {
    if (!token) return;
    setSubida({ etiqueta: "Subiendo nota de voz...", pct: 0 });
    setErrorAdjunto("");
    try {
      const res = await apiUploadConProgreso<{ url: string }>("/uploads", archivo, token, archivo.name, (pct) =>
        setSubida({ etiqueta: "Subiendo nota de voz...", pct }),
      );
      await enviar({ adjuntoTipo: "audio", adjuntoUrl: res.url, adjuntoAudioDuracionSeg: duracionSeg });
    } catch (err) {
      setErrorAdjunto(err instanceof ApiError ? err.message : "No se pudo subir la nota de voz.");
    } finally {
      setSubida(null);
    }
  }

  async function onElegirUbicacion(datos: { lat: number; lon: number; nombre: string }) {
    setMostrarUbicacion(false);
    await enviar({
      adjuntoTipo: "ubicacion",
      adjuntoUbicacionNombre: datos.nombre,
      adjuntoUbicacionLat: datos.lat,
      adjuntoUbicacionLon: datos.lon,
    });
  }

  async function onElegirRuta(recorrido: { distanciaKm: number; duracionSeg: number; puntos: PuntoGps[] }) {
    setMostrarRuta(false);
    await enviar({
      adjuntoTipo: "ruta",
      adjuntoRutaDistanciaKm: recorrido.distanciaKm,
      adjuntoRutaDuracionSeg: recorrido.duracionSeg,
      adjuntoRutaPuntos: JSON.stringify(recorrido.puntos),
    });
  }

  function abrirMenuMensaje(mensaje: MensajeChat, rect: DOMRect) {
    setMensajeMenu(mensaje);
    setMenuRect(rect);
    setMostrarMasOpciones(false);
  }

  function cerrarMenuMensaje() {
    setMensajeMenu(null);
    setMenuRect(null);
    setMostrarMasOpciones(false);
  }

  async function copiarTexto() {
    if (!mensajeMenu) return;
    try {
      await navigator.clipboard.writeText(mensajeMenu.texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // silencioso: si el navegador bloquea el portapapeles no hay mucho más que hacer
    }
    cerrarMenuMensaje();
  }

  async function eliminarMensaje(modo: "todos" | "mi") {
    if (!mensajeMenu) return;
    await eliminar(mensajeMenu.id, modo);
    cerrarMenuMensaje();
  }

  const estadoTexto = escribiendo ? `${escribiendo.nombre} está escribiendo...` : lineaEstado(estado);
  const puedeEliminarParaTodos = mensajeMenu && (mensajeMenu.autorId === propioId || esAdmin);
  // En el grupal, fijar es solo del admin global; en un DM, cualquiera de los
  // 2 participantes (ya garantizado por estar viendo esta conversación).
  const puedeFijar = sala !== "grupal" || esAdmin;

  // El header vive fuera del <main> que hace scroll (ver (app)/layout.tsx +
  // ChatHeaderContext) para quedar realmente pegado arriba de la pantalla
  // desde el primer render — un position:sticky adentro de ese <main> queda
  // atado a su padding superior y deja un espacio vacío hasta que se
  // scrollea. useLayoutEffect (no useEffect) para publicarlo antes del
  // primer paint y evitar un parpadeo al entrar o cambiar de conversación.
  useLayoutEffect(() => {
    setChatHeader(
      <div className="card z-10 flex items-center gap-2 rounded-t-none px-3 py-2.5">
        <Link
          href="/chat"
          aria-label="Volver"
          onClick={(e) => {
            if (!desdePerfil) return;
            e.preventDefault();
            router.back();
          }}
          className="shrink-0 text-text-secondary"
        >
          <IconChevronLeft size={20} />
        </Link>
        {otro ? (
          <Link href={`/perfil/${otro.id}?desde=chat`} aria-label="Ver perfil" className="shrink-0">
            <Avatar fotoUrl={otro.fotoUrl} nombre={otro.nombre} tamano={44}>
              {estado?.enLinea && (
                <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full border-2 border-surface-1 bg-fill-success" />
              )}
            </Avatar>
          </Link>
        ) : (
          sala === "grupal" && <Avatar fotoUrl={IMAGEN_CHAT_GRUPAL} nombre="Legión" tamano={44} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold text-text-accent">{titulo}</h1>
          {estadoTexto && <p className="truncate text-xs text-text-muted">{estadoTexto}</p>}
        </div>
        {puedeSilenciar && (
          <button
            type="button"
            onClick={alSilenciar}
            aria-label={silenciado ? "Activar notificaciones" : "Silenciar notificaciones"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary"
          >
            {silenciado ? <IconBellOff size={22} /> : <IconBell size={22} />}
          </button>
        )}
        {sala === "grupal" && (
          <button
            type="button"
            onClick={() => setMostrarNormas(true)}
            aria-label="Normas del chat grupal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary"
          >
            <IconInfoCircle size={22} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMostrarClima(true)}
          aria-label="Ver el clima"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary"
        >
          <IconCloud size={22} />
        </button>
        <button
          type="button"
          onClick={() => setMostrarAlbum(true)}
          aria-label="Álbum"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary"
        >
          <IconPhoto size={22} />
        </button>
      </div>,
    );
    return () => setChatHeader(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otro, sala, titulo, estadoTexto, puedeSilenciar, silenciado, desdePerfil]);

  return (
    <div ref={raizRef} className="relative flex h-full flex-col gap-3">
      {fijados.length > 0 && (
        <div className="flex flex-col gap-2">
          {fijados.map((f) => (
            <div key={f.id} className="card -mx-4 flex items-center gap-3 px-3 py-2.5">
              <button
                type="button"
                onClick={() => irAMensaje(f.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <Avatar fotoUrl={f.autorFotoUrl} nombre={f.autorNombre} tamano={40} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-sm font-semibold text-text-primary">
                    <IconPin size={12} className="shrink-0 text-text-accent" />
                    {f.autorNombre}
                  </p>
                  <p className="truncate text-xs text-text-secondary">
                    {f.texto || (f.adjuntoTipo ? `[${f.adjuntoTipo}]` : "")}
                  </p>
                </div>
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[10px] text-text-muted">
                  {new Date(f.createdAt).toLocaleTimeString("es-CL", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {puedeFijar && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!token) return;
                      await fijarMensaje(f.id, token);
                      cargarFijados();
                    }}
                    aria-label="Desfijar"
                    className="text-text-secondary"
                  >
                    <IconPinnedOff size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      <div
        ref={contenedorRef}
        className="card -mx-4 flex flex-1 flex-col gap-2 overflow-y-auto px-3 py-4"
        style={{ minHeight: 320 }}
      >
        {mensajes.length === 0 && (
          <p className="text-xs text-text-secondary">Todavía no hay mensajes.</p>
        )}
        {mensajes.map((m) => (
          <BurbujaMensaje
            key={m.id}
            mensaje={m}
            esMio={m.autorId === propioId}
            estadoEnvio={estadoEnvio(m)}
            seleccionado={mensajeMenu?.id === m.id}
            propioId={propioId}
            onResponder={setRespondiendoA}
            onAbrirMenu={abrirMenuMensaje}
            onReaccionar={(mensaje, emoji) => reaccionar(mensaje.id, emoji)}
            onVotarEncuesta={votarEncuesta}
            onCargarAdjunto={alCargarAdjunto}
          />
        ))}
      </div>

      {respondiendoA && (
        <div className="flex items-center gap-2 rounded-app border border-border bg-surface-2 px-3 py-1.5">
          <div className="min-w-0 flex-1 border-l-2 border-text-accent pl-2">
            <p className="text-xs font-semibold text-text-accent">{respondiendoA.autorNombre}</p>
            <p className="truncate text-xs text-text-secondary">{respondiendoA.texto}</p>
          </div>
          <button
            type="button"
            onClick={() => setRespondiendoA(null)}
            aria-label="Cancelar respuesta"
            className="shrink-0 text-text-secondary"
          >
            <IconX size={16} />
          </button>
        </div>
      )}

      {subida && (
        <div className="flex flex-col gap-1 rounded-app border border-border bg-surface-2 px-3 py-2">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>{subida.etiqueta}</span>
            <span className="tabular-nums">{subida.pct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-text-accent transition-[width]"
              style={{ width: `${subida.pct}%` }}
            />
          </div>
        </div>
      )}

      {errorAdjunto && <p className="text-xs text-fill-warning">{errorAdjunto}</p>}

      {sala === "grupal" && normasAceptadas === false ? (
        <button
          type="button"
          onClick={() => setMostrarNormas(true)}
          className="card mb-4 rounded-app px-4 py-3 text-sm text-text-accent"
        >
          Acepta las normas del chat grupal para escribir
        </button>
      ) : (
      <form ref={formRef} onSubmit={onEnviar} className="mb-4 flex items-end gap-2">
        <input ref={inputFotoRef} type="file" accept="image/*" onChange={onElegirFoto} className="hidden" />
        <input ref={inputVideoRef} type="file" accept="video/*" onChange={onElegirVideo} className="hidden" />
        <input
          ref={inputArchivoRef}
          type="file"
          accept="application/pdf,.pdf,.doc,.docx,.xls,.xlsx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={onElegirArchivo}
          className="hidden"
        />
        {grabando ? (
          <PanelGrabacion
            tiempo={formatearReloj(segundosGrabando)}
            pausado={grabacionEnPausa}
            puedePausar={puedePausarGrabacion}
            leerNivel={leerNivelMicrofono}
            onCancelar={cancelarGrabacion}
            onPausar={pausarGrabacion}
            onContinuar={continuarGrabacion}
            onEnviar={detenerYEnviarGrabacion}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => setMostrarAdjuntos(true)}
              disabled={!!subida}
              aria-label="Adjuntar"
              className="shrink-0 rounded-app border border-border px-3 py-2 text-text-secondary disabled:opacity-60"
            >
              <IconPaperclip size={18} />
            </button>
            <textarea
              ref={textareaRef}
              rows={1}
              autoComplete="off"
              {...noAutofillMensaje}
              placeholder="Escribe un mensaje..."
              value={texto}
              onFocus={() => {
                noAutofillMensaje.onFocus();
                composerEnfocadoRef.current = true;
                // Sin esto, el teclado tapaba el último mensaje y había que
                // bajar a mano cada vez que se abría el compositor -- se
                // llama dos veces (al toque, y de nuevo con una demora
                // corta) porque la animación del teclado tarda un poco más
                // que el evento de foco en sí; el segundo llamado agarra la
                // posición ya con el teclado totalmente abierto. A propósito
                // NO se usa el resize del viewport visual para esto -- ver
                // el comentario más abajo sobre por qué eso rompía el
                // teclado en Android.
                scrollAlFondo();
                setTimeout(scrollAlFondo, 300);
              }}
              onBlur={() => {
                composerEnfocadoRef.current = false;
              }}
              onChange={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, ALTURA_MAX_TEXTAREA)}px`;
                onCambioTexto(e.target.value);
              }}
              className="min-w-0 flex-1 resize-none rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
            />
            {texto.trim() ? (
              <button
                type="submit"
                disabled={enviando}
                aria-label="Enviar"
                // Sin esto, tocar el botón le roba el foco al textarea (foco
                // nativo del navegador al tocar cualquier botón) y cierra el
                // teclado -- había que volver a tocar el campo para seguir
                // escribiendo el siguiente mensaje. preventDefault en
                // mousedown (dispara también con el toque táctil) evita ese
                // cambio de foco sin afectar el submit en sí (que sigue
                // disparando por el evento click normal).
                onMouseDown={(e) => e.preventDefault()}
                className="btn-hero shrink-0 rounded-app px-4 py-2 text-sm disabled:opacity-60"
              >
                <IconSend size={18} />
              </button>
            ) : soportaGrabarAudio() ? (
              <button
                type="button"
                onClick={iniciarGrabacion}
                aria-label="Grabar nota de voz"
                className="btn-hero shrink-0 rounded-app px-4 py-2 text-sm"
              >
                <IconMicrophone size={18} />
              </button>
            ) : null}
          </>
        )}
      </form>
      )}

      {mensajeMenu && posicionMenu && (
        // Barra flotante pegada al mensaje presionado, sin fondo oscuro de por
        // medio — el resto de la conversación queda visible y legible. Esta
        // capa transparente de tamaño completo solo sirve para detectar el
        // toque "afuera" y cerrar el menú (no oscurece nada).
        <div className="absolute inset-0 z-50" data-no-swipe onClick={cerrarMenuMensaje}>
          <div
            className="absolute flex items-center gap-0.5 rounded-full border border-border bg-surface-2 p-1.5 shadow-lg"
            style={{ left: posicionMenu.left, top: posicionMenu.barTop, width: 224 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setRespondiendoA(mensajeMenu);
                cerrarMenuMensaje();
              }}
              aria-label="Responder"
              className="flex flex-1 items-center justify-center rounded-full py-2 text-text-primary active:bg-sobre-fondo/10"
            >
              <IconArrowBackUp size={18} />
            </button>
            <button
              type="button"
              onClick={() => {
                setMensajeAReenviar(mensajeMenu);
                cerrarMenuMensaje();
              }}
              aria-label="Reenviar"
              className="flex flex-1 items-center justify-center rounded-full py-2 text-text-primary active:bg-sobre-fondo/10"
            >
              <IconArrowForwardUp size={18} />
            </button>
            <button
              type="button"
              onClick={copiarTexto}
              aria-label="Copiar"
              className="flex flex-1 items-center justify-center rounded-full py-2 text-text-primary active:bg-sobre-fondo/10"
            >
              {copiado ? <IconCheck size={18} /> : <IconCopy size={18} />}
            </button>
            <button
              type="button"
              onClick={() => {
                setMensajeAReaccionar(mensajeMenu);
                cerrarMenuMensaje();
              }}
              aria-label="Reaccionar"
              className="flex flex-1 items-center justify-center rounded-full py-2 text-text-primary active:bg-sobre-fondo/10"
            >
              <IconMoodSmile size={18} />
            </button>
            <button
              type="button"
              onClick={() => setMostrarMasOpciones((v) => !v)}
              aria-label="Más opciones"
              className="flex flex-1 items-center justify-center rounded-full py-2 text-text-secondary active:bg-sobre-fondo/10"
            >
              <IconDots size={18} />
            </button>
          </div>
          {mostrarMasOpciones && (
            <div
              className="absolute flex min-w-[180px] flex-col gap-0.5 rounded-app border border-border bg-surface-2 p-1.5 shadow-lg"
              style={{ left: posicionMenu.left, top: posicionMenu.subTop }}
              onClick={(e) => e.stopPropagation()}
            >
              {puedeFijar && (
                <button
                  type="button"
                  onClick={alFijarDesfijar}
                  className="rounded-app px-3 py-2 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
                >
                  {mensajeMenu.fijado ? "Desfijar" : "Fijar"}
                </button>
              )}
              {sala === "grupal" && mensajeMenu.autorId !== propioId && (
                <button
                  type="button"
                  onClick={() => {
                    if (esAdmin) setMensajeAModerar(mensajeMenu);
                    else setMensajeADenunciar(mensajeMenu);
                    cerrarMenuMensaje();
                  }}
                  className="rounded-app px-3 py-2 text-left text-sm text-fill-warning active:bg-sobre-fondo/5"
                >
                  {esAdmin ? "Moderar mensaje" : "Denunciar mensaje"}
                </button>
              )}
              <button
                type="button"
                onClick={() => eliminarMensaje("mi")}
                className="rounded-app px-3 py-2 text-left text-sm text-fill-warning active:bg-sobre-fondo/5"
              >
                Eliminar para mí
              </button>
              {puedeEliminarParaTodos && (
                <button
                  type="button"
                  onClick={() => eliminarMensaje("todos")}
                  className="rounded-app px-3 py-2 text-left text-sm text-fill-warning active:bg-sobre-fondo/5"
                >
                  Eliminar para todos
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {mensajeAReenviar && (
        <SelectorReenviarMensaje
          propioId={propioId}
          token={token}
          onReenviar={(destinatarioIds) => reenviar(mensajeAReenviar.id, destinatarioIds)}
          onCerrar={() => setMensajeAReenviar(null)}
        />
      )}

      {mostrarNormas && sala === "grupal" && (
        <NormasChatGrupal
          modo={normasAceptadas === false ? "aceptar" : "leer"}
          aceptando={aceptandoNormas}
          error={errorNormas}
          onAceptar={aceptarNormas}
          onCerrar={() => setMostrarNormas(false)}
        />
      )}

      {mensajeADenunciar && token && (
        <DenunciarMensajeSheet
          mensajeId={mensajeADenunciar.id}
          autorNombre={mensajeADenunciar.autorNombre}
          token={token}
          onCerrar={() => setMensajeADenunciar(null)}
        />
      )}

      {mensajeAModerar && token && (
        <ModerarMensajeSheet
          token={token}
          mensajeId={mensajeAModerar.id}
          autorId={mensajeAModerar.autorId}
          autorNombre={mensajeAModerar.autorNombre}
          texto={mensajeAModerar.texto}
          onCerrar={() => setMensajeAModerar(null)}
        />
      )}

      {mensajeAReaccionar && (
        <SelectorEmojiMensaje
          onElegir={(emoji) => {
            reaccionar(mensajeAReaccionar.id, emoji);
            setMensajeAReaccionar(null);
          }}
          onCerrar={() => setMensajeAReaccionar(null)}
        />
      )}

      {mostrarAdjuntos && (
        <div className="fixed inset-0 z-50" data-no-swipe>
          <div className="absolute inset-0 bg-black/75" onClick={() => setMostrarAdjuntos(false)} aria-hidden />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 rounded-t-2xl bg-surface-2 p-2 pb-4">
            <div className="flex items-center justify-between px-3 pb-1 pt-2">
              <h3 className="text-sm font-semibold text-text-primary">Adjuntar</h3>
              <button
                type="button"
                onClick={() => setMostrarAdjuntos(false)}
                aria-label="Cerrar"
                className="text-text-secondary"
              >
                <IconX size={20} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setMostrarAdjuntos(false);
                inputFotoRef.current?.click();
              }}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
            >
              Foto
            </button>
            {soportaCamaraEnVivo() && (
              <button
                type="button"
                onClick={() => {
                  setMostrarAdjuntos(false);
                  setMostrarCamaraExpress(true);
                }}
                className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
              >
                Captura Express
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMostrarAdjuntos(false);
                inputVideoRef.current?.click();
              }}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
            >
              Video
            </button>
            <button
              type="button"
              onClick={() => {
                setMostrarAdjuntos(false);
                inputArchivoRef.current?.click();
              }}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
            >
              Documento
            </button>
            <button
              type="button"
              onClick={() => {
                setMostrarAdjuntos(false);
                setMostrarUbicacion(true);
              }}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
            >
              Ubicación
            </button>
            <button
              type="button"
              onClick={() => {
                setMostrarAdjuntos(false);
                setMostrarRuta(true);
              }}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
            >
              Ruta registrada
            </button>
            {sala === "grupal" && (
              <button
                type="button"
                onClick={() => {
                  setMostrarAdjuntos(false);
                  setMostrarEncuesta(true);
                }}
                className="rounded-app px-3 py-2.5 text-left text-sm text-text-primary active:bg-sobre-fondo/5"
              >
                Encuesta
              </button>
            )}
            <button
              type="button"
              onClick={() => setMostrarAdjuntos(false)}
              className="rounded-app px-3 py-2.5 text-left text-sm text-text-secondary active:bg-sobre-fondo/5"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {mostrarUbicacion && (
        <SelectorUbicacionChat
          propioId={propioId}
          token={token}
          onConfirmar={onElegirUbicacion}
          onCerrar={() => setMostrarUbicacion(false)}
        />
      )}

      {mostrarRuta && (
        <SelectorRutaMensaje
          token={token}
          onElegir={onElegirRuta}
          onCerrar={() => setMostrarRuta(false)}
        />
      )}

      {mostrarAlbum && (
        <AlbumChatPanel sala={sala} token={token} onCerrar={() => setMostrarAlbum(false)} />
      )}

      {/* Mismo criterio que los demás paneles de pantalla completa (Álbum,
          Cámara Express, etc.): se renderiza acá, no dentro del JSX del
          encabezado (setChatHeader) — ese header tiene su propio contexto de
          apilamiento (z-10), así que un z-50 adentro suyo queda "atrapado"
          y puede terminar detrás de otros elementos de la página (ej. las
          reacciones de los mensajes) en vez de cubrir toda la pantalla. */}
      {mostrarClima && <VisorClima token={token} onCerrar={() => setMostrarClima(false)} />}

      {mostrarCamaraExpress && (
        <CamaraHistoria
          soloFoto
          onCapturado={onCapturaExpress}
          onCerrar={() => setMostrarCamaraExpress(false)}
          onPermisoBloqueado={() =>
            setErrorAdjunto(
              "Cámara bloqueada: actívala en ⋮ (arriba a la derecha) → Información del sitio → Permisos → Cámara → Permitir, y vuelve a intentar.",
            )
          }
        />
      )}

      {mostrarEncuesta && (
        <CrearEncuestaModal onCrear={crearEncuesta} onCerrar={() => setMostrarEncuesta(false)} />
      )}
    </div>
  );
}
