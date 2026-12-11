// Copia el worker de MapLibre a public/ para el Modo Roller.
import { copyFileSync, mkdirSync } from "node:fs";

const origen = new URL("../node_modules/maplibre-gl/dist/", import.meta.url);
const destino = new URL("../public/mapa-roller/motor/", import.meta.url);

mkdirSync(destino, { recursive: true });
for (const archivo of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  copyFileSync(new URL(archivo, origen), new URL(archivo, destino));
}