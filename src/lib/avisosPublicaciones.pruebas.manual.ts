// Verificación manual de qué publicaciones son novedad para la campana:
//
//   npx tsx src/lib/avisosPublicaciones.pruebas.manual.ts
import assert from "node:assert/strict";
import { estadoInicial, marcarVista, publicacionesNuevas } from "./avisosPublicaciones";
import type { Publicacion } from "./publicaciones";

const ahora = Date.parse("2027-01-10T12:00:00.000Z");
const pub = (id: number, createdAt: string) => ({ id, createdAt }) as Publicacion;
const ids = (l: Publicacion[]) => l.map((p) => p.id);

const antiguas = [pub(2, "2027-01-09T10:00:00.000Z"), pub(1, "2027-01-05T10:00:00.000Z")];
const estado = estadoInicial(antiguas);
assert.deepEqual(ids(publicacionesNuevas(antiguas, estado, ahora)), []);
console.log("OK: la primera vez no avisa de lo que ya existía");

const conNueva = [pub(3, "2027-01-10T11:00:00.000Z"), ...antiguas];
assert.deepEqual(ids(publicacionesNuevas(conNueva, estado, ahora)), [3]);
console.log("OK: avisa de la publicación nueva");

assert.deepEqual(ids(publicacionesNuevas(conNueva, marcarVista(estado, 3), ahora)), []);
console.log("OK: al tocarla deja de avisar");

assert.deepEqual(ids(publicacionesNuevas(conNueva, estado, ahora + 8 * 86_400_000)), []);
console.log("OK: a los 7 días deja de ser novedad");

assert.deepEqual(ids(publicacionesNuevas([pub(1, "2027-01-10T11:00:00.000Z")], estadoInicial([]), ahora)), [1]);
console.log("OK: si no había ninguna, la primera que llegue avisa");
