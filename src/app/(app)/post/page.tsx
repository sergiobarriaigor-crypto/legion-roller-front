"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { elegirVariasDeGaleriaNativa } from "@/lib/camaraNativa";
import { prepararFotoParaSubir } from "@/lib/comprimirImagen";
import { prepararVideoCarrusel } from "@/lib/carrusel";
import { IconMapPin, IconShare, IconUsers, IconVideo, IconHeart, IconHeartFilled, IconCrop, IconCamera, IconPlus, IconX, IconLayoutGrid, IconPencil } from "@tabler/icons-react";
import { VideoPortada } from "@/components/VideoPortada";
import { AjustarEncuadreFoto } from "@/components/AjustarEncuadreFoto";
import { useSession } from "@/context/SessionContext";
import { useBorradorPost } from "@/context/BorradorPostContext";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { apiGet, apiPost, apiDelete, apiUpload, ApiError } from "@/lib/api";
import type { Post } from "@/lib/posts";
import { CarruselFotos } from "@/components/CarruselFotos";
import { CarruselMedios } from "@/components/CarruselMedios";
import { EditorCarrusel } from "@/components/EditorCarrusel";
import { SelectorUbicacion } from "@/components/SelectorUbicacion";
import { ComentariosPost } from "@/components/Posts/ComentariosPost";
import { MenuContenido } from "@/components/Convivencia/MenuContenido";
import { EditarPost } from "@/components/Posts/EditarPost";
import { SelectorCompartirPost } from "@/components/Posts/SelectorCompartirPost";
import { VideoTrimmer } from "@/components/VideoTrimmer";
import { Avatar } from "@/components/Avatar";
import { EnlacePerfil } from "@/components/Perfil/EnlacePerfil";
import { BarraHistorias } from "@/components/Historias/BarraHistorias";
import { generarTarjetaCompartirPost } from "@/lib/tarjetaPost";
import { forzarHttps } from "@/lib/imagenDataUrl";
import { compartirConLink } from "@/lib/compartir";
import { Toast } from "@/components/Toast";
import { useRecordado } from "@/lib/memoriaPantalla";
import { esVideoUrl } from "@/lib/carrusel";

const MAX_FOTOS_POR_POST = 3;
const DURACION_MAXIMA_VIDEO_SEG = 50;
// Título y texto son opcionales: si el usuario no escribe título se usa este.
const TITULO_PREDETERMINADO = "Comparto mi experiencia 🛼";

function tiempoRelativo(fecha: string): string {
  const minutos = Math.round((Date.now() - new Date(fecha).getTime()) / 60000);
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `hace ${horas}h`;
  return `hace ${Math.round(horas / 24)}d`;
}

// Mismo mensaje para todos los que ven el feed, no solo el autor — la
// vigencia de 7 días es transparente, como cualquier otro contenido efímero
// de la app (ver DIAS_VIGENCIA_POST en posts.service.ts).
function mensajeVencimiento(diasRestantes: number): string {
  if (diasRestantes >= 2) return `Vence en ${diasRestantes} días`;
  if (diasRestantes === 1) return "Vence mañana";
  return "Vence hoy";
}

// Comparte la publicación con el selector nativo del sistema, agregando
// siempre el link de vuelta al post (así quien lo recibe por WhatsApp/redes
// puede tocarlo y entrar directo, en vez de solo ver una imagen suelta). Para
// fotos, en vez de compartir la imagen pelada se arma una vista previa
// (imagen + título + descripción + logo) con generarTarjetaCompartirPost —
// así se ve de qué trata la publicación aunque la red social (WhatsApp,
// Discord, etc.) no muestre el texto del share por separado. El video se
// sigue compartiendo tal cual: componer texto sobre un video pedía extraer
// un frame y recodificar, un alcance mucho mayor que no se pidió.
async function compartirPost(p: Post, onError: (mensaje: string) => void) {
  const link = `${window.location.origin}/post?post=${p.id}`;
  try {
    if (p.tipo === "video" && p.videoUrl) {
      const blob = await (await fetch(forzarHttps(p.videoUrl))).blob();
      const archivo = new File([blob], "post-legion-roller.mp4", { type: blob.type });
      await compartirConLink(p.titulo, p.resena, link, archivo);
      return;
    }

    // En un carrusel se comparte la primera foto; si abre con un video, solo el link.
    const portada = p.fotos[0];
    if (!portada || (p.tipo === "carrusel" && esVideoUrl(portada))) {
      await compartirConLink(p.titulo, p.resena, link);
      return;
    }

    const blobTarjeta = await generarTarjetaCompartirPost({
      imagenUrl: portada,
      titulo: p.titulo,
      resena: p.resena,
    });
    const archivo = new File([blobTarjeta], "post-legion-roller.jpg", { type: blobTarjeta.type });
    await compartirConLink(p.titulo, p.resena, link, archivo);
  } catch (err) {
    // El usuario cerrando el panel de compartir del sistema también llega acá
    // como un "error" (DOMException AbortError en la Web Share API) -- eso es
    // normal, se queda en silencio. Cualquier otra falla real (la vista
    // previa no se pudo generar, el share nativo rechazó el archivo, etc.)
    // antes quedaba completamente en silencio también, indistinguible de un
    // botón roto -- ahora se avisa para que quien lo reporte sepa que no fue
    // una simple cancelación.
    if (err instanceof DOMException && err.name === "AbortError") return;
    onError("No se pudo compartir la publicación. Probá de nuevo.");
  }
}

export default function PostPage() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const puedeInteractuar = sesion?.rol === "usuario" || sesion?.rol === "admin";
  const router = useRouter();
  const searchParams = useSearchParams();
  // Guarda "postId:comentarioId:reacciones" del último deep-link ya procesado
  // (no solo un booleano): si ya se estaba en /post y se toca otra
  // notificación desde la campana, el `router.push` de AppHeader.tsx es
  // navegación del lado del cliente — este componente sigue montado, así que
  // hace falta reaccionar al cambio de `searchParams`, no solo al montar
  // (mismo patrón que BarraHistorias.tsx).
  const ultimoDeepLinkRef = useRef<string | null>(null);
  // Publicación a la que hay que desplazar el feed al volver de un perfil
  // (`/post?ir=<id>`); se limpia en cuanto se encuentra su tarjeta.
  const irAlPostRef = useRef<number | null>(null);

  const [posts, setPosts, yaVisto] = useRecordado<Post[]>("post", token, []);
  const [misReacciones, setMisReacciones] = useRecordado<number[]>("post-reacciones", token, []);
  const [error, setError] = useState("");
  const [toastCompartir, setToastCompartir] = useState<string | null>(null);
  const [cargando, setCargando] = useState(!yaVisto);

  const [mostrarCompose, setMostrarCompose] = useState(false);
  // El título/reseña viven en un contexto por encima de las 5 pestañas (ver
  // BorradorPostContext) en vez de useState local, para que sobrevivan un
  // cambio de pestaña con swipe y vuelta — de lo contrario Next.js desmonta
  // esta página al navegar y el borrador se perdía apenas se salía de Post.
  const { borrador, setBorrador, limpiarBorrador } = useBorradorPost();
  const noAutofillTitulo = useNoAutofill();
  const noAutofillResena = useNoAutofill();
  const { titulo, resena } = borrador;
  const resenaRef = useRef<HTMLTextAreaElement>(null);
  function setTitulo(valor: string) {
    setBorrador({ ...borrador, titulo: valor });
  }
  function setResena(valor: string) {
    setBorrador({ ...borrador, resena: valor });
  }
  // Auto-crece el cuadro para que ocupe siempre el alto exacto del texto
  // escrito (mismo truco que el campo "Descripción" de Impulsa: resetear a
  // "auto" para poder encogerse, medir scrollHeight y fijarlo) — corre tanto
  // al escribir como al reabrir el compositor, así que si el borrador viene
  // restaurado de otra pestaña, el cuadro ya aparece con el tamaño correcto.
  // El título hace lo mismo: crece hacia abajo en vez de esconder lo que no cabe en una línea.
  const tituloRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    for (const el of [tituloRef.current, resenaRef.current]) {
      if (!el) continue;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [titulo, resena, mostrarCompose]);
  const [ubicacion, setUbicacion] = useState<string | undefined>(undefined);
  const [mostrarSelectorUbicacion, setMostrarSelectorUbicacion] = useState(false);
  const [tipoMedia, setTipoMedia] = useState<"foto" | "video" | null>(null);
  const [fotos, setFotos] = useState<string[]>([]);
  const [encuadrando, setEncuadrando] = useState<{ index: number; url: string } | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [subiendoVideo, setSubiendoVideo] = useState(false);
  // Avance (0-100) de la reducción del video antes de subirlo; null si no se está reduciendo.
  const [progresoVideo, setProgresoVideo] = useState<number | null>(null);
  const [subiendoFotos, setSubiendoFotos] = useState(false);
  const [videoParaRecortar, setVideoParaRecortar] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  const [panelSocial, setPanelSocial] = useState<{
    postId: number;
    postAutorId: number;
    vista: "reacciones" | "comentarios";
    comentarioDestacadoId?: number;
  } | null>(null);
  const [postACompartir, setPostACompartir] = useState<Post | null>(null);
  const [postAEliminar, setPostAEliminar] = useState<Post | null>(null);
  // Editor del carrusel: abierto para crear (true) o para editar el publicado.
  const [editorCarrusel, setEditorCarrusel] = useState<"nuevo" | Post | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [postAEditar, setPostAEditar] = useState<Post | null>(null);

  async function cargar() {
    try {
      // Los dos pedidos salen juntos, para no sumar la espera de cada uno.
      const pedidoMias = token ? apiGet<number[]>("/posts/mis-reacciones", token) : null;
      // Si falla, el error se muestra al esperarlo más abajo.
      pedidoMias?.catch(() => {});
      // Con sesión, el servidor deja fuera lo de personas bloqueadas.
      const lista = await apiGet<Post[]>("/posts", token);
      setPosts(lista);
      if (pedidoMias) setMisReacciones(await pedidoMias);
      return lista;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el feed.");
      return null;
    } finally {
      setCargando(false);
    }
  }

  // Deep-link desde la notificación de "te comentaron/respondieron/dieron me
  // gusta/compartieron" (ver AppHeader.tsx): abre directo el panel social del
  // post, en la pestaña de comentarios o de reacciones según corresponda.
  async function cargarYManejarDeepLink() {
    const irParam = searchParams.get("ir");
    if (irParam) {
      irAlPostRef.current = Number(irParam);
      irAlPostPendiente();
      router.replace("/post", { scroll: false });
      return;
    }
    const postIdParam = searchParams.get("post");
    if (!postIdParam) return;
    const comentarioIdParam = searchParams.get("comentario");
    const reaccionesParam = searchParams.get("reacciones");
    const clave = `${postIdParam}:${comentarioIdParam ?? ""}:${reaccionesParam ?? ""}:${searchParams.get("t") ?? ""}`;
    if (ultimoDeepLinkRef.current === clave) return;
    ultimoDeepLinkRef.current = clave;

    const lista = await cargar();
    if (!lista) return;

    const postId = Number(postIdParam);
    const post = lista.find((p) => p.id === postId);
    if (post) {
      setPanelSocial({
        postId: post.id,
        postAutorId: post.autorId,
        vista: reaccionesParam ? "reacciones" : "comentarios",
        comentarioDestacadoId: comentarioIdParam ? Number(comentarioIdParam) : undefined,
      });
    }
    router.replace("/post", { scroll: false });
  }

  function irAlPostPendiente() {
    const id = irAlPostRef.current;
    if (id === null) return;
    const el = document.getElementById(`post-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    irAlPostRef.current = null;
  }

  // Cuando la lista ya está dibujada (llegaron los posts y se quitó "Cargando"),
  // si hay una publicación pendiente se desplaza hasta ella.
  useEffect(() => {
    irAlPostPendiente();
  }, [posts, cargando]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarYManejarDeepLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // El scroll hasta los comentarios (tanto al tocar "N comentarios" como al
  // llegar por un deep-link) lo hace ComentariosPost.tsx sobre su propio
  // panel. Antes acá se llevaba la pantalla al inicio de la tarjeta, y con un
  // video alto eso alejaba el panel en vez de mostrarlo.

  // Ubicación completamente opcional y a pedido: solo se detecta/muestra si
  // el usuario toca "Agregar ubicación" — nunca en silencio al abrir el
  // compositor. El selector (estilo Instagram) ofrece lugares cercanos +
  // búsqueda manual; acá solo se guarda el nombre elegido, nunca coordenadas.
  function elegirUbicacion(nombre: string) {
    setUbicacion(nombre);
    setMostrarSelectorUbicacion(false);
  }

  function limpiarCompose() {
    limpiarBorrador();
    setUbicacion(undefined);
    setTipoMedia(null);
    setFotos([]);
    setVideoUrl("");
    setVideoParaRecortar(null);
    setMostrarCompose(false);
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (fotoInputRef.current) fotoInputRef.current.value = "";
  }

  // Se valida la duración en el cliente ANTES de subir, para no gastar ancho
  // de banda subiendo un archivo que de todas formas se va a rechazar (mismo
  // criterio que EditorHistoria.tsx, con el límite propio de Post: 50s). Si
  // supera el máximo, se abre el editor de recorte (VideoTrimmer) en vez de
  // rechazarlo directamente.
  //
  // El timeout de respaldo existe porque en algunos equipos (decodificación
  // por hardware fallando, códec no soportado, etc.) el <video> ni dispara
  // "loadedmetadata" ni "error" — sin esto, el usuario se queda mirando un
  // botón que no hace nada, sin ningún aviso.
  function onVideoElegido(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo || !token) return;
    setError("");

    const url = URL.createObjectURL(archivo);
    const video = document.createElement("video");
    video.preload = "metadata";
    let resuelto = false;
    const marcarNoLeible = () => {
      if (resuelto) return;
      resuelto = true;
      clearTimeout(timeoutId);
      URL.revokeObjectURL(url);
      setError(
        "No se pudo leer este video (formato no compatible o archivo dañado). Probá con otro archivo, o recortalo en otra app antes de subirlo.",
      );
      if (videoInputRef.current) videoInputRef.current.value = "";
    };
    const timeoutId = setTimeout(marcarNoLeible, 10000);
    video.onloadedmetadata = async () => {
      if (resuelto) return;
      resuelto = true;
      clearTimeout(timeoutId);
      URL.revokeObjectURL(url);
      if (video.duration > DURACION_MAXIMA_VIDEO_SEG) {
        setVideoParaRecortar(archivo);
        return;
      }
      await subirVideo(archivo, archivo.name);
    };
    video.onerror = marcarNoLeible;
    video.src = url;
  }

  async function subirVideo(archivo: Blob, nombreArchivo: string) {
    if (!token) return;
    setSubiendoVideo(true);
    try {
      // Se reduce en el teléfono antes de subir (720p, 2 Mbps), igual que en el
      // carrusel: un video de celular de 50 s puede pesar más de 40 MB y el
      // servidor lo rechaza. Si el teléfono no sabe reducirlo, se sube el
      // original solo cuando el servidor lo admite; si no, se avisa.
      const origen = archivo instanceof File ? archivo : new File([archivo], nombreArchivo, { type: archivo.type });
      let paraSubir: Blob = origen;
      let nombre = nombreArchivo;
      setProgresoVideo(0);
      try {
        const preparado = await prepararVideoCarrusel(origen, setProgresoVideo);
        paraSubir = preparado.blob;
        if (preparado.blob !== origen) nombre = nombreArchivo.replace(/\.\w+$/, "") + ".mp4";
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo preparar el video.");
        return;
      } finally {
        setProgresoVideo(null);
      }
      const subida = await apiUpload<{ url: string }>("/uploads", paraSubir, token, nombre);
      setVideoUrl(subida.url);
      setTipoMedia("video");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo subir el video.");
    } finally {
      setSubiendoVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  }

  // En la app nativa (Capacitor), elegirFotosNativo() usa
  // Camera.chooseFromGallery con `limit` = cupos restantes -- en Android
  // 13+/iOS eso bloquea la selección en la propia pantalla del picker. En
  // el navegador se mantiene el <input multiple> de siempre, que no puede
  // limitar ahí (por eso el recorte + aviso de acá abajo sigue como
  // respaldo en los dos casos). Ambas vías terminan en
  // procesarFotosElegidas, que sube todo en paralelo sin paso de recorte
  // (a diferencia de ImageUploadCrop, pensado para una sola foto a la vez).
  async function procesarFotosElegidas(elegidos: File[]) {
    if (elegidos.length === 0 || !token) return;
    setError("");

    const espacioDisponible = MAX_FOTOS_POR_POST - fotos.length;
    const archivos = elegidos.slice(0, espacioDisponible);
    if (elegidos.length > espacioDisponible) {
      setError(`Solo se admiten ${MAX_FOTOS_POR_POST} fotos por publicación; se tomaron las primeras ${espacioDisponible}.`);
    }

    setSubiendoFotos(true);
    try {
      const subidas = await Promise.all(
        archivos.map(async (archivo) => {
          const lista = await prepararFotoParaSubir(archivo);
          return apiUpload<{ url: string }>("/uploads", lista.blob, token, lista.nombre);
        }),
      );
      setFotos((prev) => [...prev, ...subidas.map((s) => s.url)]);
      setTipoMedia("foto");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron subir las fotos.");
    } finally {
      setSubiendoFotos(false);
      if (fotoInputRef.current) fotoInputRef.current.value = "";
    }
  }

  async function onFotosElegidas(e: React.ChangeEvent<HTMLInputElement>) {
    await procesarFotosElegidas(Array.from(e.target.files ?? []));
  }

  async function elegirFotosNativo() {
    const espacioDisponible = MAX_FOTOS_POR_POST - fotos.length;
    if (espacioDisponible <= 0) return;
    await procesarFotosElegidas(await elegirVariasDeGaleriaNativa(espacioDisponible));
  }

  function quitarFoto(i: number) {
    setFotos((prev) => {
      const nuevas = prev.filter((_, idx) => idx !== i);
      if (nuevas.length === 0) setTipoMedia(null);
      return nuevas;
    });
  }

  function quitarVideo() {
    setVideoUrl("");
    setTipoMedia(null);
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const tituloFinal = titulo.trim() || TITULO_PREDETERMINADO;
    const resenaFinal = resena.trim();
    if (!titulo.trim() && !resenaFinal && fotos.length === 0 && !videoUrl) {
      setError("Agrega una foto, un video o escribe algo para publicar.");
      return;
    }
    setEnviando(true);
    setError("");
    try {
      await apiPost(
        "/posts",
        {
          titulo: tituloFinal,
          resena: resenaFinal,
          ubicacion: ubicacion || undefined,
          tipo: tipoMedia ?? "foto",
          fotos: tipoMedia === "foto" && fotos.length > 0 ? fotos : undefined,
          videoUrl: tipoMedia === "video" ? videoUrl : undefined,
        },
        token,
      );
      limpiarCompose();
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo publicar.");
    } finally {
      setEnviando(false);
    }
  }

  async function reaccionar(postId: number) {
    if (!token) return;
    try {
      await apiPost(`/posts/${postId}/reaccion`, {}, token);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo reaccionar.");
    }
  }

  async function confirmarEliminar() {
    if (!token || !postAEliminar) return;
    setEliminando(true);
    try {
      await apiDelete(`/posts/${postAEliminar.id}`, token);
      setPostAEliminar(null);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar.");
    } finally {
      setEliminando(false);
    }
  }

  if (cargando) {
    return <p className="text-sm text-text-secondary">Cargando...</p>;
  }

  // Cada persona tiene un solo carrusel activo (el feed solo trae los vigentes).
  const miCarrusel = posts.find((p) => p.tipo === "carrusel" && p.autorId === sesion?.id) ?? null;
  function abrirSelectorFotos() {
    if (Capacitor.isNativePlatform()) {
      elegirFotosNativo();
    } else {
      fotoInputRef.current?.click();
    }
  }

  const tarjetaFoto = (url: string, i: number, clase: string) => (
    <div key={url} className={`relative min-h-0 overflow-hidden ${clase}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Foto elegida" className="h-full w-full object-cover" />
      <button
        type="button"
        onClick={() => quitarFoto(i)}
        aria-label="Quitar foto"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-page-bg/75 text-text-primary"
      >
        <IconX size={14} />
      </button>
      <button
        type="button"
        onClick={() => setEncuadrando({ index: i, url })}
        aria-label="Ajustar encuadre"
        className="absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-page-bg/75 text-text-primary"
      >
        <IconCrop size={14} />
      </button>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <BarraHistorias />

      {puedeInteractuar && (
        <div className="card -mx-4 px-3 py-4">
          {!mostrarCompose ? (
            <button
              type="button"
              onClick={() => setMostrarCompose(true)}
              className="btn-hero w-full rounded-app px-4 py-3 text-sm"
            >
              Comparte tu experiencia
            </button>
          ) : (
            <form onSubmit={publicar} className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Avatar fotoUrl={null} nombre={sesion?.nombre ?? ""} tamano={40} />
                <div>
                  <p className="text-sm font-semibold text-text-primary">Nueva publicación</p>
                  <p className="text-xs text-text-secondary">Comparte tu experiencia con la Legión</p>
                </div>
              </div>

              <input
                ref={fotoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={onFotosElegidas}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={onVideoElegido}
                className="hidden"
              />

              <div className="relative h-[250px] overflow-hidden rounded-[22px] bg-surface-2">
                {tipoMedia === "video" ? (
                  <>
                    {videoUrl && (
                      <VideoPortada key={videoUrl} src={videoUrl} llenar />
                    )}
                    <span className="absolute left-2 top-2 z-10 rounded-full bg-page-bg/75 px-2.5 py-0.5 text-[11px] font-bold text-text-accent">
                      Video
                    </span>
                    <button
                      type="button"
                      onClick={quitarVideo}
                      aria-label="Quitar video"
                      className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-page-bg/75 text-text-primary"
                    >
                      <IconX size={14} />
                    </button>
                  </>
                ) : fotos.length === 0 ? (
                  <>
                    <button
                      type="button"
                      disabled={subiendoFotos || subiendoVideo}
                      onClick={abrirSelectorFotos}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[22px] border-[1.5px] border-dashed border-border-accent/55 bg-[radial-gradient(circle_at_50%_35%,rgba(201,154,61,0.22),#152234_70%)] disabled:opacity-70"
                    >
                      {subiendoFotos || subiendoVideo ? (
                        <p className="text-sm font-semibold text-text-primary">
                          {subiendoVideo
                            ? progresoVideo !== null
                              ? `Preparando video... ${progresoVideo}%`
                              : "Subiendo video..."
                            : "Subiendo..."}
                        </p>
                      ) : (
                        <>
                          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-border-accent/50 bg-bg-accent text-text-accent">
                            <IconCamera size={30} />
                          </span>
                          <span className="text-[15px] font-bold text-text-primary">Agrega tus fotos</span>
                          <span className="text-xs text-text-secondary">
                            Hasta {MAX_FOTOS_POR_POST} · toca para elegir
                          </span>
                        </>
                      )}
                    </button>
                    {!subiendoFotos && !subiendoVideo && (
                      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditorCarrusel(miCarrusel ?? "nuevo")}
                          className="flex items-center gap-1.5 rounded-full border border-border-accent/40 bg-page-bg/70 px-3 py-2 text-xs text-text-primary"
                        >
                          {miCarrusel ? (
                            <IconPencil size={16} className="text-text-accent" />
                          ) : (
                            <IconLayoutGrid size={16} className="text-text-accent" />
                          )}
                          {miCarrusel ? "Editar" : "Carrusel"}
                        </button>
                        <button
                          type="button"
                          onClick={() => videoInputRef.current?.click()}
                          className="flex items-center gap-1.5 rounded-full border border-border-accent/40 bg-page-bg/70 px-3 py-2 text-xs text-text-primary"
                        >
                          <IconVideo size={16} className="text-text-accent" />
                          Usar video
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      className={`grid h-full w-full gap-1 ${
                        fotos.length === 1
                          ? "grid-cols-1"
                          : fotos.length === 2
                            ? "grid-cols-2"
                            : "grid-cols-[1.35fr_1fr] grid-rows-2"
                      }`}
                    >
                      {fotos.map((url, i) =>
                        tarjetaFoto(url, i, fotos.length === 3 && i === 0 ? "row-span-2" : ""),
                      )}
                    </div>
                    <span className="absolute left-2 top-2 z-10 rounded-full bg-page-bg/75 px-2.5 py-0.5 text-[11px] font-bold text-text-accent">
                      {fotos.length}/{MAX_FOTOS_POR_POST}
                    </span>
                    {fotos.length < MAX_FOTOS_POR_POST && !subiendoFotos && (
                      <button
                        type="button"
                        onClick={abrirSelectorFotos}
                        className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full border border-border-accent/40 bg-page-bg/75 px-3 py-2 text-xs text-text-primary"
                      >
                        <IconPlus size={15} className="text-text-accent" />
                        Agregar
                      </button>
                    )}
                    {subiendoFotos && (
                      <div className="absolute inset-0 z-20 flex items-center justify-center bg-page-bg/60 text-sm font-semibold text-text-primary">
                        Subiendo...
                      </div>
                    )}
                  </>
                )}
              </div>

              <textarea
                ref={tituloRef}
                autoComplete="off"
                {...noAutofillTitulo}
                placeholder="Ponle un título (opcional)"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value.replace(/[\r\n]+/g, " "))}
                onKeyDown={(e) => {
                  // Es un título: Enter no agrega líneas.
                  if (e.key === "Enter") e.preventDefault();
                }}
                rows={1}
                className="w-full shrink-0 resize-none overflow-hidden break-words border-b border-border bg-transparent px-0.5 pb-2 text-xl font-extrabold text-text-primary outline-none placeholder:text-text-muted"
              />
              <textarea
                ref={resenaRef}
                autoComplete="off"
                {...noAutofillResena}
                placeholder="Cuéntanos tu experiencia... (opcional)"
                value={resena}
                onChange={(e) => setResena(e.target.value)}
                rows={3}
                className="w-full shrink-0 resize-none overflow-hidden bg-transparent px-0.5 text-sm text-text-primary outline-none placeholder:text-text-muted"
              />

              {ubicacion ? (
                <div className="flex w-fit items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs text-text-secondary">
                  <IconMapPin size={14} />
                  {ubicacion}
                  <button
                    type="button"
                    onClick={() => setMostrarSelectorUbicacion(true)}
                    className="ml-1 underline"
                  >
                    Cambiar
                  </button>
                  <button
                    type="button"
                    onClick={() => setUbicacion(undefined)}
                    className="text-fill-warning underline"
                  >
                    Quitar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMostrarSelectorUbicacion(true)}
                  className="flex w-fit items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-text-secondary"
                >
                  <IconMapPin size={14} />
                  Agregar ubicación
                </button>
              )}

              <button
                type="submit"
                disabled={enviando || subiendoVideo || subiendoFotos}
                className="btn-hero flex h-[52px] w-full items-center justify-center gap-2 rounded-[18px] px-4 text-[15px] disabled:opacity-60"
              >
                {enviando ? "Publicando..." : "Publicar"}
              </button>
              <button
                type="button"
                onClick={limpiarCompose}
                className="w-full py-1 text-center text-sm text-text-secondary"
              >
                Cancelar
              </button>
            </form>
          )}
        </div>
      )}

      {mostrarSelectorUbicacion && (
        <SelectorUbicacion
          onSeleccionar={elegirUbicacion}
          onCerrar={() => setMostrarSelectorUbicacion(false)}
        />
      )}

      {videoParaRecortar && (
        <VideoTrimmer
          archivo={videoParaRecortar}
          duracionMaxima={DURACION_MAXIMA_VIDEO_SEG}
          onConfirmar={(blob) => {
            setVideoParaRecortar(null);
            subirVideo(blob, "recorte.webm");
          }}
          onCancelar={() => {
            setVideoParaRecortar(null);
            if (videoInputRef.current) videoInputRef.current.value = "";
          }}
        />
      )}

      {encuadrando && (
        <AjustarEncuadreFoto
          url={encuadrando.url}
          token={token}
          onAjustado={(nuevaUrl) => {
            setFotos((prev) => prev.map((u, idx) => (idx === encuadrando.index ? nuevaUrl : u)));
            setEncuadrando(null);
          }}
          onCerrar={() => setEncuadrando(null)}
        />
      )}

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      {posts.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-legion-roller-mini.png" alt="" className="h-16 w-16 opacity-60" />
          <p className="text-sm font-semibold text-text-primary">Aún no hay publicaciones</p>
          <p className="text-xs text-text-secondary">Sé el primero en compartir tu experiencia con la Legión.</p>
        </div>
      )}

      {posts.map((p) => {
        const yaReaccione = misReacciones.includes(p.id);
        const puedeEliminar = sesion?.id === p.autorId || sesion?.rol === "admin";
        const esAutor = sesion?.id === p.autorId;

        return (
          <div
            key={p.id}
            id={`post-${p.id}`}
            // -mx-4 cancela el px-4 compartido de SwipeNavigator (ver
            // components/SwipeNavigator.tsx) y px-3 propio deja un margen de
            // seguridad de ~12px hasta el borde real de la pantalla — foto,
            // texto y botones comparten ese mismo ancho, en vez de los ~32px
            // de margen muerto que dejaba el p-4 anterior sumado al del padre.
            className="card -mx-4 flex flex-col gap-2 px-3 py-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <EnlacePerfil miembroId={p.autorId} nombre={p.autorNombre} volverA={`/post?ir=${p.id}`} className="shrink-0">
                  <Avatar fotoUrl={p.autorFotoUrl} nombre={p.autorNombre} tamano={40} />
                </EnlacePerfil>
                <div>
                  <EnlacePerfil miembroId={p.autorId} nombre={p.autorNombre} volverA={`/post?ir=${p.id}`}>
                    <p className="text-sm font-semibold text-text-primary">{p.autorNombre}</p>
                  </EnlacePerfil>
                  <p className="text-xs text-text-muted">
                    {tiempoRelativo(p.createdAt)}
                    {p.ubicacion ? ` · ${p.ubicacion}` : ""} · {mensajeVencimiento(p.diasRestantes)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {esAutor && p.tipo === "carrusel" && (
                  <button
                    type="button"
                    onClick={() => setEditorCarrusel(p)}
                    className="text-xs text-text-accent underline"
                  >
                    Editar
                  </button>
                )}
                {esAutor && p.tipo !== "carrusel" && (
                  <button
                    type="button"
                    onClick={() => setPostAEditar(p)}
                    className="text-xs text-text-accent underline"
                  >
                    Editar
                  </button>
                )}
                {puedeEliminar && (
                  <button
                    type="button"
                    onClick={() => setPostAEliminar(p)}
                    className="text-xs text-fill-warning underline"
                  >
                    Eliminar
                  </button>
                )}
                <MenuContenido
                  tipo="post"
                  contenidoId={p.id}
                  autorId={p.autorId}
                  autorNombre={p.autorNombre}
                  onBloqueado={(id) => setPosts((antes) => antes.filter((x) => x.autorId !== id))}
                />
              </div>
            </div>

            <h2 className="text-sm font-semibold text-text-accent">{p.titulo}</h2>
            {p.resena && <p className="text-sm text-text-secondary">{p.resena}</p>}

            {p.tipo === "video" && p.videoUrl ? (
              <VideoPortada src={p.videoUrl} />
            ) : p.tipo === "carrusel" ? (
              <CarruselMedios
                medios={p.fotos}
                alt={p.titulo}
                etiquetas={p.etiquetas}
                musicaId={p.musicaId}
                musicaInicioSeg={p.musicaInicioSeg}
                // Doble toque = me gusta (nunca lo quita: para eso está el corazón de abajo).
                onDobleToque={
                  puedeInteractuar
                    ? () => {
                        if (!yaReaccione) reaccionar(p.id);
                      }
                    : undefined
                }
              />
            ) : (
              // Con una sola imagen se admite hasta 9:16, para que la tarjeta de
              // una ruta se vea entera (igual que el video).
              <CarruselFotos
                fotos={p.fotos}
                alt={p.titulo}
                ratioMinimo={p.fotos.length === 1 ? 9 / 16 : undefined}
              />
            )}

            <div className="flex items-center gap-4 border-t border-border pt-2 text-sm text-text-secondary">
              {puedeInteractuar ? (
                <button type="button" onClick={() => reaccionar(p.id)} className="flex items-center gap-1.5">
                  {yaReaccione ? (
                    <IconHeartFilled size={18} className="text-text-accent transition" />
                  ) : (
                    <IconHeart size={18} className="text-text-accent transition" />
                  )}
                  {p.reaccionesCount}
                </button>
              ) : (
                <span className="flex items-center gap-1.5">
                  <IconHeart size={18} className="text-text-accent" />
                  {p.reaccionesCount}
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setPanelSocial((prev) =>
                    prev?.postId === p.id ? null : { postId: p.id, postAutorId: p.autorId, vista: "comentarios" },
                  )
                }
              >
                {p.comentariosCount} comentarios
              </button>
              <div className="ml-auto flex items-center gap-1">
                {esAutor && (
                  <button
                    type="button"
                    onClick={() => compartirPost(p, setToastCompartir)}
                    className="flex items-center gap-1"
                  >
                    <IconShare size={16} />
                    Compartir
                  </button>
                )}
                {puedeInteractuar && (
                  <button
                    type="button"
                    onClick={() => setPostACompartir(p)}
                    aria-label="Compartir a un usuario"
                    className="flex items-center gap-1"
                  >
                    <IconUsers size={16} />
                  </button>
                )}
              </div>
            </div>

            {panelSocial?.postId === p.id && (
              <ComentariosPost
                postId={p.id}
                postAutorId={p.autorId}
                vistaInicial={panelSocial.vista}
                comentarioDestacadoId={panelSocial.comentarioDestacadoId}
                token={token}
                onCerrar={() => {
                  setPanelSocial(null);
                  cargar();
                }}
              />
            )}
          </div>
        );
      })}

      {editorCarrusel && (
        <EditorCarrusel
          token={token}
          post={editorCarrusel === "nuevo" ? undefined : editorCarrusel}
          onCerrar={() => setEditorCarrusel(null)}
          onGuardado={() => {
            setEditorCarrusel(null);
            limpiarCompose();
            cargar();
          }}
        />
      )}

      {postAEditar && (
        <EditarPost
          post={postAEditar}
          token={token}
          tituloPredeterminado={TITULO_PREDETERMINADO}
          onCerrar={() => setPostAEditar(null)}
          onGuardado={() => {
            setPostAEditar(null);
            cargar();
          }}
        />
      )}

      {postACompartir && (
        <SelectorCompartirPost
          post={postACompartir}
          propioId={sesion?.id}
          token={token}
          onCerrar={() => setPostACompartir(null)}
        />
      )}

      {postAEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">Eliminar publicación</h2>
            <p className="text-xs text-text-secondary">
              ¿Seguro que quieres eliminar esta publicación? Esta acción no se puede deshacer.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={eliminando}
                onClick={confirmarEliminar}
                className="rounded-app bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {eliminando ? "Eliminando..." : "Sí, eliminar"}
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={() => setPostAEliminar(null)}
                className="text-xs text-text-secondary underline"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {toastCompartir && (
        <Toast mensaje={toastCompartir} onDismiss={() => setToastCompartir(null)} duracionMs={2500} />
      )}
    </div>
  );
}
