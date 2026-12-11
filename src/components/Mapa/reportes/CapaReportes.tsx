"use client";

// Reportes sobre el mapa Roller. Va dentro de <MapContainer>; el botón y las
// hojas se dibujan fuera de Leaflet para no chocar con sus gestos.
// Solo LEE la ubicación (una lectura al tocar «Reportar»): no interviene en la
// grabación GPS.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { obtenerPosicionActual } from "@/lib/geolocacionNativa";
import { comprimirFotoReporte, type FotoReporte } from "@/lib/comprimirImagen";
import { ApiError } from "@/lib/api";
import {
  aceptarNormas,
  colorDe,
  CATEGORIAS,
  crearReporte,
  denunciarReporte,
  DISTANCIA_MAXIMA_M,
  guardarBorradores,
  leerBorradores,
  listarReportes,
  mensajeDe,
  normasAceptadas,
  ocultarReporte,
  retirarReporte,
  subirFotoReporte,
  svgDe,
  votarReporte,
  type FiltroReportes,
  type Reporte,
  type ReporteNuevo,
} from "@/lib/reportes";
import { Denuncia, Detalle, Hoja, Normas, NuevoReporte, type Formulario } from "./HojasReporte";
import "./reportes.css";

// Sobre esta velocidad (~4 km/h) se considera que va en movimiento.
const VELOCIDAD_DETENIDO_MS = 1.2;
const FORMULARIO_INICIAL: Formulario = { tipo: "bache", gravedad: "cuidado", comentario: "" };

type Punto = { lat: number; lon: number };
type Hojas =
  | { tipo: "normas" }
  | { tipo: "nuevo" }
  | { tipo: "detalle"; reporte: Reporte; repetido?: boolean }
  | { tipo: "denuncia"; reporte: Reporte }
  | { tipo: "detenido" }
  | null;

const nivelDe = (zoom: number) => (zoom < 11 ? null : zoom < 13.5 ? "conteos" : zoom < 15 ? "importantes" : "todos");

export function CapaReportes({
  token,
  miembroId,
  filtro,
  ampliado,
}: {
  token: string;
  miembroId: number;
  filtro: FiltroReportes;
  ampliado: boolean;
}) {
  const map = useMap();
  const [hoja, setHoja] = useState<Hojas>(null);
  const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_INICIAL);
  const [posicion, setPosicion] = useState<Punto | null>(null);
  const [punto, setPunto] = useState<Punto | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<ReporteNuevo[]>(() => leerBorradores(miembroId));
  const [foto, setFoto] = useState<(FotoReporte & { vista: string }) | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const marcadoresRef = useRef<L.LayerGroup | null>(null);
  const consultaRef = useRef(0);

  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(() => setMensaje(null), 4000);
    return () => clearTimeout(t);
  }, [mensaje]);

  const dibujar = useCallback(async () => {
    const grupo = marcadoresRef.current;
    if (!grupo) return;
    const consulta = ++consultaRef.current;
    const nivel = nivelDe(map.getZoom());
    if (!nivel) {
      grupo.clearLayers();
      return;
    }
    const b = map.getBounds().pad(0.2);
    try {
      const datos = await listarReportes(
        { s: b.getSouth(), o: b.getWest(), n: b.getNorth(), e: b.getEast() },
        nivel,
        filtro,
        token,
      );
      if (consulta !== consultaRef.current) return;
      grupo.clearLayers();
      // Los círculos que se encimarían en pantalla se juntan en uno.
      const juntos: { lat: number; lon: number; n: number }[] = [];
      for (const g of datos.grupos) {
        const cerca = juntos.find(
          (j) => map.latLngToLayerPoint([j.lat, j.lon]).distanceTo(map.latLngToLayerPoint([g.lat, g.lon])) < 56,
        );
        if (!cerca) {
          juntos.push({ ...g });
          continue;
        }
        const n = cerca.n + g.n;
        cerca.lat = (cerca.lat * cerca.n + g.lat * g.n) / n;
        cerca.lon = (cerca.lon * cerca.n + g.lon * g.n) / n;
        cerca.n = n;
      }
      for (const g of juntos) {
        L.marker([g.lat, g.lon], {
          icon: L.divIcon({ className: "", html: `<div class="rep-grupo">${g.n}</div>`, iconSize: [40, 40] }),
          title: `${g.n} reportes`,
          zIndexOffset: -500,
        })
          .on("click", () => map.setView([g.lat, g.lon], 15))
          .addTo(grupo);
      }
      for (const r of datos.reportes) {
        // Los patinadores y las alertas SOS quedan siempre por encima.
        L.marker([r.lat, r.lon], {
          icon: L.divIcon({
            className: "",
            html: `<div class="rep${r.confirmado ? "" : " sin-confirmar"}" style="--c:${colorDe(r)}">${svgDe(r.tipo)}</div>`,
            iconSize: [46, 46],
            iconAnchor: [23, 54],
          }),
          title: `${CATEGORIAS[r.tipo].nombre}${r.confirmado ? "" : " (sin confirmar)"}`,
          zIndexOffset: -500,
        })
          .on("click", () => {
            setAviso(null);
            setHoja({ tipo: "detalle", reporte: r });
          })
          .addTo(grupo);
      }
    } catch {
      // Sin señal se conservan los marcadores que ya estaban.
    }
  }, [map, filtro, token]);

  useEffect(() => {
    const grupo = L.layerGroup().addTo(map);
    marcadoresRef.current = grupo;
    return () => {
      marcadoresRef.current = null;
      grupo.remove();
    };
  }, [map]);

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>;
    const programar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => void dibujar(), 300);
    };
    programar();
    map.on("moveend", programar);
    return () => {
      clearTimeout(espera);
      map.off("moveend", programar);
    };
  }, [map, dibujar]);

  // Elegir el punto en el mapa: se toca o se arrastra el pin.
  useEffect(() => {
    if (!eligiendo || !posicion || !punto) return;
    const contenedor = map.getContainer();
    contenedor.classList.add("eligiendo-punto");
    const pin = L.marker([punto.lat, punto.lon], { draggable: true, zIndexOffset: 1000 }).addTo(map);
    pin.setIcon(
      L.divIcon({
        className: "",
        html: `<div class="rep" style="--c:#e7c168">${svgDe(formulario.tipo)}</div>`,
        iconSize: [46, 46],
        iconAnchor: [23, 54],
      }),
    );
    const radio = L.circle([posicion.lat, posicion.lon], {
      radius: DISTANCIA_MAXIMA_M,
      color: "#e7c168",
      weight: 1,
      fill: false,
      interactive: false,
    }).addTo(map);
    let actual = punto;
    const mover = (destino: L.LatLng) => {
      if (map.distance(destino, [posicion.lat, posicion.lon]) > DISTANCIA_MAXIMA_M) {
        setMensaje(`Solo hasta ${DISTANCIA_MAXIMA_M} m de donde estás.`);
        pin.setLatLng([actual.lat, actual.lon]);
        return;
      }
      actual = { lat: destino.lat, lon: destino.lng };
      pin.setLatLng(destino);
      setPunto(actual);
    };
    const alTocar = (e: L.LeafletMouseEvent) => mover(e.latlng);
    pin.on("dragend", () => mover(pin.getLatLng()));
    map.on("click", alTocar);
    return () => {
      contenedor.classList.remove("eligiendo-punto");
      map.off("click", alTocar);
      pin.remove();
      radio.remove();
    };
    // Se arma una sola vez al entrar en el modo; el pin se mueve por sí mismo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligiendo, map]);

  function descartarFoto() {
    setFoto((actual) => {
      if (actual) URL.revokeObjectURL(actual.vista);
      return null;
    });
  }

  async function prepararFoto(archivo: File) {
    setProcesandoFoto(true);
    setAviso(null);
    try {
      const lista = await comprimirFotoReporte(archivo);
      descartarFoto();
      setFoto({ ...lista, vista: URL.createObjectURL(lista.ampliada) });
    } catch {
      setAviso("No se pudo preparar la foto. Prueba con otra.");
    } finally {
      setProcesandoFoto(false);
    }
  }

  function cerrar() {
    descartarFoto();
    setHoja(null);
    setAviso(null);
    setEligiendo(false);
  }

  async function abrirFormulario(aqui: Punto) {
    setPosicion(aqui);
    setPunto(aqui);
    setFormulario(FORMULARIO_INICIAL);
    descartarFoto();
    setAviso(null);
    try {
      const { aceptadas } = await normasAceptadas(token);
      setHoja({ tipo: aceptadas ? "nuevo" : "normas" });
    } catch (error) {
      // Sin señal se permite escribir el reporte; queda guardado para después.
      if (error instanceof ApiError) setMensaje(error.message);
      else setHoja({ tipo: "nuevo" });
    }
  }

  async function reportar() {
    setOcupado(true);
    setMensaje(null);
    try {
      const p = await obtenerPosicionActual({ enableHighAccuracy: true, timeout: 10000 });
      const aqui = { lat: p.lat, lon: p.lon };
      if (p.speed != null && p.speed > VELOCIDAD_DETENIDO_MS) {
        setMensaje("Detente para reportar.");
      } else if (p.speed == null) {
        // El teléfono no informa la velocidad: se pregunta.
        setPosicion(aqui);
        setHoja({ tipo: "detenido" });
      } else {
        await abrirFormulario(aqui);
      }
    } catch {
      setMensaje("No se pudo obtener tu ubicación.");
    } finally {
      setOcupado(false);
    }
  }

  async function aceptar() {
    try {
      await aceptarNormas(token);
      setHoja({ tipo: "nuevo" });
    } catch (error) {
      setMensaje(mensajeDe(error));
      cerrar();
    }
  }

  function guardarPendientes(lista: ReporteNuevo[]) {
    guardarBorradores(miembroId, lista);
    setPendientes(lista);
  }

  async function publicar() {
    if (!posicion || !punto) return;
    const datos: ReporteNuevo = {
      tipo: formulario.tipo,
      gravedad: formulario.tipo === "excelente" ? undefined : formulario.gravedad,
      lat: punto.lat,
      lon: punto.lon,
      posLat: posicion.lat,
      posLon: posicion.lon,
      comentario: formulario.comentario.trim() || undefined,
    };
    setOcupado(true);
    setAviso(null);
    try {
      if (foto) Object.assign(datos, await subirFotoReporte(foto, token));
      const { creado, reporte } = await crearReporte(datos, token);
      if (creado) {
        cerrar();
        setMensaje("Reporte publicado. Aparece como «sin confirmar».");
      } else {
        setHoja({ tipo: "detalle", reporte, repetido: true });
      }
      await dibujar();
    } catch (error) {
      if (error instanceof ApiError) {
        setAviso(error.message);
      } else {
        guardarPendientes([...pendientes, datos]);
        const sinSuFoto = !!foto && !datos.fotoUrl;
        cerrar();
        setMensaje(sinSuFoto ? "Sin señal: quedó guardado en el teléfono, sin la foto, para enviarlo después." : "Sin señal: quedó guardado en el teléfono para enviarlo después.");
      }
    } finally {
      setOcupado(false);
    }
  }

  async function enviarPendientes() {
    setOcupado(true);
    const quedan: ReporteNuevo[] = [];
    let resultado = "Reportes enviados.";
    for (const datos of pendientes) {
      try {
        const { creado } = await crearReporte(datos, token);
        if (!creado) resultado = "Alguno ya estaba reportado; no se duplicó.";
      } catch (error) {
        resultado = mensajeDe(error);
        // Se conserva lo que falló por conexión o porque faltan las normas.
        if (!(error instanceof ApiError) || error.status === 403 || error.status >= 500) quedan.push(datos);
      }
    }
    guardarPendientes(quedan);
    setMensaje(resultado);
    setOcupado(false);
    await dibujar();
  }

  async function accionar(accion: () => Promise<void>) {
    setOcupado(true);
    setAviso(null);
    try {
      await accion();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setOcupado(false);
      await dibujar();
    }
  }

  const votar = (reporte: Reporte, voto: "confirmar" | "ya-no-esta") =>
    accionar(async () => {
      const r = await votarReporte(reporte.id, voto, token);
      if (r.archivado) {
        cerrar();
        setMensaje("Gracias. El reporte quedó archivado.");
      } else {
        setHoja({ tipo: "detalle", reporte: r.reporte });
      }
    });

  const sobreElMapa = map.getContainer().parentElement;
  if (!sobreElMapa) return null;
  const pastilla = "rounded-full border border-border-accent bg-surface-1 text-xs";

  return (
    <>
      {createPortal(
        <div data-no-swipe>
          {!eligiendo && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void reportar()}
              className={`absolute right-14 z-[998] rounded-full bg-text-accent px-4 py-2 text-[13px] font-extrabold text-black shadow-[0_6px_20px_rgba(0,0,0,0.45)] disabled:opacity-70 ${ampliado ? "bottom-14" : "bottom-11"}`}
            >
              {ocupado && !hoja ? "Ubicando…" : "＋ Reportar"}
            </button>
          )}

          {(mensaje || pendientes.length > 0 || eligiendo) && (
            <div className={`pointer-events-none absolute inset-x-2 z-[999] flex flex-col items-center gap-1.5 [&>*]:pointer-events-auto ${ampliado ? "top-[calc(5.75rem+env(safe-area-inset-top))]" : "top-12"}`}>
              {pendientes.length > 0 && !eligiendo && (
                <button type="button" disabled={ocupado} onClick={() => void enviarPendientes()} className={`${pastilla} px-3 py-2 font-bold text-text-accent`}>
                  {pendientes.length} reporte{pendientes.length > 1 ? "s" : ""} sin enviar · Enviar ›
                </button>
              )}
              {eligiendo && (
                <div className={`${pastilla} flex items-center gap-2 py-1 pl-3 pr-1 text-text-primary`}>
                  Toca el mapa
                  <button
                    type="button"
                    onClick={() => {
                      setEligiendo(false);
                      setHoja({ tipo: "nuevo" });
                    }}
                    className="rounded-full bg-text-accent px-3 py-1.5 font-extrabold text-black"
                  >
                    Listo
                  </button>
                </div>
              )}
              {mensaje && <p role="status" className="rounded-xl border border-text-accent bg-surface-2 px-3 py-2 text-xs text-text-primary">{mensaje}</p>}
            </div>
          )}
        </div>,
        sobreElMapa,
      )}

      {hoja &&
        createPortal(
          <Hoja titulo="Reporte del mapa" onCerrar={cerrar}>
            {hoja.tipo === "detenido" && (
              <>
                <h2 className="text-base font-bold text-text-primary">¿Estás detenido y en un lugar seguro?</h2>
                <p className="text-xs text-text-secondary">Solo se puede reportar sin estar en movimiento.</p>
                <button type="button" className="mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black" onClick={() => posicion && void abrirFormulario(posicion)}>
                  Sí, estoy detenido
                </button>
                <button type="button" className="w-full py-2.5 text-xs text-text-secondary" onClick={cerrar}>
                  Cancelar
                </button>
              </>
            )}
            {hoja.tipo === "normas" && <Normas onAceptar={() => void aceptar()} onCerrar={cerrar} />}
            {hoja.tipo === "nuevo" && (
              <NuevoReporte
                valor={formulario}
                lugar={posicion && punto && (posicion.lat !== punto.lat || posicion.lon !== punto.lon) ? "Punto elegido" : "Tu ubicación"}
                enviando={ocupado}
                aviso={aviso}
                foto={foto && { vista: foto.vista, kb: Math.max(1, Math.round((foto.miniatura.size + foto.ampliada.size) / 1024)) }}
                procesandoFoto={procesandoFoto}
                onFoto={(archivo) => void prepararFoto(archivo)}
                onQuitarFoto={descartarFoto}
                onCambiar={setFormulario}
                onElegirEnMapa={() => {
                  if (!punto) return;
                  setHoja(null);
                  map.setView([punto.lat, punto.lon], Math.max(map.getZoom(), 17), { animate: false });
                  setEligiendo(true);
                }}
                onPublicar={() => void publicar()}
                onCerrar={cerrar}
              />
            )}
            {hoja.tipo === "detalle" && (
              <Detalle
                key={hoja.reporte.id}
                reporte={hoja.reporte}
                repetido={!!hoja.repetido}
                enviando={ocupado}
                aviso={aviso}
                onConfirmar={() => void votar(hoja.reporte, "confirmar")}
                onYaNoEsta={() => void votar(hoja.reporte, "ya-no-esta")}
                onDenunciar={() => {
                  setAviso(null);
                  setHoja({ tipo: "denuncia", reporte: hoja.reporte });
                }}
                onOcultar={() =>
                  void accionar(async () => {
                    await ocultarReporte(hoja.reporte.id, token);
                    cerrar();
                    setMensaje("Ya no verás ese reporte.");
                  })
                }
                onRetirar={() =>
                  void accionar(async () => {
                    await retirarReporte(hoja.reporte.id, token);
                    cerrar();
                    setMensaje("Retiraste tu reporte.");
                  })
                }
              />
            )}
            {hoja.tipo === "denuncia" && (
              <Denuncia
                enviando={ocupado}
                aviso={aviso}
                onCerrar={cerrar}
                onElegir={(motivo) =>
                  void accionar(async () => {
                    await denunciarReporte(hoja.reporte.id, motivo, token);
                    cerrar();
                    setMensaje("Denuncia enviada. La revisará un moderador.");
                  })
                }
              />
            )}
          </Hoja>,
          document.body,
        )}
    </>
  );
}
