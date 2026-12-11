// Capa del Modo Roller sobre Leaflet. Hay UNA sola instancia de MapLibre en toda
// la sesión: al cambiar de capa o de pantalla se quita del mapa (deja de
// sincronizarse y de dibujar) pero no se destruye, porque crearla y destruirla
// repetidamente hacía crecer la memoria. Solo se destruye si falla.
//
// Se importa de forma dinámica: maplibre-gl no se descarga hasta elegir Roller.
import L from "leaflet";
import { MaplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { setWorkerUrl, type Map as MapaGL, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// El empaquetado de Next no publica el worker de MapLibre: se sirve desde
// public/ (lo copia scripts/copiar-motor-mapa.mjs antes de compilar).
setWorkerUrl(`${window.location.origin}/mapa-roller/motor/maplibre-gl-worker.mjs`);

const ESPERA_MAXIMA_MS = 10_000;
const MARGEN_CONTEXTO_MS = 3_000;

// Partes internas de la librería que se reutilizan al volver a mostrar la capa.
// (No extiende L.Layer porque `_map` es protegido en sus tipos.)
interface CapaInterna {
  addTo(map: L.Map): void;
  remove(): void;
  _glMap: MapaGL & { _actualCanvas: HTMLCanvasElement };
  _container: HTMLElement;
  _map: L.Map;
  _zooming: boolean;
  _offset: L.Point;
  _resizeContainer(): void;
  _update(): void;
  _transitionEnd(): void;
  getPaneName(): string;
  getMaplibreMap(): MapaGL;
  getAttribution(): string;
}

type MapaInterno = L.Map & { _proxy?: HTMLElement };
const FIN_TRANSICION = (L.DomUtil as unknown as { TRANSITION_END: string }).TRANSITION_END;
const base = MaplibreGL.prototype as unknown as { onAdd(this: CapaInterna, map: L.Map): void };

let capa: CapaInterna | null = null;
let alFallar: (() => void) | null = null;
let lista = false;
let inservible = false;
let espera: ReturnType<typeof setTimeout> | null = null;

function visible(): boolean {
  return !!capa?._map?.hasLayer(capa as unknown as L.Layer);
}

function fallar(causa: string) {
  console.warn("[Modo Roller] " + causa);
  inservible = true;
  // Oculta no avisa: se descarta y se vuelve a crear la próxima vez.
  if (visible()) alFallar?.();
}

function cancelarEspera() {
  if (espera) clearTimeout(espera);
  espera = null;
}

function iniciarEspera() {
  cancelarEspera();
  if (!lista) espera = setTimeout(() => fallar("sin respuesta del mapa"), ESPERA_MAXIMA_MS);
}

function vigilar(nueva: CapaInterna, mapaInicial: L.Map) {
  const gl = nueva._glMap;
  let cargadas = 0;
  let erroresSeguidos = 0;
  gl.on("error", (e) => {
    const fuente = (e as { sourceId?: string }).sourceId;
    if (fuente === "roller") return; // el complemento es opcional: el mapa base sigue
    if (cargadas) return;
    const tesela = (e as { tile?: unknown }).tile;
    if (fuente === "osm" && tesela === undefined && !gl.getSource("osm")?.loaded()) {
      fallar("no se pudo cargar la fuente del mapa");
    } else if (++erroresSeguidos >= 4) {
      fallar("las teselas del mapa fallan");
    }
  });
  gl.on("data", (e) => {
    const dato = e as unknown as { sourceId?: string; tile?: { state?: string } };
    if (dato.sourceId === "osm" && dato.tile?.state === "loaded") {
      cargadas++;
      erroresSeguidos = 0;
    }
  });
  gl.once("load", () => {
    cancelarEspera();
    if (!cargadas) return fallar("el mapa cargó sin ninguna tesela");
    lista = true;
    // La librería agrega la atribución al terminar de cargar aunque la capa ya
    // no esté a la vista.
    if (!visible()) mapaInicial.attributionControl?.removeAttribution(nueva.getAttribution());
  });
  const lienzo = gl.getCanvas();
  lienzo.addEventListener("webglcontextlost", () => {
    // MapLibre suelta su contexto a propósito al destruirse.
    if (capa !== nueva) return;
    const t = setTimeout(() => {
      if (capa === nueva) fallar("se perdió el contexto gráfico");
    }, MARGEN_CONTEXTO_MS);
    lienzo.addEventListener("webglcontextrestored", () => clearTimeout(t), { once: true });
  });
}

const CapaPersistente = (MaplibreGL as unknown as typeof L.Layer).extend({
  onAdd(this: CapaInterna, map: MapaInterno) {
    if (!this._glMap) {
      base.onAdd.call(this, map);
      vigilar(this, map);
    } else {
      map.getPane(this.getPaneName())!.appendChild(this._container);
      L.DomUtil.setTransform(this._glMap._actualCanvas, new L.Point(0, 0), 1);
      this._resizeContainer();
      this._glMap.resize();
      this._offset = map.containerPointToLayerPoint([0, 0]);
      this._update();
      if (map.options.zoomAnimation && map._proxy) {
        L.DomEvent.on(map._proxy, FIN_TRANSICION, this._transitionEnd, this);
      }
    }
    iniciarEspera();
  },
  onRemove(this: CapaInterna, map: MapaInterno) {
    if (map.options.zoomAnimation && map._proxy) {
      L.DomEvent.off(map._proxy, FIN_TRANSICION, this._transitionEnd, this);
    }
    this._container.remove();
    this._zooming = false;
    cancelarEspera();
  },
}) as unknown as new (opciones: object) => CapaInterna;

export function descartarCapaRoller() {
  if (!capa) return;
  const vieja = capa;
  capa = null; // antes de destruir: el aviso de contexto perdido ya no cuenta
  vieja.remove();
  vieja._glMap?.remove();
  lista = false;
  inservible = false;
  cancelarEspera();
}

// Muestra la capa (creándola solo la primera vez) y avisa si falla.
export function mostrarCapaRoller(map: L.Map, estilo: StyleSpecification, onFallo: () => void) {
  if (inservible) descartarCapaRoller();
  alFallar = onFallo;
  if (capa) {
    capa._glMap.setStyle(estilo);
  } else {
    capa = new CapaPersistente({ style: estilo, fadeDuration: 0 });
  }
  const actual = capa;
  actual.addTo(map);
  return {
    mapaGL: () => actual.getMaplibreMap(),
    cambiarEstilo: (nuevo: StyleSpecification) => actual.getMaplibreMap().setStyle(nuevo),
    ocultar: () => {
      if (alFallar === onFallo) alFallar = null;
      actual.remove();
    },
  };
}
