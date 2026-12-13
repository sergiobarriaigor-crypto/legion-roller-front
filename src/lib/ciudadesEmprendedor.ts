// Ciudades fijas del directorio de Impulsa (la misma lista de claves existe en
// backend/src/emprendedores/categorias.ts). Las coordenadas son el CENTRO de
// cada ciudad, no la dirección del negocio: "Cerca de mí" ordena por distancia
// a ese centro, así nadie tiene que publicar su dirección exacta.
// "delivery" (online / a domicilio) y "otra" no tienen centro: en "Cerca de
// mí" quedan al final de la lista.
export const CIUDADES_EMPRENDEDOR: readonly {
  clave: string;
  nombre: string;
  lat: number | null;
  lon: number | null;
}[] = [
  { clave: "puerto-montt", nombre: "Puerto Montt", lat: -41.4717, lon: -72.9369 },
  { clave: "puerto-varas", nombre: "Puerto Varas", lat: -41.3194, lon: -72.9853 },
  { clave: "alerce", nombre: "Alerce", lat: -41.4096, lon: -72.9028 },
  { clave: "llanquihue", nombre: "Llanquihue", lat: -41.2572, lon: -73.0049 },
  { clave: "frutillar", nombre: "Frutillar", lat: -41.1264, lon: -73.0589 },
  { clave: "delivery", nombre: "Delivery / online", lat: null, lon: null },
  { clave: "otra", nombre: "Otra ciudad", lat: null, lon: null },
];

// Los afiches anteriores no tienen ciudad (null): no se inventa una.
export function ciudadDe(clave: string | null | undefined) {
  return CIUDADES_EMPRENDEDOR.find((c) => c.clave === clave) ?? null;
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
