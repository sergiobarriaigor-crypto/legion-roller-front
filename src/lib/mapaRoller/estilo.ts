// Simbología del Modo Roller: única fuente de verdad para el estilo, la leyenda
// y la ficha. Copia del prototipo aprobado (estilo.mjs), solo tema oscuro.
// Nota: el recorrido grabado de la app es dorado (#C99A3D), por eso ninguna vía
// usa dorado ni amarillo.
import type { MapGeoJSONFeature, StyleSpecification } from "maplibre-gl";

export type VistaRoller = "vias" | "pavimento";

export interface Manifiesto {
  version: string;
  zoom: number;
}

export const COLORES = {
  fondo: "#0b121c",
  agua: "#12283d",
  verde: "#132419",
  edificio: "#16202e",
  casing: "#05090f",
  texto: "#c9d1dc",
  halo: "#0b121c",
  local: "#66738a",
  terciaria: "#939db0",
  principal: "#c58370",
  ciclovia: "#35d79b",
  ciclobanda: "#35d79b",
  compartida: "#4fb8f5",
  vereda: "#a48ee8",
  paseo: "#e58cf0",
  senda: "#a98a66",
  escalera: "#ff5a6e",
  adoquin: "#fff4dc",
  adocreto: "#fff4dc",
  malo: "#ff4fa0",
  lomo: "#ffffff",
  rejilla: "#35e0ee",
  solera: "#ff4fa0",
  borde: "#05090f",
  pavimentado: "#5aa6ff",
  sinpavimentar: "#e09a4a",
  sindato: "#5b6475",
} as const;

export type Simbolo = Exclude<
  keyof typeof COLORES,
  "fondo" | "agua" | "verde" | "edificio" | "casing" | "texto" | "halo" | "borde"
>;

type Expresion = unknown[];

export interface Definicion {
  nombre: string;
  filtro?: Expresion;
  ancho?: number;
  guion?: number[];
  // Capa propia (teselas de calles del país) en vez del mapa base.
  propia?: "compartidas" | "detalle";
  // Obstáculos puntuales.
  punto?: string[];
}

const cl: Expresion = ["get", "class"];
const sub: Expresion = ["get", "subclass"];
const esPath: Expresion = ["==", cl, "path"];

const CAT: Partial<Record<Simbolo, Definicion>> = {
  ciclovia: {
    nombre: "Ciclovía",
    filtro: ["all", esPath, ["any", ["==", sub, "cycleway"], ["==", ["get", "bicycle"], "designated"]]],
    ancho: 3.6,
  },
  ciclobanda: { nombre: "Ciclobanda en la calzada", ancho: 1.6, guion: [2.2, 1.2], propia: "detalle" },
  compartida: { nombre: "Calle compartida", ancho: 2.1, propia: "compartidas" },
  vereda: {
    nombre: "Vereda / paso",
    filtro: ["all", esPath, ["==", sub, "footway"], ["!=", ["get", "bicycle"], "designated"]],
    ancho: 1.1,
  },
  paseo: { nombre: "Paseo peatonal", filtro: ["all", esPath, ["==", sub, "pedestrian"]], ancho: 3 },
  local: { nombre: "Calle", filtro: ["match", cl, ["minor", "service"], true, false], ancho: 1.7 },
  terciaria: { nombre: "Calle colectora", filtro: ["==", cl, "tertiary"], ancho: 2.4 },
  principal: {
    nombre: "Avenida / vía principal",
    filtro: ["match", cl, ["motorway", "trunk", "primary", "secondary"], true, false],
    ancho: 2.8,
  },
  senda: {
    nombre: "Senda / huella",
    filtro: [
      "any",
      ["all", esPath, ["match", sub, ["path", "bridleway"], true, false], ["!=", ["get", "bicycle"], "designated"]],
      ["==", cl, "track"],
    ],
    ancho: 1.4,
    guion: [2, 1.6],
  },
  escalera: { nombre: "Escaleras", filtro: ["all", esPath, ["==", sub, "steps"]], ancho: 3, guion: [0.5, 0.5] },
};

const ORDEN: Simbolo[] = [
  "local",
  "terciaria",
  "principal",
  "compartida",
  "senda",
  "vereda",
  "paseo",
  "ciclovia",
  "ciclobanda",
  "escalera",
];

// Lo que afecta al patinador. Se muestra en las dos vistas.
const PATIN: Partial<Record<Simbolo, Definicion>> = {
  adoquin: { nombre: "Adoquín de piedra", filtro: ["==", ["get", "material"], "adoquin"], ancho: 1.7, guion: [0.7, 0.9] },
  adocreto: { nombre: "Adocreto / baldosa", filtro: ["==", ["get", "material"], "adocreto"], ancho: 0.7, guion: [0.6, 2] },
  malo: { nombre: "Pavimento en mal estado", filtro: ["==", ["get", "estado"], "malo"], ancho: 1.6, guion: [1.4, 1] },
  lomo: { nombre: "Lomo de toro / reductor", punto: ["lomo", "bandas"] },
  rejilla: { nombre: "Rejilla / paso canadiense", punto: ["rejilla"] },
  solera: { nombre: "Solera alta", punto: ["solera"] },
};

const PAV: Partial<Record<Simbolo, Definicion>> = {
  pavimentado: { nombre: "Pavimentado", filtro: ["==", ["get", "surface"], "paved"] },
  sinpavimentar: { nombre: "Sin pavimentar", filtro: ["==", ["get", "surface"], "unpaved"], guion: [1.6, 1.2] },
  sindato: { nombre: "Sin dato", filtro: ["!", ["match", ["get", "surface"], ["paved", "unpaved"], true, false]] },
};

const LEYENDA_VIAS: Simbolo[] = [
  "ciclovia",
  "ciclobanda",
  "compartida",
  "paseo",
  "vereda",
  "local",
  "terciaria",
  "principal",
  "senda",
  "escalera",
];
const LEYENDA_PAVIMENTO: Simbolo[] = ["pavimentado", "sinpavimentar", "sindato"];
const LEYENDA_PATIN: Simbolo[] = ["adoquin", "adocreto", "malo", "lomo", "rejilla", "solera"];

export function seccionesLeyenda(vista: VistaRoller): { titulo: string; entradas: [Simbolo, Definicion][] }[] {
  const defs = vista === "vias" ? CAT : PAV;
  const claves = vista === "vias" ? LEYENDA_VIAS : LEYENDA_PAVIMENTO;
  return [
    { titulo: vista === "vias" ? "Vías" : "Pavimento", entradas: claves.map((k) => [k, defs[k]!]) },
    { titulo: "Para patinar", entradas: LEYENDA_PATIN.map((k) => [k, PATIN[k]!]) },
  ];
}

const VIARIAS: Expresion = [
  "match",
  cl,
  ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service", "track", "path"],
  true,
  false,
];
const LINEA: Expresion = ["==", ["geometry-type"], "LineString"];
const zoomAncho = (w: number): Expresion => [
  "interpolate",
  ["exponential", 1.5],
  ["zoom"],
  11,
  w * 0.45,
  14,
  w * 1.25,
  17,
  w * 3.4,
  19,
  w * 6.5,
];

// manifiesto null = sin las capas propias (el mapa funciona igual).
export function crearEstilo({
  vista,
  ocultas,
  manifiesto,
  base,
}: {
  vista: VistaRoller;
  ocultas: ReadonlySet<Simbolo>;
  manifiesto: Manifiesto | null;
  base: string;
}): StyleSpecification {
  const C = COLORES;
  const capa = (id: string, fuenteCapa: string, extra: object) => ({
    id,
    source: "osm",
    "source-layer": fuenteCapa,
    ...extra,
  });
  const propia = (id: string, fuenteCapa: string, extra: object) => ({
    id,
    source: "roller",
    "source-layer": fuenteCapa,
    ...extra,
  });
  const trazo = (guion?: number[]) => ({ "line-cap": guion ? "butt" : "round", "line-join": "round" });
  const pintura = (color: string, ancho: number, guion?: number[]) => ({
    "line-color": color,
    "line-width": zoomAncho(ancho),
    ...(guion ? { "line-dasharray": guion } : {}),
  });

  const layers: object[] = [
    { id: "fondo", type: "background", paint: { "background-color": C.fondo } },
    capa("cobertura", "landcover", {
      type: "fill",
      filter: ["match", cl, ["wood", "grass", "wetland"], true, false],
      paint: { "fill-color": C.verde, "fill-opacity": 0.7 },
    }),
    capa("parques", "park", { type: "fill", paint: { "fill-color": C.verde } }),
    capa("agua", "water", { type: "fill", paint: { "fill-color": C.agua } }),
    capa("cursos", "waterway", { type: "line", paint: { "line-color": C.agua, "line-width": 1.2 } }),
    capa("edificios", "building", { type: "fill", minzoom: 14, paint: { "fill-color": C.edificio } }),
    capa("paseo-area", "transportation", {
      type: "fill",
      filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", sub, "pedestrian"]],
      paint: { "fill-color": C.paseo, "fill-opacity": 0.18 },
    }),
    capa("borde", "transportation", {
      type: "line",
      minzoom: 13,
      filter: ["all", LINEA, VIARIAS, ["!", esPath]],
      layout: trazo(),
      paint: { "line-color": C.casing, "line-width": zoomAncho(3.4) },
    }),
  ];

  if (vista === "vias") {
    for (const k of ORDEN) {
      if (ocultas.has(k)) continue;
      const c = CAT[k]!;
      if (c.propia) {
        if (manifiesto) {
          layers.push(
            propia("v-" + k, c.propia, {
              type: "line",
              minzoom: 12,
              ...(k === "ciclobanda" ? { filter: ["==", ["get", "ciclobanda"], 1] } : {}),
              layout: trazo(c.guion),
              paint: pintura(C[k], c.ancho!, c.guion),
            }),
          );
        }
        continue;
      }
      // La ciclovía es la prioridad: lleva un borde propio para que resalte.
      if (k === "ciclovia") {
        layers.push(
          capa("v-ciclovia-borde", "transportation", {
            type: "line",
            filter: ["all", LINEA, c.filtro],
            layout: trazo(),
            paint: { "line-color": C.casing, "line-width": zoomAncho(c.ancho! + 2) },
          }),
        );
      }
      layers.push(
        capa("v-" + k, "transportation", {
          type: "line",
          filter: ["all", LINEA, c.filtro],
          layout: trazo(c.guion),
          paint: pintura(C[k], c.ancho!, c.guion),
        }),
      );
    }
  } else {
    for (const k of ["sindato", "pavimentado", "sinpavimentar"] as const) {
      if (ocultas.has(k)) continue;
      const p = PAV[k]!;
      layers.push(
        capa("p-" + k, "transportation", {
          type: "line",
          filter: ["all", LINEA, VIARIAS, p.filtro],
          layout: trazo(p.guion),
          paint: pintura(C[k], k === "sindato" ? 1.2 : 2.2, p.guion),
        }),
      );
    }
  }

  // Textura de material y estado encima de la vía, sin tapar su color. Si se
  // oculta en la leyenda queda transparente (no se quita), para que la ficha
  // siga diciendo la verdad al tocar.
  if (manifiesto) {
    for (const k of ["adocreto", "adoquin", "malo"] as const) {
      const c = PATIN[k]!;
      layers.push(
        propia("x-" + k, "detalle", {
          type: "line",
          // El adocreto es muy común en veredas: aparece recién de cerca.
          minzoom: k === "adocreto" ? 15.5 : 13,
          filter: c.filtro,
          layout: trazo(c.guion),
          paint: { ...pintura(C[k], c.ancho!, c.guion), "line-opacity": ocultas.has(k) ? 0 : 0.95 },
        }),
      );
    }
  }

  const rotulo = { "text-color": C.texto, "text-halo-color": C.halo };
  layers.push(
    capa("nombres", "transportation_name", {
      type: "symbol",
      minzoom: 14,
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
      },
      paint: { ...rotulo, "text-halo-width": 1.6 },
    }),
    capa("lugares", "place", {
      type: "symbol",
      maxzoom: 15,
      filter: ["match", cl, ["city", "town", "village", "suburb", "neighbourhood"], true, false],
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 13 },
      paint: { ...rotulo, "text-halo-width": 1.8 },
    }),
  );

  if (manifiesto) {
    for (const k of ["lomo", "rejilla", "solera"] as const) {
      if (ocultas.has(k)) continue;
      layers.push(
        propia("o-" + k, "obstaculos", {
          type: "circle",
          minzoom: 14,
          filter: ["match", ["get", "tipo"], PATIN[k]!.punto, true, false],
          paint: {
            "circle-color": C[k],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 2.6, 17, 6],
            "circle-stroke-color": C.borde,
            "circle-stroke-width": 1.6,
          },
        }),
      );
    }
  }

  const sources: Record<string, object> = { osm: { type: "vector", url: "https://tiles.openfreemap.org/planet" } };
  // minzoom = maxzoom: el mapa pide solo las teselas del sector visible y las
  // amplía al acercarse.
  if (manifiesto) {
    sources.roller = {
      type: "vector",
      tiles: [`${base}/teselas/${manifiesto.version}/{z}/{x}/{y}.pbf`],
      minzoom: manifiesto.zoom,
      maxzoom: manifiesto.zoom,
      attribution: "Calles Roller © OpenStreetMap (ODbL)",
    };
  }

  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources,
    layers,
  } as unknown as StyleSpecification;
}

const TIPOS: Record<string, string> = {
  cycleway: "Ciclovía",
  footway: "Vereda / paso",
  pedestrian: "Paseo peatonal",
  path: "Senda",
  steps: "Escaleras",
  motorway: "Autopista",
  trunk: "Troncal",
  primary: "Primaria",
  secondary: "Secundaria",
  tertiary: "Colectora",
  minor: "Calle",
  residential: "Calle",
  unclassified: "Calle",
  living_street: "Calle compartida",
  service: "Calle de servicio",
  track: "Huella",
};
const OBSTACULOS: Record<string, string> = {
  lomo: "Lomo de toro / reductor",
  bandas: "Bandas reductoras",
  rejilla: "Rejilla / paso canadiense",
  solera: "Solera alta",
};

// Ficha: solo atributos presentes en el dato; lo ausente se declara "sin dato".
export function filasFicha(feature: MapGeoJSONFeature): [string, string][] {
  const p = feature.properties as Record<string, string | undefined>;
  const fuente: [string, string] = ["Fuente", "OpenStreetMap (puede estar desactualizado)"];
  const tipo = (v: string | undefined) => (v ? (TIPOS[v] ?? v) : "Sin dato");
  if (feature.sourceLayer === "obstaculos") {
    return [["Obstáculo", OBSTACULOS[p.tipo ?? ""] ?? p.tipo ?? "Sin dato"], fuente];
  }
  if (feature.sourceLayer === "detalle") {
    const material = { adoquin: "Adoquín de piedra", adocreto: "Adocreto / baldosa" }[
      p.material as "adoquin" | "adocreto"
    ];
    return [
      ["Tipo", tipo(p.via)],
      ...(p.ciclobanda ? ([["Ciclobanda", "Sí, en la calzada"]] as [string, string][]) : []),
      ["Material", material ?? "Sin dato"],
      ["Estado", p.estado ? "Mal estado" : "Sin dato"],
      ["Pendiente", "No disponible"],
      ["Seguridad", "No se evalúa"],
      fuente,
    ];
  }
  const compartida = feature.sourceLayer === "compartidas";
  const superficie = p.surface === "paved" ? "Pavimentado" : p.surface === "unpaved" ? "Sin pavimentar" : "Sin dato";
  const permisos: Record<string, string> = {
    yes: "Permitidas",
    no: "No permitidas",
    permissive: "Toleradas",
    designated: "Vía designada",
  };
  return [
    [
      "Tipo",
      compartida
        ? "Calle compartida (según OpenStreetMap)"
        : tipo(TIPOS[p.subclass ?? ""] ? p.subclass : (p.class ?? p.subclass)),
    ],
    ["Pavimento", superficie],
    ...(compartida
      ? []
      : ([["Bicicletas (OSM)", permisos[p.bicycle ?? ""] ?? p.bicycle ?? "Sin dato"]] as [string, string][])),
    ["Estado", "Sin dato"],
    ["Pendiente", "No disponible"],
    ["Seguridad", "No se evalúa"],
  ];
}

// Entre lo que hay bajo el dedo: primero un obstáculo, luego el detalle de
// material y al final la vía.
export function elegirFicha(features: MapGeoJSONFeature[]): MapGeoJSONFeature | undefined {
  const linea = (capas: string[]) =>
    features.find((f) => capas.includes(f.sourceLayer ?? "") && f.geometry.type.includes("LineString"));
  return (
    features.find((f) => f.sourceLayer === "obstaculos") ??
    linea(["detalle"]) ??
    linea(["transportation", "compartidas"])
  );
}
