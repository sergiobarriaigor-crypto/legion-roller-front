// FASE 4 -- Reconciliación SQLite nativa → JS (Legion Roller). Arquitectura
// congelada en la etapa de diseño (ver rondas previas: procesado fuera de
// la lógica, getFixes sin filtrar procesado, identidad nativeSessionId +
// nativeFixId, Set efímero por instancia JS, buffer live durante
// reconciliación, drenaje + flip síncrono sin await, reconstrucción
// completa desde SQLite tras crash, invariante basado en IDs reales).
//
// Deliberadamente NO importa nada de grabacionGps.ts (evita un import
// circular: grabacionGps.ts es quien importa DE este módulo, pasándole
// alRecibirPosicion como parámetro -- "inyección de dependencia" en vez de
// import directo). Este módulo es agnóstico de qué hace "presentar" un fix
// -- solo garantiza CUÁNDO y CUÁNTAS VECES se llama.
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  cerrarSesionNativaYObtenerFrontera,
  obtenerEstadoGrabacionNativa,
  type DetenerSeguimiento,
  type PosicionSimple,
} from "./geolocacionNativa";

function log(linea: string): void {
  console.log(`[reconciliacionGps] ${linea}`);
}

// Mismos valores que SesionGrabacionNativa.ESTADO_* (ver patch, Java) --
// reutiliza la columna `finalizada` ya existente en el schema, sin
// migración. Documentado acá en vez de expuesto por un método nativo
// aparte (son estables y triviales).
export const ESTADO_ABIERTA = 0;
export const ESTADO_CERRADA = 1;
export const ESTADO_BACKEND_CONFIRMADA = 2;

interface FixNativo {
  nativeFixId: number;
  lat: number;
  lon: number;
  time: number;
  accuracy: number | null;
  speed: number | null;
  altitude: number | null;
}

export interface SesionPendiente {
  sesionId: string;
  watcherId: string;
  inicio: number;
  ultimoFixTimestamp: number | null;
  estado: number;
  // FASE 4.1 -- metadatos mínimos persistidos en sesion_grabacion (ver
  // SesionGrabacionNativa, migración VERSION_BD 1->2). `null` en sesiones
  // históricas (creadas antes de esta fase) -- nunca se inventa un valor;
  // esa ausencia es justamente lo que decide RECUPERABLE_SIN_METADATOS más
  // abajo.
  modo: string | null;
  mapeado: boolean | null;
}

interface ReconciliacionGpsPlugin {
  getSesionesPendientes(): Promise<{ sesiones: SesionPendiente[] }>;
  getFixes(options: { sesionId: string; afterId: number; limite: number }): Promise<{ fixes: FixNativo[] }>;
  getUltimoFixId(options: { sesionId: string }): Promise<{ ultimoFixId: number }>;
  marcarSesionEstado(options: { sesionId: string; estado: number }): Promise<void>;
  obtenerIdsHastaFrontera(options: { sesionId: string; fronteraFinal: number }): Promise<{ ids: number[] }>;
}

// Plugin Capacitor local de la app (com.legionroller.app), no un paquete
// npm -- mismo patrón que DiagnosticoProveedor/GrabacionRecursos. Sin
// implementación "web" real (no hay SesionGrabacionNativa fuera de
// Android) -- en producción, en la práctica, nunca se le llega a llamar
// desde la rama web (ver alFixLive: un fix sin nativeFixId nunca entra al
// esquema de reconciliación). Las pruebas (reconciliacionGps.pruebas.manual.ts)
// registran una implementación "web" fake ANTES de importar este módulo
// para poder exercitar la lógica real bajo Node/tsx.
const ReconciliacionGps = registerPlugin<ReconciliacionGpsPlugin>("ReconciliacionGps");

// Firma de "presentar un fix al pipeline de ESTA instancia" -- en
// producción es alRecibirPosicion (grabacionGps.ts), inyectada por quien
// llama, nunca importada acá.
export type PresentarFix = (pos: PosicionSimple) => void;

// --- Estado efímero, SOLO en memoria de esta instancia JS ------------------
// Nunca se persiste, nunca se lee/escribe en SQLite, desaparece solo al
// morir el proceso -- ver diseño aprobado, sección "separar dos conceptos".
const reconciliando = new Map<string, boolean>();
const bufferLive = new Map<string, Array<{ nativeFixId: number; fix: PosicionSimple }>>();
const presentados = new Map<string, Set<number>>();

function obtenerSetPresentados(sesionId: string): Set<number> {
  let set = presentados.get(sesionId);
  if (!set) {
    set = new Set<number>();
    presentados.set(sesionId, set);
  }
  return set;
}

// Dedup por (sesionId, nativeFixId) -- única puerta de entrada real al
// pipeline. Nunca presenta el mismo nativeFixId dos veces para la misma
// sesión, sin importar si llegó en vivo o por reconciliación.
function presentarConDedup(sesionId: string, items: Array<{ nativeFixId: number; fix: PosicionSimple }>, presentar: PresentarFix): void {
  const set = obtenerSetPresentados(sesionId);
  for (const { nativeFixId, fix } of items) {
    if (set.has(nativeFixId)) continue;
    set.add(nativeFixId);
    presentar(fix);
  }
}

function aFixNativo(pos: PosicionSimple): { sesionId: string; nativeFixId: number; fix: PosicionSimple } | null {
  // Ambos campos vienen SIEMPRE juntos desde el lado nativo (ver
  // BackgroundGeolocationService.java) -- si por algún motivo defensivo
  // llegara uno sin el otro, se trata como "sin identidad" (política
  // segura: nunca inventar ni asumir). Se chequean null Y undefined
  // (campos opcionales en PosicionSimple, ver geolocacionNativa.ts) --
  // todo caller real los asigna siempre, pero el tipo permite omitirlos.
  if (
    pos.nativeFixId === null ||
    pos.nativeFixId === undefined ||
    pos.nativeSessionId === null ||
    pos.nativeSessionId === undefined
  ) {
    return null;
  }
  return { sesionId: pos.nativeSessionId, nativeFixId: pos.nativeFixId, fix: pos };
}

// Descarta TODO el estado efímero de una sesión -- llamar al llegar a
// BACKEND_CONFIRMADA (ya no hace falta para nada) o simplemente dejar que
// desaparezca solo con el proceso.
export function olvidarSesion(sesionId: string): void {
  reconciliando.delete(sesionId);
  bufferLive.delete(sesionId);
  presentados.delete(sesionId);
}

// --- Live --------------------------------------------------------------
// Gate obligatorio para TODO fix que llega por el Bridge en vivo (ver
// grabacionGps.ts, wiring en iniciarGrabacionGps). Si el fix no trae
// nativeFixId (INSERT nativo falló, o camino web) no participa del
// esquema de reconciliación -- se presenta directo, misma política segura
// que regía antes de Fase 4 (V1/V2 nunca deben quedarse sin datos por un
// problema de persistencia paralela).
export function alFixLive(pos: PosicionSimple, presentar: PresentarFix): void {
  const item = aFixNativo(pos);
  if (!item) {
    presentar(pos);
    return;
  }
  const { sesionId, nativeFixId, fix } = item;
  if (reconciliando.get(sesionId)) {
    let buf = bufferLive.get(sesionId);
    if (!buf) {
      buf = [];
      bufferLive.set(sesionId, buf);
    }
    buf.push({ nativeFixId, fix });
    return;
  }
  presentarConDedup(sesionId, [{ nativeFixId, fix }], presentar);
}

// --- Reconciliación (replay) --------------------------------------------
// Loop abierto: pagina getFixes() hasta que un lote vacío + doble chequeo
// (getUltimoFixId) confirman que no hay nada más -- recién ahí drena el
// buffer live acumulado y baja la bandera, en un único bloque síncrono sin
// ningún await entre el drenaje y el flip (ver diseño "carrera lote vacío
// -> live"). Usado tanto para una sesión detectada al abrir la app
// (getSesionesPendientes) como, opcionalmente, antes de que el watcher
// real reciba su primer fix.
const LIMITE_LOTE = 200;

// Sin guard de Capacitor.isNativePlatform() a propósito: en la práctica
// nunca se llega acá con fixes reales en la rama web (geolocacionNativa.ts
// nunca asigna nativeFixId/nativeSessionId fuera del path nativo, así que
// no hay nada que reconciliar), y así el mismo código es exercitable desde
// pruebas Node/tsx registrando una implementación "web" fake del plugin
// (ver reconciliacionGps.pruebas.manual.ts) sin necesitar simular la
// plataforma.
// Loop de replay -- extraído tal cual de reconciliarSesion() (Fase 4,
// comportamiento CERO modificado: mismas líneas, mismo orden, ver pruebas
// D-J/N/O-P que lo siguen ejercitando sin cambios) para que Fase 4.2B
// pueda insertar un paso adicional (reattach, ver reconciliarSesionConPaso
// más abajo) justo después de marcar reconciliando=true, sin duplicar el
// loop ni crear un segundo mecanismo de buffer/dedup.
async function ejecutarLoopReplayDesdeSqlite(sesionId: string, presentar: PresentarFix): Promise<void> {
  let afterId = 0;
  for (;;) {
    const { fixes } = await ReconciliacionGps.getFixes({ sesionId, afterId, limite: LIMITE_LOTE });
    if (fixes.length > 0) {
      presentarConDedup(
        sesionId,
        fixes.map((f) => ({ nativeFixId: f.nativeFixId, fix: aPosicionSimpleDesdeFix(sesionId, f) })),
        presentar,
      );
      afterId = fixes[fixes.length - 1].nativeFixId;
      continue;
    }

    // Lote vacío -- doble chequeo (reduce falsos vacíos; NO es la garantía
    // final, ver diseño). Si apareció algo nuevo entre el SELECT y este
    // chequeo, seguir el loop.
    const { ultimoFixId } = await ReconciliacionGps.getUltimoFixId({ sesionId });
    if (ultimoFixId > afterId) {
      continue;
    }

    // BLOQUE SÍNCRONO, SIN AWAIT entre estas líneas -- ver diseño. Ningún
    // fix live que llegue durante este bloque puede intercalarse (JS de un
    // solo hilo): o corrió antes (vio reconciliando=true, bufferizó) o
    // corre después (verá reconciliando=false, directo).
    const buf = bufferLive.get(sesionId) ?? [];
    presentarConDedup(sesionId, buf, presentar);
    if (buf.length > 0) {
      afterId = Math.max(afterId, ...buf.map((b) => b.nativeFixId));
    }
    reconciliando.set(sesionId, false);
    bufferLive.delete(sesionId);
    log(`reconciliarSesion: sesión ${sesionId} al día (afterId=${afterId})`);
    break;
  }
}

export async function reconciliarSesion(sesionId: string, presentar: PresentarFix): Promise<void> {
  reconciliando.set(sesionId, true);
  bufferLive.set(sesionId, []);
  obtenerSetPresentados(sesionId); // asegura que exista, sin pisar uno previo de esta misma instancia
  await ejecutarLoopReplayDesdeSqlite(sesionId, presentar);
}

// FASE 4.2B -- variante para el caso ACTIVA_NATIVA: el watcher nativo ya
// existe (Service+watcher sobrevivieron al crash/reapertura), así que en
// vez de solo hacer replay, primero hay que reattachar un callback JS
// nuevo a ESE watcher para volver a recibir fixes en vivo. Orden
// obligatorio (ver auditoría Fase 4.2B, §4): reconciliando=true PRIMERO,
// reattach DESPUÉS -- así cualquier fix que llegue por el watcher recién
// reattachado mientras el replay SQLite sigue en curso entra por
// alFixLive() (ver arriba) y queda bufferizado, nunca se presenta fuera de
// orden ni se pierde (no hay ninguna ventana entre "reconciliando=true" y
// "reattach llamado": son la primera y segunda instrucción de este mismo
// bloque síncrono, sin ningún await entre medio).
//
// `reattachar` es una función INYECTADA (mismo patrón que `presentar`,
// nunca importada directamente acá) -- reconciliacionGps.ts sigue sin
// depender de geolocacionNativa.ts para nada más que los tipos/funciones ya
// usadas (cerrarSesionNativaYObtenerFrontera/obtenerEstadoGrabacionNativa);
// el caller real (grabacionGps.ts) inyecta
// reattacharSeguimientoUbicacionAwaitable. Esto además mantiene esta
// función testeable bajo Node/tsx sin necesitar simular la plataforma
// nativa completa.
//
// Si el reattach falla (0/>1 watchers, sesión no coincide, etc. -- ver
// ResultadoReattach nativo, Fase 4.2A), esta función revierte
// reconciliando/bufferLive al estado anterior a este intento (nunca deja
// el estado a medias) y devuelve `null` -- el caller decide qué hacer,
// pero NUNCA debe crear un watcher nuevo por su cuenta (ver guard de doble
// watcher, grabacionGps.ts).
export type FuncionReattach = (nativeSessionId: string, onPosicion: PresentarFix) => Promise<DetenerSeguimiento>;

export async function reattacharYReplayActivaNativa(
  sesionId: string,
  presentar: PresentarFix,
  reattachar: FuncionReattach,
): Promise<DetenerSeguimiento | null> {
  reconciliando.set(sesionId, true);
  bufferLive.set(sesionId, []);
  obtenerSetPresentados(sesionId);

  let detener: DetenerSeguimiento;
  try {
    detener = await reattachar(sesionId, (pos) => alFixLive(pos, presentar));
  } catch {
    reconciliando.delete(sesionId);
    bufferLive.delete(sesionId);
    log(`reattacharYReplayActivaNativa: reattach falló para sesión ${sesionId} -- no se crea watcher, no se toca SQLite`);
    return null;
  }

  await ejecutarLoopReplayDesdeSqlite(sesionId, presentar);
  return detener;
}

function aPosicionSimpleDesdeFix(sesionId: string, f: FixNativo): PosicionSimple {
  return {
    lat: f.lat,
    lon: f.lon,
    accuracy: f.accuracy ?? 0,
    time: f.time,
    speed: f.speed,
    simulated: null,
    nativeFixId: f.nativeFixId,
    nativeSessionId: sesionId,
  };
}

// --- Sesiones pendientes (arranque normal y reapertura tras crash) ------
// Mismo camino para ambos casos -- no hay distinción especial de "crash":
// una instancia nueva nunca confía en presentados/reconciliando/buffer de
// una instancia anterior (murieron con el proceso), ni en `procesado`
// (fuera de la lógica) -- siempre reconstruye desde SQLite completa.
export async function obtenerSesionesPendientes(): Promise<SesionPendiente[]> {
  const { sesiones } = await ReconciliacionGps.getSesionesPendientes();
  return sesiones;
}

// IMPORTANTE -- dependencia NO resuelta (reportada explícitamente, no
// improvisada): esta función NO decide si ya existe un watcher nativo
// activo para `sesionId` antes de que el caller decida si debe iniciar uno
// nuevo. No existe hoy ninguna API que exponga esa información a JS --
// `BackgroundGeolocationService.LocalBinder.hayWatchersActivos()` existe
// nativamente (Fase 2) pero (a) no está expuesta como @PluginMethod hacia
// JS, (b) no está scopeada por sesionId, solo informa "hay al menos un
// watcher" en general. Agregar esa API no estaba entre las "APIs mínimas"
// aprobadas en el diseño congelado de esta fase -- se deja pendiente para
// una ronda de diseño futura en vez de improvisarla acá. El caller de esta
// función debe tratar el resultado como "hay que reconciliar los datos
// persistidos", NUNCA como "es seguro/inseguro crear un watcher nuevo".
export async function recuperarSesionesPendientes(presentar: PresentarFix): Promise<SesionPendiente[]> {
  const pendientes = await obtenerSesionesPendientes();
  for (const sesion of pendientes) {
    await reconciliarSesion(sesion.sesionId, presentar);
  }
  return pendientes;
}

// --- Stop / frontera nativa ----------------------------------------------
// Barrido acotado a fronteraFinal -- relee desde el principio (afterId=0),
// pero el dedup ya existente hace que re-presentar algo ya visto en vivo
// sea gratis (no vuelve a llamar `presentar`). Costo: lecturas SQLite
// locales adicionales, nunca red -- aceptable incluso para rutas largas
// (miles de filas).
async function reconciliarHastaFrontera(sesionId: string, fronteraFinal: number, presentar: PresentarFix): Promise<void> {
  obtenerSetPresentados(sesionId);
  let afterId = 0;
  for (;;) {
    const { fixes } = await ReconciliacionGps.getFixes({ sesionId, afterId, limite: LIMITE_LOTE });
    if (fixes.length === 0) return;
    const relevantes = fixes.filter((f) => f.nativeFixId <= fronteraFinal);
    if (relevantes.length > 0) {
      presentarConDedup(
        sesionId,
        relevantes.map((f) => ({ nativeFixId: f.nativeFixId, fix: aPosicionSimpleDesdeFix(sesionId, f) })),
        presentar,
      );
    }
    const ultimoDelLote = fixes[fixes.length - 1].nativeFixId;
    if (ultimoDelLote >= fronteraFinal) return;
    afterId = ultimoDelLote;
  }
}

// Invariante final (ver diseño aprobado): para TODO id que existe en
// SQLite hasta fronteraFinal (leído directamente, sin asumir contigüidad
// ni derivarlo de MAX/MIN/COUNT), ese id debe pertenecer al Set de
// presentados de esta instancia.
async function verificarInvariante(sesionId: string, fronteraFinal: number): Promise<boolean> {
  if (fronteraFinal < 0) return true; // sesión sin ningún fix -- nada que verificar
  const { ids } = await ReconciliacionGps.obtenerIdsHastaFrontera({ sesionId, fronteraFinal });
  const set = obtenerSetPresentados(sesionId);
  return ids.every((id) => set.has(id));
}

export interface ResultadoDetencion {
  ok: boolean;
  fronteraFinal: number;
  fronteraCount: number;
}

// Flujo de stop completo (ver diseño aprobado, sección 9):
//   1. cerrarSesionYObtenerFrontera (marcador nativo, sin sleep/polling)
//   2. reconciliar SQLite únicamente hasta fronteraFinal
//   3. verificar invariante (pertenencia real, no cantidad/contigüidad)
//   4. devolver ok -- el caller (grabacionGps.ts/MapaView.tsx) decide qué
//      hacer con `ok` (construir ruta + POST solo si ok===true; si ok es
//      false, NO se llama marcarBackendConfirmada, SQLite queda intacta)
export async function detenerYReconciliar(sesionId: string, presentar: PresentarFix): Promise<ResultadoDetencion> {
  if (!Capacitor.isNativePlatform()) {
    return { ok: true, fronteraFinal: -1, fronteraCount: 0 };
  }
  const { fronteraFinal, fronteraCount } = await cerrarSesionNativaYObtenerFrontera(sesionId);
  await reconciliarHastaFrontera(sesionId, fronteraFinal, presentar);
  const ok = await verificarInvariante(sesionId, fronteraFinal);
  if (!ok) {
    log(`detenerYReconciliar: invariante NO se cumplió para sesión ${sesionId} (fronteraFinal=${fronteraFinal})`);
  }
  return { ok, fronteraFinal, fronteraCount };
}

// Único punto que marca BACKEND_CONFIRMADA -- exclusivamente después de un
// POST exitoso (el caller es responsable de esa condición, nunca esta
// función). A partir de acá la sesión deja de aparecer en
// getSesionesPendientes() y su estado efímero ya no hace falta.
export async function marcarBackendConfirmada(sesionId: string): Promise<void> {
  await ReconciliacionGps.marcarSesionEstado({ sesionId, estado: ESTADO_BACKEND_CONFIRMADA });
  olvidarSesion(sesionId);
}

// --- Clasificación de sesiones pendientes (FASE 4.1) --------------------
// Solo LECTURA -- no reconcilia, no toca GPS, no marca ningún estado. El
// único consumidor real de esta clasificación (UI de recuperación) queda
// fuera de esta ronda a propósito; ver auditoría previa.
export type ClasificacionSesion =
  | "ACTIVA_NATIVA"
  | "CERRADA_RECUPERABLE"
  | "ORPHAN_RECUPERABLE"
  | "RECUPERABLE_SIN_METADATOS";

export interface SesionClasificada extends SesionPendiente {
  clasificacion: ClasificacionSesion;
}

// Orden de evaluación (ver diseño aprobado):
//   1. ACTIVA_NATIVA -- hay un watcher nativo activo AHORA MISMO para esta
//      sesión exacta (nativeSessionId coincide). Prioridad sobre cualquier
//      otro criterio: si el watcher sigue vivo, no hay nada que "recuperar"
//      todavía.
//   2. RECUPERABLE_SIN_METADATOS -- sin watcher activo y sin `modo`
//      (sesión histórica, anterior a esta fase, o creada por algún camino
//      que no pasó metadatos). Nunca se infiere `modo` -- se marca como
//      insuficiente en vez de adivinar.
//   3. CERRADA_RECUPERABLE / ORPHAN_RECUPERABLE -- con metadatos
//      suficientes, según si el estado en SQLite es CERRADA (cierre nativo
//      ya corrió, ver cerrarSesionYObtenerFrontera) o sigue ABIERTA
//      (proceso murió sin llegar a cerrar la sesión).
export async function clasificarSesionesPendientes(): Promise<SesionClasificada[]> {
  const pendientes = await obtenerSesionesPendientes();
  const estadoNativo = await obtenerEstadoGrabacionNativa();
  return pendientes.map((s) => {
    if (estadoNativo.activa && estadoNativo.nativeSessionId === s.sesionId) {
      return { ...s, clasificacion: "ACTIVA_NATIVA" };
    }
    if (s.modo === null || s.modo === undefined) {
      return { ...s, clasificacion: "RECUPERABLE_SIN_METADATOS" };
    }
    if (s.estado === ESTADO_CERRADA) {
      return { ...s, clasificacion: "CERRADA_RECUPERABLE" };
    }
    return { ...s, clasificacion: "ORPHAN_RECUPERABLE" };
  });
}
