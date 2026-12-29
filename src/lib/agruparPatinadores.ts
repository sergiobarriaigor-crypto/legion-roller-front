import { distanciaHaversineKm } from "@/lib/geo";
import { TAM_AVATAR } from "@/lib/iconosMapa";

interface Ubicado {
  miembroId: number;
  lat: number;
  lon: number;
}

// Bajo este umbral, dos patinadores se consideran "el mismo punto" del mapa
// (~15 metros — el ancho de una plaza chica) y se agrupan en un solo marcador
// con insignia "+N" en vez de quedar superpuestos e inidentificables.
const UMBRAL_MISMO_PUNTO_KM = 0.015;

// Con el mapa alejado, personas a más de 15 m igual quedan encimadas en la
// pantalla: también se juntan las que se taparían más o menos la mitad del avatar.
const SEPARACION_MINIMA_PX = TAM_AVATAR * 0.6;

// Metros por píxel del mapa web en el ecuador con zoom 0 (teselas de 256 px).
const METROS_POR_PX_ZOOM_0 = 156543.03;

export function radioDeGrupoKm(zoom: number, lat: number): number {
  const metrosPorPx = (METROS_POR_PX_ZOOM_0 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return Math.max(UMBRAL_MISMO_PUNTO_KM, (SEPARACION_MINIMA_PX * metrosPorPx) / 1000);
}

// Junta a los que se verían encimados (comparando siempre contra el primero de
// cada grupo — alcanza para la cantidad de patinadores activos a la vez, no hace
// falta un algoritmo de clustering real). Sin `zoom` solo junta a los del mismo
// punto. `aparte`: personas que nunca entran a un grupo, para que se vea su
// ubicación exacta (SOS).
export function agruparPatinadores<T extends Ubicado>(
  miembros: T[],
  zoom?: number,
  aparte: (miembroId: number) => boolean = () => false,
): T[][] {
  const grupos: { radioKm: number; personas: T[] }[] = [];
  const solos: T[][] = [];
  for (const miembro of miembros) {
    if (aparte(miembro.miembroId)) {
      solos.push([miembro]);
      continue;
    }
    const punto = { lat: miembro.lat, lon: miembro.lon, timestamp: 0 };
    const grupo = grupos.find(
      ({ radioKm, personas: [primero] }) =>
        distanciaHaversineKm({ lat: primero.lat, lon: primero.lon, timestamp: 0 }, punto) < radioKm,
    );
    if (grupo) grupo.personas.push(miembro);
    else {
      const radioKm = zoom === undefined ? UMBRAL_MISMO_PUNTO_KM : radioDeGrupoKm(zoom, miembro.lat);
      grupos.push({ radioKm, personas: [miembro] });
    }
  }
  return [...grupos.map((g) => g.personas), ...solos];
}
