"use client";

// Edita una foto o un video del carrusel: filtro y encuadre (solo fotos) y
// personas etiquetadas. El marco tiene la misma forma que el del carrusel, así lo
// que se ve acá es lo que se verá publicado. Siempre se parte de la foto original:
// volver a "Normal" recupera la foto sin tocar.
import { useEffect, useRef, useState } from "react";
import { IconTag, IconX } from "@tabler/icons-react";
import { ApiError, apiUpload } from "@/lib/api";
import { MAX_ETIQUETAS_CARRUSEL } from "@/lib/carrusel";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";
import { FILTROS_FOTO } from "@/components/Historias/FiltrosFoto";
import { SelectorMencion } from "@/components/Historias/SelectorMencion";

const ANCHO_LIENZO = 300;
const ANCHO_SALIDA = 1080;
const ZOOM_MAXIMO = 3;

export interface EtiquetaEditor {
  miembroId: number;
  nombre: string;
  x: number;
  y: number;
}

// Lo que se eligió para una foto: sirve para reabrir el editor donde se dejó.
export interface AjusteFoto {
  filtro: string;
  zoom: number;
  pan: { x: number; y: number };
}

export const AJUSTE_NEUTRO: AjusteFoto = {
  filtro: "normal",
  zoom: 1,
  pan: { x: 0, y: 0 },
};

const esNeutro = (a: AjusteFoto) => a.filtro === "normal" && a.zoom === 1 && a.pan.x === 0 && a.pan.y === 0;
const iguales = (a: AjusteFoto, b: AjusteFoto) =>
  a.filtro === b.filtro && a.zoom === b.zoom && a.pan.x === b.pan.x && a.pan.y === b.pan.y;

export interface ResultadoEdicion {
  // Dirección que queda para este elemento (la original, o una foto nueva ya subida).
  url: string;
  ajuste: AjusteFoto;
  etiquetas: EtiquetaEditor[];
}

export function EditorElementoCarrusel({
  token,
  esVideo,
  urlOriginal,
  urlActual,
  ajusteInicial,
  etiquetasIniciales,
  ratio,
  etiquetasLibres,
  onListo,
  onCerrar,
}: {
  token: string | null;
  esVideo: boolean;
  // La foto sin retoques, y la que está puesta ahora (puede ser la misma).
  urlOriginal: string;
  urlActual: string;
  ajusteInicial: AjusteFoto;
  etiquetasIniciales: EtiquetaEditor[];
  // Forma del marco del carrusel (ancho/alto).
  ratio: number;
  // Cuántas etiquetas más caben en todo el carrusel (contando las de este elemento).
  etiquetasLibres: number;
  onListo: (r: ResultadoEdicion) => void;
  onCerrar: () => void;
}) {
  const altoLienzo = Math.round(ANCHO_LIENZO / ratio);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagenRef = useRef<HTMLImageElement | null>(null);
  const arrastrandoRef = useRef(false);
  const ultimaPosRef = useRef({ x: 0, y: 0 });
  const panRef = useRef({ ...ajusteInicial.pan });

  const [modo, setModo] = useState<"ajustar" | "etiquetar">(esVideo ? "etiquetar" : "ajustar");
  const [filtro, setFiltro] = useState(ajusteInicial.filtro);
  const [zoom, setZoom] = useState(ajusteInicial.zoom);
  const [etiquetas, setEtiquetas] = useState<EtiquetaEditor[]>(etiquetasIniciales);
  const [pendiente, setPendiente] = useState<{ x: number; y: number } | null>(null);
  const [listo, setListo] = useState(esVideo);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const css = FILTROS_FOTO.find((f) => f.id === filtro)?.css ?? "none";
  const cupoEtiquetas = Math.min(MAX_ETIQUETAS_CARRUSEL, etiquetasLibres) - etiquetas.length;

  // Carga la foto original (con permiso de lectura para poder volver a dibujarla).
  useEffect(() => {
    if (esVideo) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imagenRef.current = img;
      setListo(true);
    };
    img.onerror = () => setError("No se pudo cargar la foto.");
    img.src = urlOriginal;
  }, [esVideo, urlOriginal]);

  function limitarPan(zoomActual: number, deseado: { x: number; y: number }) {
    const canvas = canvasRef.current;
    const img = imagenRef.current;
    if (!canvas || !img) return deseado;
    const base = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const maxX = Math.max(0, (img.naturalWidth * base * zoomActual - canvas.width) / 2);
    const maxY = Math.max(0, (img.naturalHeight * base * zoomActual - canvas.height) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, deseado.x)),
      y: Math.min(maxY, Math.max(-maxY, deseado.y)),
    };
  }

  function dibujar(zoomActual: number, panActual: { x: number; y: number }, filtroCss: string) {
    const canvas = canvasRef.current;
    const img = imagenRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !img || !ctx) return;
    const base = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const ancho = img.naturalWidth * base * zoomActual;
    const alto = img.naturalHeight * base * zoomActual;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = filtroCss;
    ctx.drawImage(img, (canvas.width - ancho) / 2 + panActual.x, (canvas.height - alto) / 2 + panActual.y, ancho, alto);
    ctx.filter = "none";
  }

  // Vuelve a dibujar cuando cambia el filtro, el zoom o el marco.
  useEffect(() => {
    if (!listo || esVideo) return;
    panRef.current = limitarPan(zoom, panRef.current);
    dibujar(zoom, panRef.current, css);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, zoom, css, altoLienzo]);

  function alPresionar(e: React.PointerEvent) {
    if (modo !== "ajustar") return;
    arrastrandoRef.current = true;
    ultimaPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function alMover(e: React.PointerEvent) {
    if (!arrastrandoRef.current) return;
    const dx = e.clientX - ultimaPosRef.current.x;
    const dy = e.clientY - ultimaPosRef.current.y;
    ultimaPosRef.current = { x: e.clientX, y: e.clientY };
    panRef.current = limitarPan(zoom, {
      x: panRef.current.x + dx,
      y: panRef.current.y + dy,
    });
    dibujar(zoom, panRef.current, css);
  }

  // En el modo etiquetar, un toque sobre el marco elige dónde va la etiqueta.
  function alTocarMarco(e: React.MouseEvent<HTMLDivElement>) {
    if (modo !== "etiquetar") return;
    if (cupoEtiquetas <= 0) {
      setError(`El carrusel admite hasta ${MAX_ETIQUETAS_CARRUSEL} etiquetas.`);
      return;
    }
    setError("");
    const caja = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width));
    const y = Math.min(1, Math.max(0, (e.clientY - caja.top) / caja.height));
    setPendiente({
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
    });
  }

  async function terminar() {
    const ajuste: AjusteFoto = {
      filtro,
      zoom,
      pan: { x: Math.round(panRef.current.x), y: Math.round(panRef.current.y) },
    };
    if (esVideo || iguales(ajuste, ajusteInicial)) {
      onListo({
        url: urlActual,
        ajuste: esVideo ? AJUSTE_NEUTRO : ajusteInicial,
        etiquetas,
      });
      return;
    }
    // Sin retoques: se vuelve a la foto original, sin subir nada nuevo.
    if (esNeutro(ajuste)) {
      onListo({ url: urlOriginal, ajuste, etiquetas });
      return;
    }
    const img = imagenRef.current;
    if (!img || !token) return;
    setGuardando(true);
    setError("");
    // Se redibuja el mismo encuadre a la resolución de salida, con los píxeles originales.
    const factor = ANCHO_SALIDA / ANCHO_LIENZO;
    const salida = document.createElement("canvas");
    salida.width = ANCHO_SALIDA;
    salida.height = Math.round(altoLienzo * factor);
    const ctx = salida.getContext("2d");
    if (!ctx) {
      setError("No se pudo preparar la foto.");
      setGuardando(false);
      return;
    }
    const base = Math.max(salida.width / img.naturalWidth, salida.height / img.naturalHeight);
    const ancho = img.naturalWidth * base * zoom;
    const alto = img.naturalHeight * base * zoom;
    ctx.filter = css;
    ctx.drawImage(
      img,
      (salida.width - ancho) / 2 + panRef.current.x * factor,
      (salida.height - alto) / 2 + panRef.current.y * factor,
      ancho,
      alto
    );
    salida.toBlob(
      async (blob) => {
        if (!blob) {
          setError("No se pudo preparar la foto.");
          setGuardando(false);
          return;
        }
        try {
          const subida = await apiUpload<{ url: string }>("/uploads", blob, token, "foto.jpg");
          onListo({ url: subida.url, ajuste, etiquetas });
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "No se pudo guardar la foto.");
          setGuardando(false);
        }
      },
      "image/jpeg",
      0.85
    );
  }

  return (
    <div
      data-no-swipe
      className="fixed inset-0 z-[55] flex flex-col bg-page-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Editar elemento"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <button type="button" onClick={onCerrar} disabled={guardando} className="text-sm text-text-secondary">
          Cancelar
        </button>
        <p className="text-sm font-semibold text-text-primary">{esVideo ? "Etiquetar video" : "Editar foto"}</p>
        <button
          type="button"
          onClick={terminar}
          disabled={!listo || guardando}
          className="rounded-full bg-fill-primary px-4 py-1.5 text-sm font-semibold text-on-primary disabled:opacity-40"
        >
          {guardando ? "Guardando..." : "Listo"}
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center gap-3 overflow-y-auto px-4 py-4">
        <div
          onClick={alTocarMarco}
          className="relative overflow-hidden rounded-app bg-surface-2"
          style={{ width: ANCHO_LIENZO, height: altoLienzo }}
        >
          {esVideo ? (
            <video
              src={urlConPrimerCuadro(urlActual)}
              muted
              playsInline
              preload="metadata"
              className="pointer-events-none h-full w-full object-cover"
            />
          ) : listo ? (
            <canvas
              ref={canvasRef}
              width={ANCHO_LIENZO}
              height={altoLienzo}
              className="block h-full w-full"
              style={{ touchAction: modo === "ajustar" ? "none" : "auto" }}
              onPointerDown={alPresionar}
              onPointerMove={alMover}
              onPointerUp={() => (arrastrandoRef.current = false)}
              onPointerCancel={() => (arrastrandoRef.current = false)}
            />
          ) : (
            <div className="h-full w-full animate-pulse bg-surface-2" />
          )}
          {etiquetas.map((e, i) => (
            <button
              key={`${e.miembroId}-${i}`}
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                if (modo === "etiquetar") setEtiquetas((prev) => prev.filter((_, k) => k !== i));
              }}
              aria-label={modo === "etiquetar" ? `Quitar etiqueta de ${e.nombre}` : e.nombre}
              className="absolute flex max-w-[60%] items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{
                left: `${Math.min(88, Math.max(12, e.x * 100))}%`,
                top: `${e.y * 100}%`,
                transform: "translate(-50%, -50%)",
              }}
            >
              <span className="truncate">@{e.nombre}</span>
              {modo === "etiquetar" && <IconX size={11} className="shrink-0" />}
            </button>
          ))}
        </div>

        {!esVideo && (
          <div className="flex w-full max-w-xs gap-2 text-sm">
            {(["ajustar", "etiquetar"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setModo(m);
                  setError("");
                }}
                className={`flex-1 rounded-full py-1.5 font-semibold ${
                  modo === m ? "bg-fill-primary text-on-primary" : "bg-bg-accent text-text-accent"
                }`}
              >
                {m === "ajustar" ? "Filtro y encuadre" : `Etiquetas${etiquetas.length ? ` (${etiquetas.length})` : ""}`}
              </button>
            ))}
          </div>
        )}

        {modo === "ajustar" && !esVideo && (
          <div className="flex w-full max-w-xs flex-col gap-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {FILTROS_FOTO.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltro(f.id)}
                  className="flex shrink-0 flex-col items-center gap-1 text-[11px] text-text-secondary"
                >
                  <span
                    className={`block h-14 w-14 overflow-hidden rounded-app ${
                      filtro === f.id ? "ring-2 ring-fill-primary" : ""
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={urlOriginal}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{ filter: f.css }}
                    />
                  </span>
                  <span className={filtro === f.id ? "font-semibold text-text-primary" : ""}>{f.nombre}</span>
                </button>
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={ZOOM_MAXIMO}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              disabled={!listo}
              aria-label="Zoom"
              className="w-full"
            />
            <p className="text-center text-xs text-text-muted">Arrastra la foto para moverla y desliza para acercar.</p>
          </div>
        )}

        {modo === "etiquetar" && (
          <div className="flex w-full max-w-xs flex-col gap-1 text-center text-xs text-text-secondary">
            <span className="flex items-center justify-center gap-1 text-sm font-semibold text-text-primary">
              <IconTag size={15} /> Toca la {esVideo ? "imagen" : "foto"} donde está la persona
            </span>
            <span>Toca una etiqueta para quitarla. Caben {Math.max(0, cupoEtiquetas)} más en el carrusel.</span>
          </div>
        )}

        {error && <p className="text-xs text-fill-warning">{error}</p>}
      </div>

      {pendiente && (
        <SelectorMencion
          token={token}
          excluirIds={etiquetas.map((e) => e.miembroId)}
          onSeleccionar={(m) => {
            setEtiquetas((prev) => [
              ...prev,
              {
                miembroId: m.id,
                nombre: m.nombre,
                x: pendiente.x,
                y: pendiente.y,
              },
            ]);
            setPendiente(null);
          }}
          onCerrar={() => setPendiente(null)}
        />
      )}
    </div>
  );
}
