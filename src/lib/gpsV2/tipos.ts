// GPS V2 -- FASE 1 (paralelo, sin control real todavía, ver README de diseño
// en la conversación con el equipo). Tipos compartidos por todo el módulo.

export interface FixCrudoV2 {
  lat: number;
  lon: number;
  accuracy: number;
  // Timestamp REAL del fix, entregado por el chip/plugin. V2 nunca usa
  // Date.now() como sustituto de este valor -- ver PuntoConfiableV2.timestamp.
  time: number | null;
  speed: number | null; // m/s del chip, puede no venir
  simulated: boolean | null;
  // Únicamente para diagnóstico/telemetría -- nunca se usa para decidir
  // aceptación, orden temporal ni huecos (eso es siempre con `time`).
  horaRecepcion: number;
}

export interface PuntoConfiableV2 {
  lat: number;
  lon: number;
  // SIEMPRE fix.time real -- nunca Date.now(). Si algún día hace falta
  // guardar también horaRecepcion por punto, se agrega aparte, sin
  // reemplazar este campo.
  timestamp: number;
}

export type EstadoGpsV2 = "SIN_GRABACION" | "GRABANDO" | "RECUPERANDO" | "FINALIZANDO";

export interface DiscontinuidadV2 {
  // Índices dentro de puntosConfiables (antes/después del corte).
  antesIndice: number;
  despuesIndice: number;
  motivo: "hueco" | "cambio-trayectoria";
}

// Resultado de procesar UN fix crudo -- para que quien orquesta (o una
// prueba) pueda inspeccionar qué pasó sin tener que releer todo el estado
// interno.
export type ResultadoProcesarFix =
  | { tipo: "rechazado"; motivo: string }
  | { tipo: "ruido" }
  | { tipo: "candidato-pendiente" } // GRABANDO, esperando confirmación del siguiente fix
  | { tipo: "candidato-recuperacion" } // RECUPERANDO, esperando convergencia
  | { tipo: "confiable"; punto: PuntoConfiableV2; discontinuidad: DiscontinuidadV2 | null };

// Instrumentación diagnóstica (auditoría ruta 103, ver conversación de
// diseño) -- señales nativas Android que hoy no llegan a JS por ningún otro
// camino. Puramente observacional: ningún campo de acá participa en
// ningún criterio de aceptación/rechazo/recuperación de V1 ni V2.

export interface HuecoNativoV2 {
  // Hora de reloj nativa (System.currentTimeMillis(), NO fix.time) del
  // callback onLocationResult() inmediatamente anterior y del que detectó
  // el hueco -- ver DiagnosticoNativo.registrarCallback en el patch de
  // BackgroundGeolocationService.java.
  anteriorTimestamp: number;
  actualTimestamp: number;
  intervaloSeg: number;
}

// providerAvailability -- FusedLocationProviderClient.onLocationAvailability().
// Deliberadamente separado de systemLocationEnabled (eventosDisponibilidad
// más abajo, que viene de LocationManager.MODE_CHANGED_ACTION): son dos
// señales distintas de Android, ver DisponibilidadUbicacionPlugin.java.
export interface EventoDisponibilidadProveedorV2 {
  disponible: boolean;
  horaNativa: number;
}

// Lifecycle de MainActivity (onPause/onResume) -- deliberadamente NO
// llamado "foreground/background de la app": esta señal solo prueba que la
// Activity pasó por ese punto de su ciclo de vida, no que el proceso
// completo esté suspendido ni que el WebView haya dejado de ejecutar JS.
export interface EventoPauseResumeActivityV2 {
  activo: boolean;
  hora: number;
}

// Instrumentación adicional (auditoría ruta 104 -- investigación de la
// hipótesis "doble watcher" tras el hallazgo de ráfagas onLocationAvailability
// false/true). Puramente observacional -- ver comentario en el patch de
// BackgroundGeolocationService.java.
export interface EventoWatcherV2 {
  hora: number;
  // watchers.size() real del lado nativo, JUSTO después de add()/remove().
  cantidad: number;
}

export interface ForegroundErrorV2 {
  mensaje: string;
  hora: number;
}

export interface ThreadRequestUpdatesV2 {
  nombreThread: string;
  hora: number;
}

// Lado JS de la misma investigación -- ver grabacionGps.ts. NO viene del
// plugin nativo (por eso no tiene equivalente en DiagnosticoNativo.snapshot()
// del patch); se fusiona acá por obtenerResumenGpsV2ConDiagnosticoNativo()
// en index.ts para que toda la evidencia de una misma grabación quede junta.
export interface IntentosIniciarGrabacionV2 {
  entradas: number;
  pasaronGuard: number;
  llegaronAWatcher: number;
}

// Heartbeat (auditoría ruta 107) -- ver DiagnosticoHeartbeat.java. Distingue
// si el thread/proceso sigue vivo durante los huecos nativos de
// onLocationResult, o si también queda congelado. Entrada anómala: sólo se
// registra cuando el intervalo entre dos ticks (cada 5s) es >=20s -- los
// 4 campos de estado se leen únicamente en ese momento, nunca en cada tick.
export interface HuecoHeartbeatV2 {
  anteriorTimestamp: number;
  actualTimestamp: number;
  intervaloSeg: number;
  isDeviceIdleMode: boolean;
  isInteractive: boolean;
  memoryImportance: number;
  nombreThread: string;
}

// FASE DIAGNÓSTICA ENERGÍA -- ver DiagnosticoHeartbeat.java. A diferencia de
// HuecoHeartbeatV2 (solo huecos anómalos), este renglón se registra en
// CADA tick normal del heartbeat (cada 5s) -- permite reconstruir una
// secuencia temporal continua del estado energético, no solo el instante
// de un hueco ya detectado.
export interface SnapshotEnergiaV2 {
  timestamp: number;
  isInteractive: boolean;
  isDeviceIdleMode: boolean;
  isPowerSaveMode: boolean;
  isIgnoringBatteryOptimizations: boolean;
  memoryImportance: number;
}

// Un renglón por CAMBIO de valor (screen/doze/powerSave/batteryExemption)
// respecto del tick anterior -- nunca uno por tick. Puramente
// observacional: registrar la transición no implica ninguna acción sobre
// ella.
export interface TransicionEnergiaV2 {
  tipo: "screen" | "doze" | "powerSave" | "batteryExemption";
  anterior: boolean;
  nuevo: boolean;
  timestamp: number;
}

// FASE DIAGNÓSTICA "TRES RELOJES" -- ver DiagnosticoHeartbeat.java. Todo
// opcional y aditivo: no cambia ningún campo existente. Solo tipos; en
// ejecución el objeto del plugin se reenvía tal cual al backend.
//
// Cada tick lee currentTimeMillis (w), uptimeMillis (u) y elapsedRealtime (e).
// uptime NO cuenta el sueño profundo de CPU; elapsed sí. En un corte,
// du/de ~ 1 => la CPU estuvo despierta; du/de ~ 0 => estuvo suspendida.
// Es evidencia sobre actividad GLOBAL de CPU, no atribuye la causa a ningún
// fabricante ni mecanismo concreto.
export interface UltimoTickRelojesV2 {
  i: number;
  w: number;
  u: number;
  e: number;
  fl: number;
  imp: number;
}

// Serie continua en columnas con deltas respecto de la muestra anterior
// (dw/du/de tienen n-1 elementos; fl/imp tienen n). `paso` = ticks entre
// muestras (crece por decimación adaptativa; el primer tick nunca se pierde).
export interface RelojesHeartbeatV2 {
  paso: number;
  n: number;
  w0?: number;
  u0?: number;
  e0?: number;
  dw?: number[];
  du?: number[];
  de?: number[];
  // bit0 interactivo | bit1 Doze profundo | bits2-3 Doze ligero (0 desc., 1 no, 2 sí)
  // bit4 ahorro de energía | bit5 exento de optimización de batería
  // bits6-7 WakeLock retenido (tri) | bits8-9 segundo plano restringido (tri)
  // bits10-11 cargando (tri)
  fl?: number[];
  imp?: number[];
  ultimo?: UltimoTickRelojesV2;
}

export interface CorteHeartbeatV2 {
  i: number;
  pw: number; pu: number; pe: number; // tick previo: pared / uptime / elapsed
  w: number; u: number; e: number;    // primer tick posterior
  dw: number; du: number; de: number;
  r: number; // du/de (-1 si de <= 0)
  f0: number; f1: number; // banderas antes / después (ver `fl`)
  imp: number;
  bk: number; th: number; pc: number; tp: number; // bucket, térmica, batería %, temp (décimas de °C); -1 / -1000 = desconocido
  hilo: string;
}

export interface MuestraLentaV2 {
  w: number; e: number; bk: number; th: number; pc: number; tp: number;
}

export interface ContadoresHeartbeatV2 {
  version: number;
  sdk: number;
  umbralCorteMs: number;
  paso: number;
  decimaciones: number;
  cortesDescartados: number;
  costoTickN: number;
  costoTickMedioUs: number;
  costoTickMaxUs: number;
  fallos: {
    general: number; luz: number; wakelock: number; bgr: number;
    bucket: number; termica: number; bateria: number;
  };
}

export interface DiagnosticoNativoV2 {
  total: number;
  ultimoTimestamp: number;
  maxIntervaloSeg: number;
  huecosNativos: HuecoNativoV2[];
  eventosDisponibilidadProveedor: EventoDisponibilidadProveedorV2[];
  eventosPauseResumeActivity: EventoPauseResumeActivityV2[];
  // Instrumentación adicional (auditoría ruta 104) -- ver arriba.
  watchersActivos: number;
  maxWatchersSimultaneos: number;
  eventosWatchers: EventoWatcherV2[];
  foregroundIntentos: number;
  foregroundExitos: number;
  foregroundErrores: ForegroundErrorV2[];
  threadsRequestUpdates: ThreadRequestUpdatesV2[];
  // Heartbeat (auditoría ruta 107) -- ver HuecoHeartbeatV2 arriba.
  totalHeartbeats: number;
  ultimoHeartbeatTimestamp: number;
  maxIntervaloHeartbeatSeg: number;
  huecosHeartbeat: HuecoHeartbeatV2[];
  // FASE DIAGNÓSTICA ENERGÍA -- ver SnapshotEnergiaV2/TransicionEnergiaV2
  // arriba.
  snapshotsEnergia: SnapshotEnergiaV2[];
  transicionesEnergia: TransicionEnergiaV2[];
  // FASE DIAGNÓSTICA "TRES RELOJES" -- opcionales (builds anteriores del
  // plugin nativo no los envían).
  relojesHeartbeat?: RelojesHeartbeatV2;
  cortesHeartbeat?: CorteHeartbeatV2[];
  muestrasLentas?: MuestraLentaV2[];
  contadoresHeartbeat?: ContadoresHeartbeatV2;
  // Opcional a propósito -- solo obtenerResumenGpsV2ConDiagnosticoNativo()
  // lo completa (viene de JS, no del plugin nativo). Ver index.ts.
  intentosIniciarGrabacion?: IntentosIniciarGrabacionV2;
}
