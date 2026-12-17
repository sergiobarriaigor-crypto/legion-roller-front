"use client";

// Editor del carrusel de Post: sirve para crear uno y para editar el que ya está
// publicado. Las fotos y videos se reducen en el teléfono antes de subirlos.
// Para cambiar el orden: mantener presionado un elemento y arrastrarlo (o tocarlo
// y usar las flechas). Editar no reinicia los días de vigencia: el servidor no
// toca la fecha de creación.
import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconPhotoPlus,
  IconPlayerPlayFilled,
  IconX,
} from "@tabler/icons-react";
import { ApiError, apiPatch, apiPost, apiUpload } from "@/lib/api";
import { elegirMediosDeGaleriaNativa } from "@/lib/camaraNativa";
import {
  MAX_ELEMENTOS_CARRUSEL,
  MAX_SEG_VIDEO_CARRUSEL,
  MAX_VIDEOS_CARRUSEL,
  MIN_ELEMENTOS_CARRUSEL,
  esVideoArchivo,
  esVideoUrl,
  prepararFotoCarrusel,
  prepararVideoCarrusel,
} from "@/lib/carrusel";
import type { Post } from "@/lib/posts";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";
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
}

const MS_PARA_ARRASTRAR = 350;
const TITULO_PREDETERMINADO = "Comparto mi experiencia 🛼";

let contador = 0;
const nuevoId = () => `el-${Date.now()}-${contador++}`;

function desdeUrl(url: string): Elemento {
  return { id: nuevoId(), esVideo: esVideoUrl(url), vista: url, url, estado: "listo", progreso: 100 };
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
  const [elementos, setElementos] = useState<Elemento[]>(() => (post ? post.fotos.map(desdeUrl) : []));
  const [titulo, setTitulo] = useState(post?.titulo ?? "");
  const [resena, setResena] = useState(post?.resena ?? "");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const noAutofillTitulo = useNoAutofill();
  const noAutofillResena = useNoAutofill();
  const inputRef = useRef<HTMLInputElement>(null);
  const rejillaRef = useRef<HTMLDivElement>(null);
  const elementosRef = useRef(elementos);
  useEffect(() => {
    elementosRef.current = elementos;
  }, [elementos]);
  const abortar = useRef(new AbortController());
  const cola = useRef<Promise<void>>(Promise.resolve());
  const arrastreRef = useRef<{ id: string; temporizador: ReturnType<typeof setTimeout> | null; activo: boolean; x: number; y: number } | null>(null);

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
          setAviso(`Un video duraba más de ${MAX_SEG_VIDEO_CARRUSEL} segundos: se usaron los primeros ${MAX_SEG_VIDEO_CARRUSEL}.`);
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
          : `El carrusel admite hasta ${MAX_VIDEOS_CARRUSEL} videos: los videos de más no se agregaron.`,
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
      agregar(await elegirMediosDeGaleriaNativa(MAX_ELEMENTOS_CARRUSEL - elementosRef.current.length));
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

  // Mantener presionado y arrastrar.
  function alPresionar(e: React.PointerEvent, id: string) {
    if (guardando) return;
    const previo = arrastreRef.current;
    if (previo?.temporizador) clearTimeout(previo.temporizador);
    arrastreRef.current = {
      id,
      activo: false,
      x: e.clientX,
      y: e.clientY,
      temporizador: setTimeout(() => {
        if (!arrastreRef.current) return;
        arrastreRef.current.activo = true;
        arrastreRef.current.temporizador = null;
        setArrastrando(id);
        setSeleccionado(null);
        navigator.vibrate?.(15);
      }, MS_PARA_ARRASTRAR),
    };
  }

  function alMoverPuntero(e: React.PointerEvent) {
    const a = arrastreRef.current;
    if (!a) return;
    if (!a.activo) {
      // Si el dedo se movió antes de tiempo, es un desplazamiento, no un arrastre.
      if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 10 && a.temporizador) {
        clearTimeout(a.temporizador);
        arrastreRef.current = null;
      }
      return;
    }
    const bajo = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-medio-id]");
    const destino = bajo?.dataset.medioId;
    if (!destino || destino === a.id) return;
    setElementos((prev) => {
      const desde = prev.findIndex((x) => x.id === a.id);
      const hasta = prev.findIndex((x) => x.id === destino);
      return desde < 0 || hasta < 0 ? prev : mover(prev, desde, hasta);
    });
  }

  function alSoltar() {
    const a = arrastreRef.current;
    if (a?.temporizador) clearTimeout(a.temporizador);
    const fueArrastre = !!a?.activo;
    const id = a?.id;
    arrastreRef.current = null;
    setArrastrando(null);
    // Un toque corto (sin arrastre) selecciona, para mostrar las flechas.
    if (!fueArrastre && id) setSeleccionado((s) => (s === id ? null : id));
  }

  function alCancelarPuntero() {
    const a = arrastreRef.current;
    if (a?.temporizador) clearTimeout(a.temporizador);
    arrastreRef.current = null;
    setArrastrando(null);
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
    <div className="fixed inset-0 z-50 flex flex-col bg-page-bg" role="dialog" aria-modal="true" aria-label="Carrusel">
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

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            agregar(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />

        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>
            {elementos.length}/{MAX_ELEMENTOS_CARRUSEL} · {videos}/{MAX_VIDEOS_CARRUSEL} videos
          </span>
          <span>Mantén presionado un elemento para cambiar el orden</span>
        </div>

        <div ref={rejillaRef} className="grid grid-cols-3 gap-1.5">
          {elementos.map((el, i) => (
            <div
              key={el.id}
              data-medio-id={el.id}
              onPointerDown={(e) => alPresionar(e, el.id)}
              onPointerMove={alMoverPuntero}
              onPointerUp={alSoltar}
              onPointerCancel={alCancelarPuntero}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: arrastrando ? "none" : "pan-y" }}
              className={`relative aspect-square select-none overflow-hidden rounded-app bg-surface-2 transition ${
                arrastrando === el.id ? "scale-95 opacity-70 ring-2 ring-border-accent" : ""
              } ${seleccionado === el.id ? "ring-2 ring-fill-primary" : ""}`}
            >
              {el.esVideo ? (
                <video
                  src={el.vista.startsWith("blob:") ? el.vista : urlConPrimerCuadro(el.vista)}
                  muted
                  playsInline
                  preload="metadata"
                  className="pointer-events-none h-full w-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={el.vista} alt="" draggable={false} className="pointer-events-none h-full w-full object-cover" />
              )}
              {el.esVideo && el.estado === "listo" && (
                <IconPlayerPlayFilled size={18} className="pointer-events-none absolute inset-0 m-auto text-white drop-shadow" />
              )}
              <span className="pointer-events-none absolute left-1 top-1 rounded-full bg-page-bg/75 px-1.5 text-[10px] font-bold text-text-primary">
                {i === 0 ? "Portada" : i + 1}
              </span>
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
                <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-1" onPointerDown={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moverSeleccionado(-1)}
                    aria-label="Mover antes"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-page-bg/85 text-text-primary disabled:opacity-30"
                  >
                    <IconArrowLeft size={13} />
                  </button>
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
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-app border-[1.5px] border-dashed border-border-accent/55 text-xs text-text-secondary"
            >
              <IconPhotoPlus size={22} className="text-text-accent" />
              Agregar
            </button>
          )}
        </div>

        {elementos.length < MIN_ELEMENTOS_CARRUSEL && (
          <p className="text-xs text-text-secondary">
            Elige al menos {MIN_ELEMENTOS_CARRUSEL} fotos o videos. La primera define la forma de todo el carrusel.
          </p>
        )}
        {aviso && <p className="text-xs text-text-accent">{aviso}</p>}
        {error && <p className="text-xs text-fill-warning">{error}</p>}
        {conError.length > 0 && (
          <p className="text-xs text-fill-warning">
            Quita los elementos con problema (marcados en rojo) para poder guardar.
          </p>
        )}

        <input
          type="text"
          autoComplete="off"
          {...noAutofillTitulo}
          placeholder="Ponle un título (opcional)"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          className="w-full border-b border-border bg-transparent px-0.5 pb-2 text-xl font-extrabold text-text-primary outline-none placeholder:text-text-muted"
        />
        <textarea
          autoComplete="off"
          {...noAutofillResena}
          placeholder="Cuéntanos tu experiencia... (opcional)"
          value={resena}
          onChange={(e) => setResena(e.target.value)}
          rows={3}
          className="w-full resize-none bg-transparent px-0.5 text-sm text-text-primary outline-none placeholder:text-text-muted"
        />
        {editando && (
          <p className="text-xs text-text-muted">
            Editar no reinicia los días de vigencia: el carrusel vence en la misma fecha.
          </p>
        )}
      </div>
    </div>
  );
}
