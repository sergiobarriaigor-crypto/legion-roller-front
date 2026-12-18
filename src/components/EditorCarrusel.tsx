"use client";

// Editor del carrusel de Post: sirve para crear uno y para editar el que ya está
// publicado. Las fotos y videos se reducen en el teléfono antes de subirlos.
// Para cambiar el orden: mantener presionado un elemento y arrastrarlo (o tocarlo
// y usar las flechas). Editar no reinicia los días de vigencia: el servidor no
// toca la fecha de creación.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconChevronRight,
  IconDisc,
  IconMusic,
  IconPencil,
  IconPhotoPlus,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconTag,
  IconX,
} from "@tabler/icons-react";
import { ApiError, apiPatch, apiPost, apiUpload } from "@/lib/api";
import { elegirMediosDeGaleriaNativa, elegirVariasDeGaleriaNativa } from "@/lib/camaraNativa";
import {
  MAX_ELEMENTOS_CARRUSEL,
  MAX_ETIQUETAS_CARRUSEL,
  MAX_SEG_VIDEO_CARRUSEL,
  MAX_VIDEOS_CARRUSEL,
  MIN_ELEMENTOS_CARRUSEL,
  SEG_MUSICA_CARRUSEL,
  esVideoArchivo,
  esVideoUrl,
  medirProporcion,
  prepararFotoCarrusel,
  prepararVideoCarrusel,
  textoMomento,
} from "@/lib/carrusel";
import { CANCIONES_HISTORIA } from "@/lib/musicaHistorias";
import { MiniaturaVideo } from "@/components/MiniaturaVideo";
import { SelectorMusicaHistoria } from "@/components/Historias/SelectorMusicaHistoria";
import {
  AJUSTE_NEUTRO,
  EditorElementoCarrusel,
  type AjusteFoto,
  type EtiquetaEditor,
} from "@/components/EditorElementoCarrusel";
import type { Post } from "@/lib/posts";

import { useNoAutofill } from "@/lib/useNoAutofill";

type Estado = "preparando" | "subiendo" | "listo" | "error";

interface Elemento {
  id: string;
  esVideo: boolean;
  // Vista previa: la dirección del servidor, o un enlace local mientras se sube.
  vista: string;
  url: string | null;
  estado: Estado;
  progreso: number;
  mensaje?: string;
  // La foto sin retoques (si se le puso filtro o se encuadró) y lo que se eligió.
  original?: string;
  ajuste: AjusteFoto;
  etiquetas: EtiquetaEditor[];
}

const MS_PARA_ARRASTRAR = 350;
const TITULO_PREDETERMINADO = "Comparto mi experiencia 🛼";

let contador = 0;
const nuevoId = () => `el-${Date.now()}-${contador++}`;

function desdeUrl(url: string, etiquetas: EtiquetaEditor[] = []): Elemento {
  return {
    id: nuevoId(),
    esVideo: esVideoUrl(url),
    vista: url,
    url,
    estado: "listo",
    progreso: 100,
    ajuste: AJUSTE_NEUTRO,
    etiquetas,
  };
}

function mover<T>(lista: T[], desde: number, hasta: number): T[] {
  if (desde === hasta || hasta < 0 || hasta >= lista.length) return lista;
  const copia = lista.slice();
  const [saca] = copia.splice(desde, 1);
  copia.splice(hasta, 0, saca);
  return copia;
}

export function EditorCarrusel({
  token,
  post,
  onCerrar,
  onGuardado,
}: {
  token: string | null;
  // Con una publicación se edita; sin ella se crea uno nuevo.
  post?: Post;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const editando = !!post;
  const [elementos, setElementos] = useState<Elemento[]>(() =>
    post
      ? post.fotos.map((url, i) =>
          desdeUrl(
            url,
            (post.etiquetas ?? [])
              .filter((e) => e.indice === i)
              .map((e) => ({
                miembroId: e.miembroId,
                nombre: e.nombre,
                x: e.x,
                y: e.y,
              }))
          )
        )
      : []
  );
  const [musica, setMusica] = useState<{
    id: string;
    nombre: string;
    inicioSeg: number;
  } | null>(() =>
    post?.musicaId
      ? {
          id: post.musicaId,
          nombre: CANCIONES_HISTORIA.find((c) => c.id === post.musicaId)?.nombre ?? "Canción",
          inicioSeg: post.musicaInicioSeg ?? 0,
        }
      : null
  );
  const [selectorMusica, setSelectorMusica] = useState(false);
  // Vista previa de la canción elegida (desde el segundo elegido, un fragmento).
  const audioRef = useRef<HTMLAudioElement>(null);
  const [sonando, setSonando] = useState(false);
  const cancion = musica ? CANCIONES_HISTORIA.find((c) => c.id === musica.id) : undefined;
  const musicaId = musica?.id;
  const musicaInicio = musica?.inicioSeg;
  useEffect(() => {
    audioRef.current?.pause();
  }, [musicaId, musicaInicio, selectorMusica]);
  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);
  const [elementoEditado, setElementoEditado] = useState<string | null>(null);
  // Forma del marco del carrusel: la define el primer elemento.
  const [ratioMarco, setRatioMarco] = useState(4 / 5);
  const [titulo, setTitulo] = useState(post?.titulo ?? "");
  const [resena, setResena] = useState(post?.resena ?? "");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  // Elemento que se está arrastrando: sigue al dedo mientras los demás se acomodan.
  const [fantasma, setFantasma] = useState<{
    id: string;
    dx: number;
    dy: number;
    w: number;
    h: number;
    x: number;
    y: number;
  } | null>(null);
  const arrastrando = fantasma?.id ?? null;
  const noAutofillTitulo = useNoAutofill();
  const noAutofillResena = useNoAutofill();
  // Título y texto crecen hacia abajo con lo que se escribe, en vez de esconder lo que no cabe.
  const tituloRef = useRef<HTMLTextAreaElement>(null);
  const resenaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    for (const el of [tituloRef.current, resenaRef.current]) {
      if (!el) continue;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [titulo, resena]);
  const inputRef = useRef<HTMLInputElement>(null);
  const rejillaRef = useRef<HTMLDivElement>(null);
  const cuerpoRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef(new Map<string, HTMLDivElement>());
  const posiciones = useRef(new Map<string, { left: number; top: number }>());
  // Dónde se ve cada elemento justo antes de reordenar (incluye animaciones en curso).
  const antesRef = useRef<Map<string, { left: number; top: number }> | null>(null);
  const elementosRef = useRef(elementos);
  useEffect(() => {
    elementosRef.current = elementos;
  }, [elementos]);
  const abortar = useRef(new AbortController());
  const primero = elementos[0];
  const primeroVista = primero?.vista;
  const primeroEsVideo = primero?.esVideo ?? false;
  useEffect(() => {
    if (!primeroVista) return;
    let vigente = true;
    medirProporcion(primeroVista, primeroEsVideo).then((r) => {
      if (vigente && r) setRatioMarco(r);
    });
    return () => {
      vigente = false;
    };
  }, [primeroVista, primeroEsVideo]);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const arrastreRef = useRef<{
    id: string;
    temporizador: ReturnType<typeof setTimeout> | null;
    activo: boolean;
    x: number;
    y: number;
  } | null>(null);

  // Al cerrar el editor se corta lo que siga en marcha. El control se crea en el
  // efecto (y no al declararlo) para que sobreviva al doble montaje del modo de prueba.
  useEffect(() => {
    const controlador = new AbortController();
    abortar.current = controlador;
    return () => controlador.abort();
  }, []);

  // Mientras se arrastra, el dedo no debe desplazar la pantalla.
  useEffect(() => {
    const rejilla = rejillaRef.current;
    if (!rejilla) return;
    const alMover = (e: TouchEvent) => {
      if (arrastreRef.current?.activo && e.cancelable) e.preventDefault();
    };
    rejilla.addEventListener("touchmove", alMover, { passive: false });
    return () => rejilla.removeEventListener("touchmove", alMover);
  }, []);

  // Posición de cada elemento donde se ve ahora (con sus animaciones), respecto a la rejilla.
  function fotografiar() {
    const origen = rejillaRef.current?.getBoundingClientRect();
    if (!origen) return;
    const foto = new Map<string, { left: number; top: number }>();
    tilesRef.current.forEach((nodo, id) => {
      const caja = nodo.getBoundingClientRect();
      foto.set(id, { left: caja.left - origen.left, top: caja.top - origen.top });
    });
    antesRef.current = foto;
  }

  // Cuando cambia el orden, cada elemento se desliza desde donde se veía hasta su
  // nuevo lugar. Las animaciones en curso se cortan antes de medir, para que el lugar
  // real de cada uno no incluya su movimiento anterior (eso causaba saltos bruscos).
  useLayoutEffect(() => {
    const origen = rejillaRef.current?.getBoundingClientRect();
    if (!origen) return;
    const foto = antesRef.current;
    antesRef.current = null;
    tilesRef.current.forEach((nodo) => nodo.getAnimations().forEach((an) => an.cancel()));
    const nuevas = new Map<string, { left: number; top: number }>();
    tilesRef.current.forEach((nodo, id) => {
      const caja = nodo.getBoundingClientRect();
      const pos = { left: caja.left - origen.left, top: caja.top - origen.top };
      nuevas.set(id, pos);
      const antes = foto?.get(id) ?? posiciones.current.get(id);
      if (antes && (Math.abs(antes.left - pos.left) > 1 || Math.abs(antes.top - pos.top) > 1)) {
        nodo.animate(
          [
            { transform: `translate(${antes.left - pos.left}px, ${antes.top - pos.top}px)` },
            { transform: "translate(0, 0)" },
          ],
          { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
        );
      }
    });
    posiciones.current = nuevas;
  }, [elementos]);

  const actualizar = (id: string, cambios: Partial<Elemento>) =>
    setElementos((prev) => prev.map((el) => (el.id === id ? { ...el, ...cambios } : el)));

  async function procesar(archivo: File, id: string, esVideo: boolean) {
    const senal = abortar.current.signal;
    try {
      let blob: Blob;
      let nombre: string;
      if (esVideo) {
        const preparado = await prepararVideoCarrusel(archivo, (progreso) => actualizar(id, { progreso }), senal);
        blob = preparado.blob;
        nombre = `video-${id}.${preparado.blob.type === "video/webm" ? "webm" : "mp4"}`;
        if (preparado.recortado) {
          setAviso(
            `Un video duraba más de ${MAX_SEG_VIDEO_CARRUSEL} segundos: se usaron los primeros ${MAX_SEG_VIDEO_CARRUSEL}.`
          );
        }
      } else {
        blob = await prepararFotoCarrusel(archivo);
        nombre = `foto-${id}.jpg`;
      }
      if (senal.aborted) return;
      actualizar(id, { estado: "subiendo", progreso: 0 });
      const subida = await apiUpload<{ url: string }>("/uploads", blob, token, nombre);
      actualizar(id, { url: subida.url, estado: "listo", progreso: 100 });
    } catch (err) {
      if (senal.aborted) return;
      actualizar(id, {
        estado: "error",
        mensaje: err instanceof ApiError || err instanceof Error ? err.message : "No se pudo preparar.",
      });
    }
  }

  function agregar(archivos: File[]) {
    if (archivos.length === 0 || !token) return;
    setError("");
    setAviso("");
    const actuales = elementosRef.current;
    let cupo = MAX_ELEMENTOS_CARRUSEL - actuales.length;
    let cupoVideos = MAX_VIDEOS_CARRUSEL - actuales.filter((el) => el.esVideo).length;
    const aceptados: { archivo: File; esVideo: boolean }[] = [];
    let sobraron = 0;
    let sobraronVideos = 0;
    for (const archivo of archivos) {
      const esVideo = esVideoArchivo(archivo);
      if (cupo <= 0) {
        sobraron++;
        continue;
      }
      if (esVideo && cupoVideos <= 0) {
        sobraronVideos++;
        continue;
      }
      cupo--;
      if (esVideo) cupoVideos--;
      aceptados.push({ archivo, esVideo });
    }
    if (sobraron > 0 || sobraronVideos > 0) {
      setError(
        sobraron > 0
          ? `El carrusel admite hasta ${MAX_ELEMENTOS_CARRUSEL} fotos y videos: se agregaron los primeros.`
          : `El carrusel admite hasta ${MAX_VIDEOS_CARRUSEL} videos: los videos de más no se agregaron.`
      );
    }
    const nuevos = aceptados.map(({ archivo, esVideo }) => ({
      archivo,
      elemento: {
        id: nuevoId(),
        esVideo,
        vista: URL.createObjectURL(archivo),
        url: null,
        estado: "preparando" as Estado,
        progreso: 0,
        ajuste: AJUSTE_NEUTRO,
        etiquetas: [] as EtiquetaEditor[],
      },
    }));
    setElementos((prev) => [...prev, ...nuevos.map((n) => n.elemento)]);
    // De a uno: preparar un video exige memoria y así el teléfono no se ahoga.
    for (const { archivo, elemento } of nuevos) {
      cola.current = cola.current.then(() => procesar(archivo, elemento.id, elemento.esVideo));
    }
  }

  async function abrirSelector() {
    if (Capacitor.isNativePlatform()) {
      const caben = MAX_ELEMENTOS_CARRUSEL - elementosRef.current.length;
      // Con los 10 videos completos, el selector del teléfono muestra solo fotos.
      const soloFotos = elementosRef.current.filter((el) => el.esVideo).length >= MAX_VIDEOS_CARRUSEL;
      agregar(await (soloFotos ? elegirVariasDeGaleriaNativa(caben) : elegirMediosDeGaleriaNativa(caben)));
    } else {
      inputRef.current?.click();
    }
  }

  function quitar(id: string) {
    setElementos((prev) => {
      const el = prev.find((x) => x.id === id);
      if (el && el.vista.startsWith("blob:")) URL.revokeObjectURL(el.vista);
      return prev.filter((x) => x.id !== id);
    });
    setSeleccionado((s) => (s === id ? null : s));
  }

  // Mantener presionado y arrastrar: el elemento se levanta y sigue al dedo, y
  // los demás se deslizan a su nuevo lugar. Los avisos de movimiento se escuchan
  // en la ventana, así el arrastre no se corta si el dedo sale del elemento.
  function alPresionar(e: React.PointerEvent, id: string) {
    if (guardando || arrastreRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const nodo = tilesRef.current.get(id);
    if (!nodo) return;
    const caja = nodo.getBoundingClientRect();
    const a = {
      id,
      activo: false,
      x: e.clientX,
      y: e.clientY,
      temporizador: null as ReturnType<typeof setTimeout> | null,
    };
    arrastreRef.current = a;

    const terminar = (soltar: boolean) => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alCancelar);
      if (a.temporizador) clearTimeout(a.temporizador);
      arrastreRef.current = null;
      setFantasma(null);
      if (!soltar) return;
      if (a.activo) {
        // Al soltar, el elemento cae en su lugar con un pequeño rebote.
        tilesRef.current.get(id)?.animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], {
          duration: 220,
          easing: "cubic-bezier(0.3, 1.6, 0.5, 1)",
        });
      } else {
        // Un toque corto (sin arrastre) selecciona, para mostrar las flechas.
        setSeleccionado((s) => (s === id ? null : id));
      }
    };
    const alSoltar = () => terminar(true);
    const alCancelar = () => terminar(false);
    let ultimoCambio = 0;
    const alMover = (ev: PointerEvent) => {
      if (!a.activo) {
        // Si el dedo se movió antes de tiempo, es un desplazamiento, no un arrastre.
        if (Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 10) terminar(false);
        return;
      }
      setFantasma((f) => (f ? { ...f, x: ev.clientX, y: ev.clientY } : f));
      // Cerca del borde de arriba o de abajo, la pantalla se desplaza sola.
      const cuerpo = cuerpoRef.current?.getBoundingClientRect();
      if (cuerpo) {
        if (ev.clientY < cuerpo.top + 70) cuerpoRef.current?.scrollBy(0, -12);
        else if (ev.clientY > cuerpo.bottom - 70) cuerpoRef.current?.scrollBy(0, 12);
      }
      // Se busca sobre el lugar real de cada elemento (no sobre donde se ve mientras se
      // anima) y solo cuenta la zona central: así no hay idas y vueltas en los bordes.
      const rejilla = rejillaRef.current?.getBoundingClientRect();
      if (!rejilla || Date.now() - ultimoCambio < 160) return;
      const px = ev.clientX - rejilla.left;
      const py = ev.clientY - rejilla.top;
      let destino: string | undefined;
      tilesRef.current.forEach((nodo, otro) => {
        const pos = posiciones.current.get(otro);
        if (!pos || otro === id) return;
        const w = nodo.offsetWidth;
        const h = nodo.offsetHeight;
        if (
          px >= pos.left + w * 0.2 &&
          px <= pos.left + w * 0.8 &&
          py >= pos.top + h * 0.2 &&
          py <= pos.top + h * 0.8
        ) {
          destino = otro;
        }
      });
      if (!destino) return;
      ultimoCambio = Date.now();
      fotografiar();
      setElementos((prev) => {
        const desde = prev.findIndex((x) => x.id === id);
        const hasta = prev.findIndex((x) => x.id === destino);
        return desde < 0 || hasta < 0 ? prev : mover(prev, desde, hasta);
      });
    };
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alCancelar);

    a.temporizador = setTimeout(() => {
      a.activo = true;
      a.temporizador = null;
      setSeleccionado(null);
      setFantasma({
        id,
        dx: a.x - caja.left,
        dy: a.y - caja.top,
        w: caja.width,
        h: caja.height,
        x: a.x,
        y: a.y,
      });
      navigator.vibrate?.(15);
    }, MS_PARA_ARRASTRAR);
  }
  function moverSeleccionado(delta: -1 | 1) {
    setElementos((prev) => {
      const desde = prev.findIndex((x) => x.id === seleccionado);
      return desde < 0 ? prev : mover(prev, desde, desde + delta);
    });
  }

  const ocupado = elementos.some((el) => el.estado === "preparando" || el.estado === "subiendo");
  const conError = elementos.filter((el) => el.estado === "error");
  const listos = elementos.filter((el) => el.estado === "listo" && el.url);
  const videos = elementos.filter((el) => el.esVideo).length;
  const caben = MAX_ELEMENTOS_CARRUSEL - elementos.length;
  const videosCaben = MAX_VIDEOS_CARRUSEL - videos;
  const soloFotos = videosCaben <= 0;
  const puedeGuardar = !guardando && !ocupado && conError.length === 0 && listos.length >= MIN_ELEMENTOS_CARRUSEL;

  async function guardar() {
    if (!token || !puedeGuardar) return;
    setGuardando(true);
    setError("");
    const cuerpo = {
      titulo: titulo.trim() || TITULO_PREDETERMINADO,
      resena: resena.trim(),
      tipo: "carrusel" as const,
      fotos: listos.map((el) => el.url as string),
      // null quita la canción al editar.
      musicaId: musica?.id ?? null,
      musicaInicioSeg: musica ? musica.inicioSeg : null,
      etiquetas: listos.flatMap((el, i) =>
        el.etiquetas.map((e) => ({
          indice: i,
          miembroId: e.miembroId,
          x: e.x,
          y: e.y,
        }))
      ),
    };
    try {
      if (post) await apiPatch(`/posts/${post.id}`, cuerpo, token);
      else await apiPost("/posts", cuerpo, token);
      onGuardado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar el carrusel.");
      setGuardando(false);
    }
  }

  function cerrar() {
    if (!guardando) onCerrar();
  }

  return (
    <div
      data-no-swipe
      className="fixed inset-0 z-50 flex flex-col bg-page-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Carrusel"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <button type="button" onClick={cerrar} className="text-sm text-text-secondary" disabled={guardando}>
          Cancelar
        </button>
        <p className="text-sm font-semibold text-text-primary">{editando ? "Editar carrusel" : "Nuevo carrusel"}</p>
        <button
          type="button"
          onClick={guardar}
          disabled={!puedeGuardar}
          className="rounded-full bg-fill-primary px-4 py-1.5 text-sm font-semibold text-on-primary disabled:opacity-40"
        >
          {guardando ? "Guardando..." : editando ? "Guardar" : "Publicar"}
        </button>
      </div>

      <div ref={cuerpoRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        <input
          ref={inputRef}
          type="file"
          accept={soloFotos ? "image/*" : "image/*,video/*"}
          multiple
          className="hidden"
          onChange={(e) => {
            agregar(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />

        <span className="text-sm font-semibold text-text-primary">
          {elementos.length}/{MAX_ELEMENTOS_CARRUSEL} elementos · {videos}/{MAX_VIDEOS_CARRUSEL} videos
        </span>

        <div ref={rejillaRef} className="grid grid-cols-3 gap-1.5">
          {elementos.map((el, i) => (
            <div
              key={el.id}
              data-medio-id={el.id}
              ref={(nodo) => {
                if (nodo) tilesRef.current.set(el.id, nodo);
                else tilesRef.current.delete(el.id);
              }}
              onPointerDown={(e) => alPresionar(e, el.id)}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: arrastrando ? "none" : "pan-y" }}
              className={`relative aspect-square select-none overflow-hidden rounded-app bg-surface-2 ${
                arrastrando === el.id
                  ? "border-2 border-dashed border-border-accent bg-surface-2/40 [&>*]:opacity-0"
                  : ""
              } ${seleccionado === el.id ? "ring-2 ring-fill-primary" : ""}`}
            >
              {el.esVideo ? (
                <MiniaturaVideo src={el.vista} className="pointer-events-none h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={el.vista}
                  alt=""
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover"
                />
              )}
              {el.esVideo && el.estado === "listo" && (
                <IconPlayerPlayFilled
                  size={18}
                  className="pointer-events-none absolute inset-0 m-auto text-white drop-shadow"
                />
              )}
              <span className="pointer-events-none absolute left-1 top-1 rounded-full bg-page-bg/75 px-1.5 text-[10px] font-bold text-text-primary">
                {i === 0 ? "Portada" : i + 1}
              </span>
              {el.etiquetas.length > 0 && seleccionado !== el.id && (
                <span className="pointer-events-none absolute bottom-1 right-1 flex items-center gap-0.5 rounded-full bg-page-bg/75 px-1.5 text-[10px] font-bold text-text-primary">
                  <IconTag size={10} />
                  {el.etiquetas.length}
                </span>
              )}
              {(el.estado === "preparando" || el.estado === "subiendo") && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-page-bg/65 text-[11px] font-semibold text-text-primary">
                  <span>{el.estado === "preparando" ? (el.esVideo ? "Reduciendo" : "Preparando") : "Subiendo"}</span>
                  {el.esVideo && el.estado === "preparando" && el.progreso > 0 && <span>{el.progreso}%</span>}
                </div>
              )}
              {el.estado === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-page-bg/80 p-1 text-center text-[10px] text-fill-warning">
                  <IconAlertTriangle size={16} />
                  <span className="line-clamp-3">{el.mensaje ?? "No se pudo"}</span>
                </div>
              )}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => quitar(el.id)}
                aria-label="Quitar"
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-page-bg/75 text-text-primary"
              >
                <IconX size={13} />
              </button>
              {seleccionado === el.id && (
                <div
                  className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-1"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moverSeleccionado(-1)}
                    aria-label="Mover antes"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-page-bg/85 text-text-primary disabled:opacity-30"
                  >
                    <IconArrowLeft size={13} />
                  </button>
                  {el.estado === "listo" && el.url && (
                    <button
                      type="button"
                      onClick={() => setElementoEditado(el.id)}
                      aria-label="Editar"
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-fill-primary text-on-primary"
                    >
                      <IconPencil size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={i === elementos.length - 1}
                    onClick={() => moverSeleccionado(1)}
                    aria-label="Mover después"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-page-bg/85 text-text-primary disabled:opacity-30"
                  >
                    <IconArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
          {elementos.length < MAX_ELEMENTOS_CARRUSEL && (
            <button
              type="button"
              onClick={abrirSelector}
              className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-app border-[1.5px] border-dashed border-border-accent/55 px-1 text-center text-[11px] leading-tight text-text-secondary"
            >
              <IconPhotoPlus size={22} className="text-text-accent" />
              <span className="text-xs font-semibold text-text-primary">Agregar</span>
              <span>Caben {caben} más</span>
              <span>{soloFotos ? "solo fotos" : `hasta ${Math.min(videosCaben, caben)} videos`}</span>
            </button>
          )}
        </div>

        <div
          className={`flex items-center gap-2.5 rounded-2xl border bg-surface-1 px-3 py-2.5 ${
            musica ? "border-border-accent/40" : "border-border"
          }`}
        >
          {musica && (
            <audio
              ref={audioRef}
              src={cancion?.archivo}
              preload="none"
              onPlay={() => setSonando(true)}
              onPause={() => setSonando(false)}
              onTimeUpdate={() => {
                const a = audioRef.current;
                if (a && a.currentTime >= musica.inicioSeg + SEG_MUSICA_CARRUSEL) a.currentTime = musica.inicioSeg;
              }}
              onEnded={() => {
                const a = audioRef.current;
                if (!a) return;
                a.currentTime = musica.inicioSeg;
                a.play().catch(() => {});
              }}
            />
          )}
          <button
            type="button"
            onClick={() => setSelectorMusica(true)}
            aria-label={musica ? "Cambiar la música" : "Agregar música"}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                musica ? "bg-fill-primary text-on-primary" : "bg-bg-accent text-text-accent"
              }`}
            >
              {musica ? <IconDisc size={18} /> : <IconMusic size={18} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-text-primary">
                {musica ? musica.nombre : "Agregar música"}
              </span>
              <span className="block text-xs text-text-secondary">
                {musica
                  ? `Desde ${textoMomento(musica.inicioSeg)} · suena ${SEG_MUSICA_CARRUSEL} s`
                  : "Elige una canción de la app"}
              </span>
            </span>
          </button>
          {musica ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const a = audioRef.current;
                  if (!a) return;
                  if (!a.paused) {
                    a.pause();
                    return;
                  }
                  a.currentTime = musica.inicioSeg;
                  a.play().catch(() => {});
                }}
                aria-label={sonando ? "Pausar vista previa" : "Escuchar vista previa"}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fill-primary text-on-primary"
              >
                {sonando ? <IconPlayerPauseFilled size={14} /> : <IconPlayerPlayFilled size={14} />}
              </button>
              <button
                type="button"
                onClick={() => setMusica(null)}
                aria-label="Quitar música"
                className="shrink-0 text-text-secondary"
              >
                <IconX size={18} />
              </button>
            </>
          ) : (
            <IconChevronRight size={18} className="shrink-0 text-text-secondary" />
          )}
        </div>
        {aviso && <p className="text-xs text-text-accent">{aviso}</p>}
        {error && <p className="text-xs text-fill-warning">{error}</p>}
        {conError.length > 0 && (
          <p className="text-xs text-fill-warning">
            Quita los elementos con problema (marcados en rojo) para poder guardar.
          </p>
        )}

        <textarea
          ref={tituloRef}
          autoComplete="off"
          {...noAutofillTitulo}
          placeholder="Ponle un título"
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
          placeholder="Cuéntanos tu experiencia..."
          value={resena}
          onChange={(e) => setResena(e.target.value)}
          rows={3}
          className="w-full shrink-0 resize-none overflow-hidden bg-transparent px-0.5 text-sm text-text-primary outline-none placeholder:text-text-muted"
        />
        {editando && (
          <p className="text-xs text-text-muted">
            Editar no reinicia los días de vigencia: el carrusel vence en la misma fecha.
          </p>
        )}
      </div>

      {selectorMusica && (
        <SelectorMusicaHistoria
          duracionHistoriaSeg={SEG_MUSICA_CARRUSEL}
          destino="el carrusel"
          onSeleccionar={(c, inicioSeg) => {
            setMusica({ id: c.id, nombre: c.nombre, inicioSeg });
            setSelectorMusica(false);
          }}
          onCerrar={() => setSelectorMusica(false)}
        />
      )}

      {elementoEditado &&
        (() => {
          const el = elementos.find((x) => x.id === elementoEditado);
          if (!el || !el.url) return null;
          const urlActual: string = el.url;
          const enOtros = elementos.reduce((n, x) => (x.id === el.id ? n : n + x.etiquetas.length), 0);
          return (
            <EditorElementoCarrusel
              key={el.id}
              token={token}
              esVideo={el.esVideo}
              urlOriginal={el.original ?? urlActual}
              urlActual={urlActual}
              ajusteInicial={el.ajuste}
              etiquetasIniciales={el.etiquetas}
              ratio={ratioMarco}
              etiquetasLibres={MAX_ETIQUETAS_CARRUSEL - enOtros}
              onCerrar={() => setElementoEditado(null)}
              onListo={(r) => {
                if (r.url !== urlActual && el.vista.startsWith("blob:")) URL.revokeObjectURL(el.vista);
                actualizar(el.id, {
                  url: r.url,
                  vista: r.url,
                  original: el.original ?? (r.url !== urlActual ? urlActual : undefined),
                  ajuste: r.ajuste,
                  etiquetas: r.etiquetas,
                });
                setElementoEditado(null);
              }}
            />
          );
        })()}

      {fantasma &&
        (() => {
          const el = elementos.find((x) => x.id === fantasma.id);
          if (!el) return null;
          return (
            <div
              className="pointer-events-none fixed z-[60] overflow-hidden rounded-app border-2 border-border-accent bg-surface-2"
              style={{
                left: fantasma.x - fantasma.dx,
                top: fantasma.y - fantasma.dy,
                width: fantasma.w,
                height: fantasma.h,
                transform: "scale(1.12) rotate(3deg)",
                boxShadow: "0 18px 40px rgba(0,0,0,0.55)",
              }}
            >
              {el.esVideo ? (
                <MiniaturaVideo src={el.vista} className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={el.vista} alt="" className="h-full w-full object-cover" />
              )}
            </div>
          );
        })()}
    </div>
  );
}
