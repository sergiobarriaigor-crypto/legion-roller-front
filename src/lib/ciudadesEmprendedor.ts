import { COMUNAS_CHILE, REGIONES_CHILE } from "@/lib/comunasChile";

// Ciudad de un afiche de Impulsa. Son las 346 comunas de Chile (lib/comunasChile)
// más "alerce" (sector de Puerto Montt que la gente usa como ciudad) y "delivery"
// (trabaja online o a domicilio, sin comuna fija). Las coordenadas son el CENTRO
// de cada comuna, no la dirección del negocio: "Cerca de mí" ordena por distancia
// a ese centro, así nadie tiene que publicar su dirección exacta.
export interface Ciudad {
  clave: string;
  nombre: string;
  // Código de región (null en "delivery").
  region: number | null;
  lat: number | null;
  lon: number | null;
}

export const NOMBRE_DELIVERY = "Delivery / online";

export const CIUDADES_EMPRENDEDOR: readonly Ciudad[] = [
  ...COMUNAS_CHILE.map(([clave, nombre, region, lat, lon]) => ({ clave, nombre, region, lat, lon })),
  { clave: "alerce", nombre: "Alerce", region: 10, lat: -41.4096, lon: -72.9028 },
  { clave: "delivery", nombre: NOMBRE_DELIVERY, region: null, lat: null, lon: null },
];

const POR_CLAVE = new Map(CIUDADES_EMPRENDEDOR.map((c) => [c.clave, c]));

// Los afiches anteriores no tienen ciudad (null): no se inventa una.
export function ciudadDe(clave: string | null | undefined) {
  return (clave && POR_CLAVE.get(clave)) || null;
}

export function nombreRegion(cod: number) {
  return REGIONES_CHILE.find((r) => r.cod === cod)?.nombre ?? "";
}

// Comunas (y sectores como Alerce) de una región, en orden alfabético.
export function comunasDeRegion(cod: number) {
  return CIUDADES_EMPRENDEDOR.filter((c) => c.region === cod).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

// Valor del selector de región para una ciudad guardada: el código de la región,
// "delivery", o "" si no tiene (o es una clave que ya no se ofrece).
export function valorRegionDe(clave: string | null | undefined) {
  const c = ciudadDe(clave);
  if (!c) return "";
  return c.region == null ? "delivery" : String(c.region);
}

// Distancia en línea recta entre dos puntos (fórmula de Haversine), en km.
export function distanciaKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
