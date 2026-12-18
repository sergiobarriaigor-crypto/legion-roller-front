// FASE 4.2B -- verificación manual de la orquestación de recuperación
// (detección → clasificación → reconstrucción → reattach → replay → live),
// ver grabacionGps.ts (intentarRecuperarGrabacionActiva/guard de doble
// watcher) y reconciliacionGps.ts (reattacharYReplayActivaNativa). Mismo
// patrón que los demás *.pruebas.manual.ts: script autoejecutable, sin
// framework. Se corre con:
//
//   npx tsx src/lib/recuperacionGrabacion.pruebas.manual.ts
//
// A diferencia de los otros archivos de prueba de este proyecto (que corren
// bajo la rama WEB de Capacitor, con Capacitor.isNativePlatform()===false),
// ESTE archivo necesita ejercitar la rama NATIVA real (getEstadoGrabacionNativa,
// reattacharWatcher, addWatcher) -- se fuerza forzando `globalThis.androidBridge`
// ANTES de cualquier uso de @capacitor/core (getPlatformId lo lee en cada
// llamada a getPlatform()/isNativePlatform(), de forma perezosa -- confirmado
// leyendo @capacitor/core/dist/index.cjs.js). Con eso, `platform` pasa a ser
// "android", así que los fakes de abajo se registran con esa clave (nunca
// "web") -- confirmado que registerPlugin() enruta por `platform in
// jsImplementations` sin necesitar ningún puente nativo real (pluginHeader
// nunca se puebla bajo Node, así que jamás intenta el canal nativo real).
// Los demás plugins nativos que iniciarGrabacionGps toca de paso
// (GrabacionRecursos/DisponibilidadUbicacion/DiagnosticoProveedor/
// PushNotifications) NO se fakean acá a propósito -- todos ya envuelven sus
// llamadas en try/catch propio (ver recursosGrabacion.ts,
// disponibilidadUbicacion.ts, gpsV2/diagnosticoNativo.ts,
// geolocacionNativa.ts) y no deben bloquear ni afectar el resultado.
import assert from "node:assert/strict";
import { registerPlugin } from "@capacitor/core";

(globalThis as unknown as { androidBridge: unknown }).androidBridge = {};

// --- Fake nativo mínimo: BackgroundGeolocation ---------------------------
interface WatcherFake {
  id: string;
  callback: (posicion?: Record<string, unknown>, error?: Error) => void;
}
let watchersFake: WatcherFake[] = [];
let sesionNativaActivaFake: string | null = null;
let llamadasAddWatcher = 0;
let llamadasRemoveWatcher: string[] = [];
let proximoCallbackId = 1;

function nuevoCallbackId(): string {
  return `cb-${proximoCallbackId++}`;
}

function reiniciarFakeNativo(): void {
  watchersFake = [];
  sesionNativaActivaFake = null;
  llamadasAddWatcher = 0;
  llamadasRemoveWatcher = [];
}

// Construye directamente el estado "hay un watcher nativo activo para
// sesionId" -- simula lo que Fase 2/4/4.2A ya garantizan del lado nativo
// (Service+watcher sobreviven al crash), sin necesitar re-simular todo el
// ciclo de vida de BackgroundGeolocationService acá (ya cubierto por
// BackgroundGeolocationServiceLifecycleTest.java).
function simularWatcherNativoActivo(sesionId: string, watcherId: string): void {
  watchersFake = [{ id: watcherId, callback: () => {} }];
  sesionNativaActivaFake = sesionId;
}

function emitirFixNativo(watcherId: string, lat: number, lon: number, timeMs: number, nativeFixId: number, nativeSessionId: string): void {
  const w = watchersFake.find((x) => x.id === watcherId);
  if (!w) throw new Error(`emitirFixNativo: no hay watcher con id ${watcherId}`);
  w.callback(
    {
      latitude: lat,
      longitude: lon,
      accuracy: 8,
      altitude: null,
      altitudeAccuracy: null,
      simulated: false,
      bearing: null,
      speed: null,
      time: timeMs,
      nativeFixId,
      nativeSessionId,
    },
    undefined,
  );
}

const fakeBackgroundGeolocation = {
  async addWatcher(_options: Record<string, unknown>, callback: WatcherFake["callback"]) {
    llamadasAddWatcher++;
    const id = nuevoCallbackId();
    watchersFake.push({ id, callback });
    return id;
  },
  async removeWatcher(options: { id: string }) {
    llamadasRemoveWatcher.push(options.id);
    watchersFake = watchersFake.filter((w) => w.id !== options.id);
  },
  async getEstadoGrabacionNativa() {
    if (watchersFake.length !== 1) return { activa: false, nativeSessionId: null, watcherId: null };
    return { activa: true, nativeSessionId: sesionNativaActivaFake, watcherId: watchersFake[0].id };
  },
  async reattacharWatcher(options: { nativeSessionId: string }, callback: WatcherFake["callback"]) {
    const id = nuevoCallbackId();
    if (watchersFake.length !== 1 || sesionNativaActivaFake !== options.nativeSessionId) {
      // Mismo comportamiento real (ver auditoría Fase 4.2A): la promesa se
      // resuelve igual con un id, el fallo llega por el callback.
      queueMicrotask(() => callback(undefined, new Error("reattach fallido (simulado)")));
      return id;
    }
    watchersFake[0].id = id;
    watchersFake[0].callback = callback;
    // FASE 4.2B -- mismo ack real: call.resolve() sin payload en el
    // camino de éxito (bug corregido tras esta ronda, ver
    // BackgroundGeolocation.java) -- el callback se invoca una vez con
    // (undefined, undefined), nunca con un Location inventado.
    queueMicrotask(() => callback(undefined, undefined));
    return id;
  },
  async cerrarSesionYObtenerFrontera(options: { sesionId: string }) {
    const fixes = filas.filter((f) => f.sesionId === options.sesionId);
    const fronteraFinal = fixes.length ? Math.max(...fixes.map((f) => f.id)) : -1;
    return { fronteraFinal, fronteraCount: fixes.length };
  },
};

// --- Fake SQLite mínimo: ReconciliacionGps --------------------------------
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
  modo: string | null;
  mapeado: boolean | null;
}
let proximoFixId = 1;
let filas: FilaFix[] = [];
let sesiones = new Map<string, FilaSesion>();
let ganchoTrasUltimoFixId: ((sesionId: string) => void) | null = null;

function reiniciarFakeSqlite(): void {
  proximoFixId = 1;
  filas = [];
  sesiones = new Map();
  ganchoTrasUltimoFixId = null;
}

function crearSesionSqlite(
  sesionId: string,
  opciones: { watcherId?: string; modo?: string | null; mapeado?: boolean | null; estado?: number; inicio?: number },
): void {
  sesiones.set(sesionId, {
    watcherId: opciones.watcherId ?? "w1",
    inicio: opciones.inicio ?? 1000,
    ultimoFixTimestamp: null,
    estado: opciones.estado ?? 0,
    modo: opciones.modo ?? null,
    mapeado: opciones.mapeado ?? null,
  });
}

function insertarFixSqlite(sesionId: string, lat: number, lon: number, timestamp: number): number {
  const id = proximoFixId++;
  filas.push({ id, sesionId, lat, lon, timestamp });
  const s = sesiones.get(sesionId);
  if (s) s.ultimoFixTimestamp = timestamp;
  return id;
}

const fakeReconciliacionGps = {
  async getSesionesPendientes() {
    const arr = [...sesiones.entries()]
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
    return { sesiones: arr };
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
    if (ganchoTrasUltimoFixId) {
      const g = ganchoTrasUltimoFixId;
      ganchoTrasUltimoFixId = null;
      g(sesionId);
    }
    return resultado;
  },
  async marcarSesionEstado({ sesionId, estado }: { sesionId: string; estado: number }) {
    const s = sesiones.get(sesionId);
    if (s) s.estado = estado;
  },
  async obtenerIdsHastaFrontera({ sesionId, fronteraFinal }: { sesionId: string; fronteraFinal: number }) {
    const ids = filas.filter((f) => f.sesionId === sesionId && f.id <= fronteraFinal).map((f) => f.id);
    return { ids };
  },
};

registerPlugin("BackgroundGeolocation", { android: fakeBackgroundGeolocation });
registerPlugin("ReconciliacionGps", { android: fakeReconciliacionGps });

// FASE 4.2C -- formas locales mínimas para las pruebas del evaluador puro
// (evaluarFixParaPuntoOficial) -- coinciden estructuralmente con
// PuntoGps/EstadoFiltroOficial de grabacionGps.ts, sin necesitar importar
// el tipo (evita depender del orden de exports del módulo bajo prueba).
type PuntoLocal = { lat: number; lon: number; timestamp: number };
type EstadoLocal = { puntos: PuntoLocal[]; pendiente: PuntoLocal | null };

async function main(): Promise<void> {
  const {
    iniciarGrabacionGps,
    detenerGrabacionGps,
    detenerGrabacionGpsConReconciliacion,
    obtenerGrabacionActiva,
    hayGrabacionActiva,
    intentarRecuperarGrabacionActiva,
    obtenerSesionesRecuperables,
    evaluarFixParaPuntoOficial,
  } = await import("./grabacionGps");
  const { alFixLive, reconciliarSesion } = await import("./reconciliacionGps");

  let ok = 0;
  async function verificar(nombre: string, fn: () => void | Promise<void>): Promise<void> {
    await fn();
    ok++;
    console.log(`OK: ${nombre}`);
  }

  // iniciarSeguimientoUbicacion() (rama nativa) dispara un IIFE async NO
  // esperado por iniciarGrabacionGps() (mismo patrón que la rama web, ver
  // geolocacionNativa.ts) -- devuelve el DetenerSeguimiento sincrónicamente,
  // antes de que PushNotifications.requestPermissions()/addWatcher() reales
  // (acá, fake) terminen de resolver. Un `await` de un macrotask alcanza
  // para dejar correr esos microtasks pendientes antes de verificar el fake.
  function dormir(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // A. Sin watcher/sesiones -> NINGUNA -> inicio normal permitido.
  await verificar("A -- sin nada pendiente: iniciarGrabacionGps crea el watcher normalmente", async () => {
    reiniciarFakeNativo();
    reiniciarFakeSqlite();
    await iniciarGrabacionGps("patinando", false, () => {
      throw new Error("onError() no debería dispararse");
    });
    await dormir(10);
    assert.equal(llamadasAddWatcher, 1);
    assert.equal(hayGrabacionActiva(), true);
    detenerGrabacionGps();
  });

  // B-G, J-L. Escenario combinado de recuperación -- intentarRecuperarGrabacionActiva()
  // está diseñada para correr UNA sola vez por proceso (mismo criterio que
  // en producción: una vez por app), así que las clasificaciones se prueban
  // todas juntas en una sola corrida real, tal como ocurriría en un
  // dispositivo con varias sesiones pendientes a la vez.
  reiniciarFakeNativo();
  reiniciarFakeSqlite();

  // Coordenadas reales y deltas de tiempo pensados para pasar el filtro de
  // "salto sospechoso" (KMH_SALTO_SOSPECHOSO=115km/h, ver grabacionGps.ts)
  // -- cada fix está a ~55m del anterior con ~10s de diferencia real
  // (~20km/h), nunca un salto absurdo que dejaría el punto "pendiente de
  // confirmar" en vez de aceptado.
  const LAT0 = -41.4693;
  const LON0 = -72.9424;
  const DELTA_LAT_55M = 0.0005;

  crearSesionSqlite("s-activa", { modo: "patinando", mapeado: true, estado: 0, inicio: 5000 });
  insertarFixSqlite("s-activa", LAT0, LON0, 5100);
  simularWatcherNativoActivo("s-activa", "watcher-viejo-preexistente");

  // FASE 4.2C -- desde esta ronda, CERRADA/ORPHAN pasan por el MISMO
  // evaluador V1 (evaluarFixParaPuntoOficial) que el camino live, así que
  // sus coordenadas/timestamps sintéticos deben ser igual de "realistas"
  // (dentro de KMH_SALTO_SOSPECHOSO) que los de s-activa arriba -- antes de
  // esta ronda esto no importaba (se empujaban crudos sin filtro).
  crearSesionSqlite("s-cerrada", { modo: "ruta", mapeado: false, estado: 1, inicio: 6000 });
  insertarFixSqlite("s-cerrada", LAT0 + 0.01, LON0, 6100);
  insertarFixSqlite("s-cerrada", LAT0 + 0.01 + DELTA_LAT_55M, LON0, 16_100);

  crearSesionSqlite("s-orphan", { modo: "patinando", mapeado: null, estado: 0, inicio: 7000 });
  insertarFixSqlite("s-orphan", LAT0 + 0.02, LON0, 7100);

  crearSesionSqlite("s-sin-metadatos", { modo: null, estado: 0, inicio: 8000 });
  insertarFixSqlite("s-sin-metadatos", LAT0 + 0.03, LON0, 8100);

  // Gancho -- simula un fix que llega EN VIVO (por el watcher recién
  // reattachado) justo durante el doble-chequeo del replay de "s-activa",
  // Y que además queda persistido en SQLite en ese mismo instante (mismo
  // patrón que las pruebas G/I de reconciliacionGps.pruebas.manual.ts).
  let nativeFixIdInyectado = -1;
  ganchoTrasUltimoFixId = (sesionId) => {
    if (sesionId !== "s-activa" || nativeFixIdInyectado !== -1) return;
    const lat = LAT0 + DELTA_LAT_55M;
    const t = 15_100; // ~10s después del primer fix -- ~20km/h, nunca "salto sospechoso"
    nativeFixIdInyectado = insertarFixSqlite("s-activa", lat, LON0, t);
    const watcherActual = watchersFake.find(() => sesionNativaActivaFake === "s-activa");
    if (watcherActual) {
      emitirFixNativo(watcherActual.id, lat, LON0, t, nativeFixIdInyectado, "s-activa");
    }
  };

  await verificar("B -- ACTIVA_NATIVA: reconstruye modo/mapeado/inicioGrabacion desde SQLite", async () => {
    await intentarRecuperarGrabacionActiva();
    const estado = obtenerGrabacionActiva();
    assert.ok(estado, "grabacionActiva debe quedar reconstruida");
    assert.equal(estado!.modo, "patinando");
    assert.equal(estado!.mapeado, true);
    assert.equal(estado!.inicioGrabacion, 5000);
    assert.equal(estado!.rodadaUnidaId, null, "rodadaUnidaId nunca se inventa");
    assert.equal(estado!.avisoInactividadDesde, null);
  });

  await verificar("C -- ACTIVA_NATIVA: reattach, nunca addWatcher", () => {
    assert.equal(llamadasAddWatcher, 0, "addWatcher() nunca debe llamarse para una sesión ACTIVA_NATIVA");
    assert.equal(hayGrabacionActiva(), true);
  });

  await verificar("D/E/G -- replay + fix vivo intercalado: ambos presentes, sin duplicados", () => {
    assert.notEqual(nativeFixIdInyectado, -1, "el gancho debe haber corrido durante el replay de s-activa");
    const puntos = obtenerGrabacionActiva()!.puntos;
    assert.equal(puntos.length, 2, "los 2 fixes de s-activa (el persistido antes + el inyectado durante el replay) deben quedar, cada uno una sola vez");
    const timestamps = puntos.map((p) => p.timestamp).sort((a, b) => a - b);
    assert.deepEqual(timestamps, [5100, 15_100]);
  });

  await verificar("J -- CERRADA_RECUPERABLE: replay completo, sin watcher, sin POST", () => {
    const recuperables = obtenerSesionesRecuperables();
    const cerrada = recuperables.find((s) => s.sesionId === "s-cerrada");
    assert.ok(cerrada, "s-cerrada debe aparecer como recuperable");
    assert.equal(cerrada!.clasificacion, "CERRADA_RECUPERABLE");
    assert.equal(cerrada!.modo, "ruta");
    assert.equal(cerrada!.mapeado, false);
    assert.equal(cerrada!.puntos.length, 2);
    // Ningún watcher nativo se creó para esta sesión -- solo el reattach
    // de s-activa contó (verificado en C); acá solo confirmamos que
    // sigue en 0.
    assert.equal(llamadasAddWatcher, 0);
  });

  await verificar("K -- ORPHAN_RECUPERABLE: replay completo, sin watcher, sin POST", () => {
    const recuperables = obtenerSesionesRecuperables();
    const orphan = recuperables.find((s) => s.sesionId === "s-orphan");
    assert.ok(orphan, "s-orphan debe aparecer como recuperable");
    assert.equal(orphan!.clasificacion, "ORPHAN_RECUPERABLE");
    assert.equal(orphan!.mapeado, false, "mapeado null -> false (nunca se infiere true)");
    assert.equal(orphan!.puntos.length, 1);
  });

  await verificar("L -- RECUPERABLE_SIN_METADATOS: sin reconstrucción oficial", () => {
    const recuperables = obtenerSesionesRecuperables();
    const sinMetadatos = recuperables.find((s) => s.sesionId === "s-sin-metadatos");
    assert.equal(sinMetadatos, undefined, "una sesión sin modo NUNCA debe aparecer reconstruida");
  });

  await verificar("F -- tras el drain, un fix vivo nuevo se presenta de inmediato (no bufferizado)", () => {
    const watcherActual = watchersFake.find(() => sesionNativaActivaFake === "s-activa");
    assert.ok(watcherActual);
    const antes = obtenerGrabacionActiva()!.puntos.length;
    emitirFixNativo(watcherActual!.id, LAT0 + DELTA_LAT_55M * 2, LON0, 25_100, 999, "s-activa");
    const despues = obtenerGrabacionActiva()!.puntos.length;
    assert.equal(despues, antes + 1, "un fix vivo posterior al drain debe presentarse directo");
  });

  // H/I. Stop posterior de la sesión ACTIVA_NATIVA recuperada -- reusa el
  // flujo Fase 4 existente (detenerGrabacionGpsConReconciliacion), sin
  // ningún camino alternativo.
  await verificar("H/I -- stop posterior a un reattach: frontera + reconciliación + removeWatcher(nuevoId) + flujo normal", async () => {
    const idActualAntesDeStop = watchersFake.find(() => sesionNativaActivaFake === "s-activa")!.id;
    assert.notEqual(idActualAntesDeStop, "watcher-viejo-preexistente", "el id activo ya debe ser el generado por el reattach, no el original");

    const resultado = await detenerGrabacionGpsConReconciliacion();

    assert.equal(resultado.sesionId, "s-activa");
    assert.equal(resultado.reconciliacionOk, true, "el invariante de reconciliación debe cumplirse (mismo flujo Fase 4)");
    assert.ok(
      llamadasRemoveWatcher.includes(idActualAntesDeStop),
      "removeWatcher debe usar el watcherId NUEVO (post-reattach), nunca el viejo",
    );
    assert.equal(hayGrabacionActiva(), false);
  });

  // M. Guard de doble watcher: independiente de intentarRecuperarGrabacionActiva
  // (que ya corrió arriba y no vuelve a correr) -- simula que una llamada a
  // iniciarGrabacionGps() le "gana la carrera" a la recuperación normal,
  // con un watcher nativo activo para una sesión que esta instancia JS no
  // conocía todavía.
  await verificar("M -- guard: watcher nativo activo -> iniciarGrabacionGps NO llama addWatcher", async () => {
    reiniciarFakeNativo();
    // No se reinicia reiniciarFakeSqlite() -- s-activa (ya BACKEND
    // pendiente de marcar) sigue ahí, pero se agrega una sesión nueva
    // "s-guard" para este escenario, sin tocar las anteriores.
    crearSesionSqlite("s-guard", { modo: "ruta", mapeado: false, estado: 0, inicio: 9000 });
    simularWatcherNativoActivo("s-guard", "watcher-de-otra-instancia");

    const addWatcherAntes = llamadasAddWatcher;
    await iniciarGrabacionGps("patinando", true, () => {
      throw new Error("onError() no debería dispararse -- el reattach del guard debe tener éxito");
    });

    assert.equal(llamadasAddWatcher, addWatcherAntes, "addWatcher NO debe llamarse -- el guard debe reattachar en su lugar");
    assert.equal(hayGrabacionActiva(), true);
    // La sesión nativa real (ruta) manda, NUNCA lo que pidió este caller
    // (patinando) -- confirma que el guard reconstruye desde metadata
    // persistida, no desde los parámetros del llamador.
    assert.equal(obtenerGrabacionActiva()!.modo, "ruta");

    detenerGrabacionGps();
  });

  // Reattach que FALLA (defensa explícita, §2: "FALLAR explícitamente, NO
  // reparar") -- ninguna reconstrucción debe quedar a medias. Escenario:
  // getEstadoGrabacionNativa() reporta un watcher activo para una sesión
  // que NO existe en absoluto en SQLite (estado inconsistente real, ej. la
  // fila se hubiera perdido) -- el guard debe fallar explícitamente en vez
  // de improvisar o crear un watcher nuevo.
  await verificar("guard: sesión nativa activa sin fila SQLite -- falla explícito, nunca crea watcher", async () => {
    reiniciarFakeNativo();
    reiniciarFakeSqlite();
    simularWatcherNativoActivo("sesion-sin-fila-sqlite", "watcher-huerfano");

    let onErrorLlamado = false;
    await iniciarGrabacionGps("patinando", false, () => {
      onErrorLlamado = true;
    });
    assert.equal(onErrorLlamado, true, "onError debe dispararse cuando el guard no puede resolver la sesión activa");
    assert.equal(hayGrabacionActiva(), false, "no debe quedar ninguna grabación activa a medias");
    assert.equal(llamadasAddWatcher, 0, "tampoco debe crearse un watcher nuevo -- nunca reparar creando otro");
  });

  // -----------------------------------------------------------------
  // FASE 4.2C -- TEST DE EQUIVALENCIA OBLIGATORIO (auditoría §7/§8).
  // Secuencia: F1 válido inicial, duplicado de F1, F2 válido (~55m/~20km/h),
  // F3 accuracy=50 (rechazado), F4 salto ~5.5km (pendiente), F5 rebote
  // (descarta F4, se confirma solo), F6 nuevo salto (pendiente), F7
  // continúa lejos (confirma F6+F7). Resultado oficial esperado, en orden:
  // [F1, F2, F5, F6, F7] -- F3 y F4 nunca llegan a ser PuntoGps.
  //
  // CAMINO A (LIVE): la secuencia se entrega por el watcher real
  // (emitirFixNativo) sobre una grabación recién iniciada -- exactamente
  // el gate de producción (iniciarGrabacionGps -> alFixLive ->
  // alRecibirPosicion -> evaluarFixParaPuntoOficial).
  //
  // CAMINO B (REPLAY): la misma secuencia (sin la fila duplicada -- SQL no
  // puede tener dos filas con el mismo nativeFixId) se persiste y se
  // reconstruye vía reconciliarSesion() + evaluarFixParaPuntoOficial sobre
  // un acumulador local -- EXACTAMENTE el mismo camino que ahora usan
  // CERRADA_RECUPERABLE/ORPHAN_RECUPERABLE. El "duplicado" para este
  // camino se prueba aparte: una entrega EN VIVO posterior con el mismo
  // nativeFixId que F1, para confirmar que el dedup (capa separada del
  // filtro V1, ver §9) sigue protegiendo incluso después de terminado el
  // replay.
  // -----------------------------------------------------------------
  const D = 0.0005; // ~55.66m
  const BIG = 0.05; // ~5566m
  const EXTRA = 0.01; // ~1113m
  const secuencia = [
    { id: 1, lat: LAT0, lon: LON0, t: 1000, accuracy: 8 }, // F1 -- primer punto válido
    { id: 2, lat: LAT0 + D, lon: LON0, t: 11_000, accuracy: 8 }, // F2 -- ~55m/10s (~20km/h), válido
    { id: 3, lat: LAT0 + D, lon: LON0, t: 11_500, accuracy: 50 }, // F3 -- accuracy>35, rechazado
    { id: 4, lat: LAT0 + D + BIG, lon: LON0, t: 12_000, accuracy: 8 }, // F4 -- salto ~5.5km, pendiente
    { id: 5, lat: LAT0 + D + D, lon: LON0, t: 13_000, accuracy: 8 }, // F5 -- rebote, descarta F4
    { id: 6, lat: LAT0 + D + D + BIG, lon: LON0, t: 14_000, accuracy: 8 }, // F6 -- nuevo salto, pendiente
    { id: 7, lat: LAT0 + D + D + BIG + EXTRA, lon: LON0, t: 15_000, accuracy: 8 }, // F7 -- confirma F6+F7
  ];

  let puntosLive: { lat: number; lon: number; timestamp: number }[] = [];
  await verificar("equivalencia -- CAMINO A (LIVE): secuencia produce [F1,F2,F5,F6,F7]", async () => {
    reiniciarFakeNativo();
    await iniciarGrabacionGps("patinando", false, () => {
      throw new Error("onError() no debería dispararse");
    });
    await dormir(10);
    const watcherId = watchersFake[0].id;

    // Duplicado de F1 -- se entrega DOS veces el mismo nativeFixId antes de
    // seguir con el resto de la secuencia.
    emitirFixNativo(watcherId, secuencia[0].lat, secuencia[0].lon, secuencia[0].t, secuencia[0].id, "s-equiv-live");
    emitirFixNativo(watcherId, secuencia[0].lat, secuencia[0].lon, secuencia[0].t, secuencia[0].id, "s-equiv-live");
    for (const f of secuencia.slice(1)) {
      emitirFixNativo(watcherId, f.lat, f.lon, f.t, f.id, "s-equiv-live");
    }

    puntosLive = obtenerGrabacionActiva()!.puntos;
    assert.equal(puntosLive.length, 5, "deben quedar exactamente 5 puntos oficiales (F1,F2,F5,F6,F7)");
    detenerGrabacionGps();
  });

  let puntosReplay: { lat: number; lon: number; timestamp: number }[] = [];
  await verificar("equivalencia -- CAMINO B (REPLAY): misma secuencia vía SQLite produce el mismo resultado", async () => {
    reiniciarFakeSqlite();
    crearSesionSqlite("s-equiv-replay", { modo: "patinando", mapeado: false, estado: 0, inicio: 1000 });
    for (const f of secuencia) {
      insertarFixSqlite("s-equiv-replay", f.lat, f.lon, f.t);
    }

    let estadoFiltro: { puntos: PuntoLocal[]; pendiente: PuntoLocal | null } = { puntos: [], pendiente: null };
    await reconciliarSesion("s-equiv-replay", (pos) => {
      estadoFiltro = evaluarFixParaPuntoOficial(estadoFiltro, pos);
    });
    puntosReplay = estadoFiltro.puntos;

    assert.deepEqual(
      puntosReplay,
      puntosLive,
      "REPLAY_DESDE_SQLITE debe producir EXACTAMENTE la misma secuencia oficial (lat/lon/timestamp/orden) que PROCESAR_LIVE",
    );

    // "Duplicado" para el camino replay -- una entrega en vivo posterior
    // con el mismo nativeFixId que F1: el dedup (capa separada del filtro,
    // §9) debe seguir bloqueándolo aunque el replay ya haya terminado.
    const antes = estadoFiltro.puntos.length;
    alFixLive(
      { lat: secuencia[0].lat, lon: secuencia[0].lon, accuracy: 8, time: secuencia[0].t, speed: null, simulated: null, nativeFixId: secuencia[0].id, nativeSessionId: "s-equiv-replay" },
      (pos) => {
        estadoFiltro = evaluarFixParaPuntoOficial(estadoFiltro, pos);
      },
    );
    assert.equal(estadoFiltro.puntos.length, antes, "una entrega duplicada de F1 no debe volver a pasar por el filtro -- el dedup la bloquea antes");
  });

  // §8 -- tests adicionales de umbral (mismos gates, casos aislados).
  await verificar("A -- primer fix accuracy>20: mismo rechazo live/replay (no hay primer punto)", () => {
    const estado = evaluarFixParaPuntoOficial(
      { puntos: [], pendiente: null },
      { lat: LAT0, lon: LON0, accuracy: 21, time: 1000, speed: null, simulated: null },
    );
    assert.equal(estado.puntos.length, 0, "accuracy>20 en el primer fix nunca debe convertirse en punto");
  });

  await verificar("B -- fix accuracy>35: mismo rechazo (ni siquiera compite con ruido/salto)", () => {
    const conUnPunto: EstadoLocal = { puntos: [{ lat: LAT0, lon: LON0, timestamp: 1000 }], pendiente: null };
    const estado = evaluarFixParaPuntoOficial(conUnPunto, {
      lat: LAT0 + D,
      lon: LON0,
      accuracy: 36,
      time: 11_000,
      speed: null,
      simulated: null,
    });
    assert.equal(estado.puntos.length, 1, "accuracy>35 debe rechazarse sin importar la posición");
  });

  await verificar("C -- ruido < umbral: mismo rechazo, pendiente intacto", () => {
    const conPendiente: EstadoLocal = {
      puntos: [{ lat: LAT0, lon: LON0, timestamp: 1000 }],
      pendiente: { lat: LAT0 + BIG, lon: LON0, timestamp: 2000 },
    };
    // Fix casi idéntico al último confirmado -- ruido puro.
    const estado = evaluarFixParaPuntoOficial(conPendiente, {
      lat: LAT0 + 0.00001,
      lon: LON0,
      accuracy: 8,
      time: 3000,
      speed: null,
      simulated: null,
    });
    assert.equal(estado.puntos.length, 1, "ruido no debe convertirse en punto");
    assert.equal(estado.pendiente, conPendiente.pendiente, "un fix de ruido no debe tocar el pendiente existente");
  });

  await verificar("D -- salto + rebote: mismo resultado que el camino combinado de arriba", () => {
    let estado: EstadoLocal = { puntos: [], pendiente: null };
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0, lon: LON0, accuracy: 8, time: 1000, speed: null, simulated: null });
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0 + D, lon: LON0, accuracy: 8, time: 11_000, speed: null, simulated: null });
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0 + D + BIG, lon: LON0, accuracy: 8, time: 12_000, speed: null, simulated: null });
    assert.ok(estado.pendiente, "el salto debe quedar pendiente");
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0 + D + D, lon: LON0, accuracy: 8, time: 13_000, speed: null, simulated: null });
    assert.equal(estado.pendiente, null, "el rebote debe descartar el pendiente");
    assert.equal(estado.puntos.length, 3, "el pendiente descartado NUNCA se agrega -- solo F1,F2,F5");
  });

  await verificar("E -- salto + confirmación: ambos puntos entran, en orden", () => {
    let estado: EstadoLocal = {
      puntos: [{ lat: LAT0, lon: LON0, timestamp: 1000 }],
      pendiente: { lat: LAT0 + BIG, lon: LON0, timestamp: 2000 },
    };
    estado = evaluarFixParaPuntoOficial(estado, {
      lat: LAT0 + BIG + BIG,
      lon: LON0,
      accuracy: 8,
      time: 2100,
      speed: null,
      simulated: null,
    });
    assert.equal(estado.pendiente, null);
    assert.equal(estado.puntos.length, 3);
    assert.equal(estado.puntos[1].lat, LAT0 + BIG, "el pendiente confirmado debe entrar ANTES que el fix que lo confirmó");
    assert.equal(estado.puntos[2].lat, LAT0 + BIG + BIG);
  });

  await verificar("F -- secuencia termina con pendiente: NO se agrega artificialmente", () => {
    let estado: EstadoLocal = { puntos: [], pendiente: null };
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0, lon: LON0, accuracy: 8, time: 1000, speed: null, simulated: null });
    estado = evaluarFixParaPuntoOficial(estado, { lat: LAT0 + BIG, lon: LON0, accuracy: 8, time: 2000, speed: null, simulated: null });
    assert.ok(estado.pendiente, "debe quedar un pendiente sin resolver al terminar la secuencia");
    assert.equal(estado.puntos.length, 1, "el pendiente jamás debe volcarse a puntos sin un fix siguiente que lo confirme");
  });

  console.log(`\nTODO OK (${ok} verificaciones)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
