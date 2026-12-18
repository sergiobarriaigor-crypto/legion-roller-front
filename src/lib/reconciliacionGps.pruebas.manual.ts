// FASE 4 -- verificación manual de reconciliacionGps.ts (arquitectura
// congelada). Mismo patrón que gpsV2/pruebas.manual.ts y
// grabacionGps.pruebas.manual.ts: script autoejecutable, sin framework. Se
// corre con:
//
//   npx tsx src/lib/reconciliacionGps.pruebas.manual.ts
//
// Simula el plugin nativo "ReconciliacionGps" registrándolo con una
// implementación "web" ANTES de importar reconciliacionGps.ts (que hace su
// propio registerPlugin("ReconciliacionGps") sin argumentos -- Capacitor
// cachea por nombre y reutiliza la primera registración, así que la
// implementación fake queda activa). Todas las pruebas de carrera (G/H) usan
// un GANCHO explícito dentro del fake, nunca temporización real -- no
// dependen de qué gane el event loop.
import assert from "node:assert/strict";
import { registerPlugin } from "@capacitor/core";
import type { PosicionSimple } from "./geolocacionNativa";

// --- Estado "SQLite" simulado, en memoria --------------------------------
interface FilaFix {
  id: number;
  sesionId: string;
  lat: number;
  lon: number;
  timestamp: number;
}
interface FilaSesion {
  watcherId: string;
  inicio: number;
  ultimoFixTimestamp: number | null;
  estado: number;
  // FASE 4.1 -- metadatos mínimos (ver SesionGrabacionNativa, migración
  // VERSION_BD 1->2). `null` por defecto -- misma semántica que una sesión
  // histórica (creada antes de esta fase, sin estos campos).
  modo: string | null;
  mapeado: boolean | null;
}

let proximoId = 1;
let filas: FilaFix[] = [];
let sesiones = new Map<string, FilaSesion>();
let ganchoTrasUltimoFixId: (() => void) | null = null;
const llamadasMarcarEstado: Array<{ sesionId: string; estado: number }> = [];

function reiniciarFake(): void {
  proximoId = 1;
  filas = [];
  sesiones = new Map();
  ganchoTrasUltimoFixId = null;
  llamadasMarcarEstado.length = 0;
}

function crearSesionFake(sesionId: string, metadatos?: { modo?: string | null; mapeado?: boolean | null }): void {
  sesiones.set(sesionId, {
    watcherId: "w1",
    inicio: 1_000,
    ultimoFixTimestamp: null,
    estado: 0,
    modo: metadatos?.modo ?? null,
    mapeado: metadatos?.mapeado ?? null,
  });
}

function insertarFixFake(sesionId: string, lat: number, lon: number, timestamp: number): number {
  const id = proximoId++;
  filas.push({ id, sesionId, lat, lon, timestamp });
  const s = sesiones.get(sesionId);
  if (s) s.ultimoFixTimestamp = timestamp;
  return id;
}

const fakeImpl = {
  async getSesionesPendientes() {
    const sesionesArr = [...sesiones.entries()]
      .filter(([, s]) => s.estado !== 2)
      .map(([sesionId, s]) => ({
        sesionId,
        watcherId: s.watcherId,
        inicio: s.inicio,
        ultimoFixTimestamp: s.ultimoFixTimestamp,
        estado: s.estado,
        modo: s.modo,
        mapeado: s.mapeado,
      }));
    return { sesiones: sesionesArr };
  },
  async getFixes({ sesionId, afterId, limite }: { sesionId: string; afterId: number; limite: number }) {
    const fixes = filas
      .filter((f) => f.sesionId === sesionId && f.id > afterId)
      .sort((a, b) => a.id - b.id)
      .slice(0, limite)
      .map((f) => ({ nativeFixId: f.id, lat: f.lat, lon: f.lon, time: f.timestamp, accuracy: 8, speed: null, altitude: null }));
    return { fixes };
  },
  async getUltimoFixId({ sesionId }: { sesionId: string }) {
    const ids = filas.filter((f) => f.sesionId === sesionId).map((f) => f.id);
    const resultado = { ultimoFixId: ids.length ? Math.max(...ids) : -1 };
    // Gancho -- ver pruebas G/H más abajo: corre DESPUÉS de calcular el
    // resultado (con el estado de `filas` de ESE instante) pero ANTES de
    // devolverlo -- simula "algo se insertó y se entregó en vivo justo en
    // la ventana entre el último chequeo y el flip", el residuo exacto que
    // el diseño aprobado identificó y que el buffer debe cerrar.
    if (ganchoTrasUltimoFixId) {
      const g = ganchoTrasUltimoFixId;
      ganchoTrasUltimoFixId = null;
      g();
    }
    return resultado;
  },
  async marcarSesionEstado({ sesionId, estado }: { sesionId: string; estado: number }) {
    const s = sesiones.get(sesionId);
    if (s) s.estado = estado;
    llamadasMarcarEstado.push({ sesionId, estado });
  },
  async obtenerIdsHastaFrontera({ sesionId, fronteraFinal }: { sesionId: string; fronteraFinal: number }) {
    const ids = filas.filter((f) => f.sesionId === sesionId && f.id <= fronteraFinal).map((f) => f.id);
    return { ids };
  },
};

registerPlugin("ReconciliacionGps", { web: fakeImpl });

async function main(): Promise<void> {
  const {
    alFixLive,
    reconciliarSesion,
    obtenerSesionesPendientes,
    recuperarSesionesPendientes,
    marcarBackendConfirmada,
    olvidarSesion,
    clasificarSesionesPendientes,
    ESTADO_CERRADA,
  } = await import("./reconciliacionGps");

  function posConId(sesionId: string, nativeFixId: number, lat = -41.0, lon = -73.0, time = 1_000_000): PosicionSimple {
    return { lat, lon, accuracy: 8, time, speed: null, simulated: null, nativeFixId, nativeSessionId: sesionId };
  }

  let ok = 0;
  async function verificar(nombre: string, fn: () => void | Promise<void>): Promise<void> {
    reiniciarFake();
    await fn();
    ok++;
    console.log(`OK: ${nombre}`);
  }

  // D. Replay completo desde afterId=0.
  await verificar("D -- reconciliarSesion presenta todos los fixes existentes, en orden", async () => {
    const sesionId = "s-d";
    crearSesionFake(sesionId);
    insertarFixFake(sesionId, 0, 0, 1000);
    insertarFixFake(sesionId, 1, 1, 2000);
    insertarFixFake(sesionId, 2, 2, 3000);
    const presentados: PosicionSimple[] = [];
    await reconciliarSesion(sesionId, (p) => presentados.push(p));
    assert.equal(presentados.length, 3);
    assert.deepEqual(
      presentados.map((p) => p.time),
      [1000, 2000, 3000],
    );
  });

  // E. Dedup live/live -- el mismo nativeFixId dos veces en vivo.
  await verificar("E -- dedup live/live: mismo nativeFixId no se presenta dos veces", async () => {
    const sesionId = "s-e";
    const presentados: PosicionSimple[] = [];
    const pos = posConId(sesionId, 42);
    alFixLive(pos, (p) => presentados.push(p));
    alFixLive(pos, (p) => presentados.push(p));
    assert.equal(presentados.length, 1);
  });

  // F. Dedup live/replay -- un fix llega en vivo, luego el mismo id aparece
  // en una reconciliación (ej. reapertura) -- solo una presentación total.
  await verificar("F -- dedup live/replay: no se re-presenta lo ya visto en vivo", async () => {
    const sesionId = "s-f";
    crearSesionFake(sesionId);
    const nativeFixId = insertarFixFake(sesionId, 0, 0, 1000);
    const presentados: PosicionSimple[] = [];
    alFixLive(posConId(sesionId, nativeFixId, 0, 0, 1000), (p) => presentados.push(p));
    assert.equal(presentados.length, 1);
    await reconciliarSesion(sesionId, (p) => presentados.push(p));
    assert.equal(presentados.length, 1, "el mismo nativeFixId no debe volver a presentarse en la reconciliación");
  });

  // G. Carrera: broadcast ANTES del flip -- residuo exacto del diseño
  // aprobado (ventana entre el último chequeo y el flip síncrono). Usa el
  // gancho DENTRO de getUltimoFixId (ver fakeImpl arriba) para inyectar el
  // fix "en vivo" en el instante preciso, sin depender de scheduling real.
  await verificar("G -- carrera: fix vivo antes del flip queda bufferizado y se presenta 1 vez", async () => {
    const sesionId = "s-g";
    crearSesionFake(sesionId);
    const presentados: PosicionSimple[] = [];
    let nativeFixIdInyectado = -1;
    ganchoTrasUltimoFixId = () => {
      nativeFixIdInyectado = insertarFixFake(sesionId, 5, 5, 9000);
      alFixLive(posConId(sesionId, nativeFixIdInyectado, 5, 5, 9000), (p) => presentados.push(p));
    };
    await reconciliarSesion(sesionId, (p) => presentados.push(p));
    assert.notEqual(nativeFixIdInyectado, -1, "el gancho debe haber corrido");
    assert.equal(presentados.length, 1, "debe quedar presentado exactamente una vez (vía buffer, no perdido)");
    assert.equal(presentados[0].nativeFixId, nativeFixIdInyectado);
  });

  // H. Carrera: broadcast DESPUÉS del flip -- va directo por el camino
  // normal, con el Set como red de seguridad.
  await verificar("H -- carrera: fix vivo después del flip va directo, 1 sola vez", async () => {
    const sesionId = "s-h";
    crearSesionFake(sesionId);
    const presentados: PosicionSimple[] = [];
    await reconciliarSesion(sesionId, (p) => presentados.push(p)); // sesión vacía, termina rápido, flip a false
    const nativeFixId = insertarFixFake(sesionId, 9, 9, 9999);
    alFixLive(posConId(sesionId, nativeFixId, 9, 9, 9999), (p) => presentados.push(p));
    assert.equal(presentados.length, 1);
  });

  // I. Mismo fix visible por SQLite (ya en `filas`) Y bufferizado en vivo a
  // la vez -- una sola presentación (mismo mecanismo que G, aislado).
  await verificar("I -- mismo fix en SQLite + buffer -> una sola presentación", async () => {
    const sesionId = "s-i";
    crearSesionFake(sesionId);
    const presentados: PosicionSimple[] = [];
    let nativeFixIdInyectado = -1;
    ganchoTrasUltimoFixId = () => {
      // el fix YA existe en `filas` (SQLite) en este punto -- simula que
      // getFixes ya lo hubiera podido ver en una vuelta posterior, Y que
      // además llega bufferizado por el camino vivo.
      nativeFixIdInyectado = insertarFixFake(sesionId, 1, 1, 5000);
      alFixLive(posConId(sesionId, nativeFixIdInyectado, 1, 1, 5000), (p) => presentados.push(p));
    };
    await reconciliarSesion(sesionId, (p) => presentados.push(p));
    assert.equal(presentados.length, 1);
  });

  // J. Drenaje + flip síncrono -- después de reconciliarSesion(), CUALQUIER
  // fix vivo nuevo debe ir directo (reconciliando ya en false) -- confirma
  // que el flip realmente ocurrió y no quedó "colgado" en true.
  await verificar("J -- tras reconciliarSesion, un fix vivo nuevo no queda bufferizado", async () => {
    const sesionId = "s-j";
    crearSesionFake(sesionId);
    insertarFixFake(sesionId, 0, 0, 1000);
    const presentados: PosicionSimple[] = [];
    await reconciliarSesion(sesionId, (p) => presentados.push(p));
    assert.equal(presentados.length, 1);
    const nuevoId = insertarFixFake(sesionId, 2, 2, 2000);
    alFixLive(posConId(sesionId, nuevoId, 2, 2, 2000), (p) => presentados.push(p));
    assert.equal(presentados.length, 2, "el fix vivo posterior debe presentarse de inmediato, no quedar bufferizado");
  });

  // N. Crash/reopen -- una instancia "nueva" (Set descartado explícitamente,
  // simulando que el proceso murió) reconstruye TODO desde SQLite sin
  // importar nada de la instancia anterior. `procesado` ni existe en la API
  // (ver diseño: fuera de la lógica) -- nada que ignorar explícitamente,
  // la reconstrucción ya no lo consulta en absoluto.
  await verificar("N -- crash/reopen: instancia nueva reconstruye completo desde SQLite", async () => {
    const sesionId = "s-n";
    crearSesionFake(sesionId);
    insertarFixFake(sesionId, 0, 0, 1000);
    insertarFixFake(sesionId, 1, 1, 2000);
    const presentadosInstancia1: PosicionSimple[] = [];
    await reconciliarSesion(sesionId, (p) => presentadosInstancia1.push(p));
    assert.equal(presentadosInstancia1.length, 2);

    // "Muere el proceso" -- se descarta el estado efímero explícitamente.
    olvidarSesion(sesionId);

    const pendientes = await obtenerSesionesPendientes();
    assert.equal(pendientes.length, 1);
    assert.equal(pendientes[0].sesionId, sesionId);

    const presentadosInstancia2: PosicionSimple[] = [];
    const recuperadas = await recuperarSesionesPendientes((p) => presentadosInstancia2.push(p));
    assert.equal(recuperadas.length, 1);
    assert.equal(presentadosInstancia2.length, 2, "la instancia nueva debe volver a presentar TODOS los fixes");
  });

  // O/P. marcarBackendConfirmada: único punto que marca BACKEND_CONFIRMADA,
  // y descarta el estado efímero de esa sesión (ya no hace falta).
  await verificar("O/P -- marcarBackendConfirmada marca el estado y descarta el Set", async () => {
    const sesionId = "s-op";
    crearSesionFake(sesionId);
    insertarFixFake(sesionId, 0, 0, 1000);
    await reconciliarSesion(sesionId, () => {});
    let pendientes = await obtenerSesionesPendientes();
    assert.equal(pendientes.length, 1, "antes de confirmar, sigue pendiente");

    await marcarBackendConfirmada(sesionId);
    assert.equal(llamadasMarcarEstado.length, 1);
    assert.equal(llamadasMarcarEstado[0].sesionId, sesionId);
    assert.equal(llamadasMarcarEstado[0].estado, 2, "estado debe ser ESTADO_BACKEND_CONFIRMADA (2)");

    pendientes = await obtenerSesionesPendientes();
    assert.equal(pendientes.length, 0, "tras confirmar, ya no debe aparecer como pendiente");
  });

  // --- FASE 4.1 -- clasificación de sesiones pendientes ------------------
  // ACTIVA_NATIVA queda deliberadamente FUERA de este archivo: obtenerEstadoGrabacionNativa()
  // (geolocacionNativa.ts) corta antes de tocar el plugin cuando
  // Capacitor.isNativePlatform() es false (mismo patrón que
  // cerrarSesionNativaYObtenerFrontera) -- bajo Node/tsx siempre devuelve
  // activa=false, así que esa rama solo es verificable en dispositivo/
  // instrumentado (ver BackgroundGeolocationServiceLifecycleTest.java para
  // la lógica nativa real).

  await verificar("FASE 4.1 -- clasificación: sin modo -> RECUPERABLE_SIN_METADATOS", async () => {
    const sesionId = "s-clasif-sin-metadatos";
    crearSesionFake(sesionId); // modo/mapeado null -- sesión "histórica"
    const clasificadas = await clasificarSesionesPendientes();
    const s = clasificadas.find((c) => c.sesionId === sesionId);
    assert.ok(s, "la sesión debe aparecer clasificada");
    assert.equal(s!.clasificacion, "RECUPERABLE_SIN_METADATOS");
  });

  await verificar("FASE 4.1 -- clasificación: CERRADA con metadatos -> CERRADA_RECUPERABLE", async () => {
    const sesionId = "s-clasif-cerrada";
    crearSesionFake(sesionId, { modo: "patinando", mapeado: true });
    sesiones.get(sesionId)!.estado = ESTADO_CERRADA;
    const clasificadas = await clasificarSesionesPendientes();
    const s = clasificadas.find((c) => c.sesionId === sesionId);
    assert.ok(s);
    assert.equal(s!.clasificacion, "CERRADA_RECUPERABLE");
    assert.equal(s!.modo, "patinando");
    assert.equal(s!.mapeado, true);
  });

  await verificar("FASE 4.1 -- clasificación: ABIERTA con metadatos -> ORPHAN_RECUPERABLE", async () => {
    const sesionId = "s-clasif-orphan";
    crearSesionFake(sesionId, { modo: "ruta", mapeado: false });
    // estado se queda en ABIERTA (0, default de crearSesionFake) --
    // simula un proceso que murió sin llegar a cerrar la sesión.
    const clasificadas = await clasificarSesionesPendientes();
    const s = clasificadas.find((c) => c.sesionId === sesionId);
    assert.ok(s);
    assert.equal(s!.clasificacion, "ORPHAN_RECUPERABLE");
  });

  console.log(`\nTODO OK (${ok} verificaciones)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
