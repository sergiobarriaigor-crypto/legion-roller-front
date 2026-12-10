package com.legionroller.app;

import android.app.ActivityManager;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

// Instrumentacion diagnostica (auditoria ruta 107) -- distinguir si el
// thread/proceso sigue vivo durante los huecos nativos de onLocationResult
// (con la app en background), o si el heartbeat tambien queda congelado.
// Puramente observacional: no decide nada, no toca ubicacion, no agrega una
// segunda suscripcion GPS.
//
// Se programa sobre el MISMO Looper que ya usa
// BackgroundGeolocationService.requestLocationUpdates(..., null): ese Looper
// esta garantizado por el propio Capacitor -- Bridge.java crea un unico
// HandlerThread("CapacitorPlugins") (node_modules/@capacitor/android/
// capacitor/src/main/java/com/getcapacitor/Bridge.java:138,216-217) por el
// que se despachan TODAS las llamadas @PluginMethod de la app, sin
// excepcion. Por eso iniciar() se llama desde dentro de un @PluginMethod
// (ver DiagnosticoProveedorPlugin.resetDiagnosticoNativo) y simplemente
// captura Looper.myLooper() en ese momento -- no hace falta ninguna
// referencia especial al Bridge, ni cambiar el Looper=null de
// requestLocationUpdates.
//
// Clase separada de DiagnosticoNativo (dentro del parche patch-package de
// background-geolocation) a proposito, mismo criterio que
// DiagnosticoNativoBuffer: codigo propio de la app, sin tocar node_modules.
final class DiagnosticoHeartbeat {
    private DiagnosticoHeartbeat() {}

    private static final Object lock = new Object();
    private static final long INTERVALO_MS = 5000;
    private static final double UMBRAL_HUECO_SEG = 20.0;
    private static final int LIMITE_HUECOS = 200;
    // FASE DIAGNÓSTICA ENERGÍA -- mismo patrón de ring buffer acotado que
    // LIMITE_HUECOS de arriba (y que el resto de esta subsistema de
    // diagnóstico: DiagnosticoNativo/DiagnosticoNativoBuffer). A
    // INTERVALO_MS=5s, 400 entradas cubren ~33.3 min de historial RECIENTE
    // por estructura -- ampliado desde 200 (~16.7 min) para cubrir pruebas
    // físicas de 20-30 min sin que el buffer descarte el inicio de la
    // sesión antes de poder extraerlo al final.
    private static final int LIMITE_SNAPSHOTS_ENERGIA = 400;
    private static final int LIMITE_TRANSICIONES_ENERGIA = 400;

    private static boolean activo = false;
    private static Handler handler = null;
    private static Runnable tick = null;
    private static Context contextoApp = null;

    private static long totalHeartbeats = 0;
    private static long ultimoHeartbeatTimestamp = -1;
    private static double maxIntervaloHeartbeatSeg = 0;
    private static final List<Object[]> huecosHeartbeat = new ArrayList<>();

    // FASE DIAGNÓSTICA ENERGÍA -- snapshot energético de CADA tick normal
    // (no solo de huecos anómalos, ver registrarTick() más abajo) y log de
    // transiciones (cambios de valor respecto del tick anterior) para
    // screen/Doze/Power Save/exención de batería. Puramente observacional:
    // ninguna de las 4 lecturas nuevas (isPowerSaveMode/
    // isIgnoringBatteryOptimizations, además de las 2 ya existentes
    // isDeviceIdleMode/isInteractive) decide nada ni ejecuta ninguna acción
    // -- solo se registran.
    private static final List<Object[]> snapshotsEnergia = new ArrayList<>();
    private static final List<Object[]> transicionesEnergia = new ArrayList<>();
    // Null = "todavía no hay un tick previo con el que comparar" (recién
    // iniciado el heartbeat de esta sesión) -- el primer tick nunca genera
    // una transición espuria.
    private static Boolean interactiveAnterior = null;
    private static Boolean idleAnterior = null;
    private static Boolean powerSaveAnterior = null;
    private static Boolean batteryExemptAnterior = null;

    // ------------------------------------------------------------------
    // FASE DIAGNÓSTICA "TRES RELOJES" -- puramente observacional.
    //
    // Cada tick lee, ANTES de cualquier consulta al sistema, tres relojes:
    //   pared   = System.currentTimeMillis()  (puede saltar si cambia la hora)
    //   uptime  = SystemClock.uptimeMillis()  (NO cuenta el sueño profundo de CPU)
    //   elapsed = SystemClock.elapsedRealtime() (SÍ lo cuenta)
    // Handler.postDelayed usa uptime: por eso el latido calla igual si la
    // CPU se suspende o si el proceso/hilo deja de ejecutarse. Comparar
    // Δuptime con Δelapsed a través de cada corte las distingue:
    //   Δuptime ≈ Δelapsed  -> la CPU estuvo despierta: el hilo no corrió
    //   Δuptime << Δelapsed -> la CPU estuvo suspendida
    // Esto es evidencia sobre actividad GLOBAL de CPU; NO atribuye la causa
    // a ningún fabricante ni mecanismo concreto.
    //
    // Estructuras NUEVAS y separadas (no se modifica ninguna existente):
    //   cortesHeartbeat -- lista propia (tope), inmune al desborde de los
    //                      buffers circulares: extremos de cada corte.
    //   serieRelojes    -- serie continua con decimación adaptativa: al
    //                      llenarse descarta 1 de cada 2 y duplica el paso,
    //                      así SIEMPRE cubre toda la corrida (nunca pierde
    //                      el inicio), con resolución decreciente.
    //   muestrasLentas  -- bucket/térmica/batería (1 por minuto y en cada
    //                      corte; son consultas más caras).
    // ------------------------------------------------------------------
    interface FuenteRelojes {
        long pared();
        long uptime();
        long elapsed();
        int sdk();
    }

    private static final FuenteRelojes FUENTE_REAL = new FuenteRelojes() {
        @Override public long pared() { return System.currentTimeMillis(); }
        @Override public long uptime() { return SystemClock.uptimeMillis(); }
        @Override public long elapsed() { return SystemClock.elapsedRealtime(); }
        @Override public int sdk() { return Build.VERSION.SDK_INT; }
    };
    private static volatile FuenteRelojes fuente = FUENTE_REAL;

    // Solo para pruebas (los relojes reales no se pueden mover bajo
    // Robolectric PAUSED). null restaura la fuente real.
    static void usarFuenteParaPruebas(FuenteRelojes nueva) {
        fuente = nueva != null ? nueva : FUENTE_REAL;
    }

    // Un corte = intervalo entre ticks (elapsed) > 1,5 x INTERVALO_MS. El
    // umbral de 20 s de huecosHeartbeat NO cambia.
    private static final long UMBRAL_CORTE_MS = 7500;
    private static final int LIMITE_CORTES = 40;
    private static final int LIMITE_SERIE = 240;
    private static final int LIMITE_LENTAS = 60;
    private static final int CADA_N_TICKS_LENTO = 12;
    // Valores "no disponible" -- nunca se inventa un dato.
    private static final int DESCONOCIDO = -1;
    private static final int TEMP_DESCONOCIDA = -1000;

    // Índices de `fallos`: contador por tipo de muestreo que falló.
    private static final int F_GENERAL = 0, F_LUZ = 1, F_WAKELOCK = 2, F_BGR = 3, F_BUCKET = 4, F_TERMICA = 5, F_BATERIA = 6;

    private static long tickIndice = 0;
    private static boolean prevValido = false;
    private static long prevW, prevU, prevE;
    private static int prevFl;
    private static int pasoSerie = 1;
    private static final List<long[]> serieRelojes = new ArrayList<>();      // {w,u,e,fl,imp}
    private static long[] ultimoTick = null;                                 // {indice,w,u,e,fl,imp}
    private static final List<Object[]> cortesHeartbeat = new ArrayList<>();
    private static final List<long[]> muestrasLentas = new ArrayList<>();    // {w,e,bucket,termica,pct,temp}
    private static long cortesDescartados = 0;
    private static long decimaciones = 0;
    private static long costoTickN = 0;
    private static long costoTickSumaUs = 0;
    private static long costoTickMaxUs = 0;
    private static final long[] fallos = new long[7];
    // Últimas muestras lentas (solo las toca el hilo del tick).
    private static int ultBgr = 0;          // 0 = desconocido, 1 = false, 2 = true
    private static int ultPlugged = 0;      // idem
    private static int ultBucket = DESCONOCIDO;
    private static int ultTermica = DESCONOCIDO;
    private static int ultPct = DESCONOCIDO;
    private static int ultTemp = TEMP_DESCONOCIDA;

    // Idempotente: si ya esta activo, no hace nada. No hace falta un guard
    // mas elaborado -- todas las llamadas a este metodo llegan desde
    // @PluginMethod, y Capacitor las serializa una a la vez sobre el unico
    // HandlerThread "CapacitorPlugins" (ver comentario de arriba), asi que
    // nunca hay dos invocaciones concurrentes entre si.
    static void iniciar(Context contexto) {
        synchronized (lock) {
            if (activo) return;
            contextoApp = contexto.getApplicationContext();
            Looper looper = Looper.myLooper();
            if (looper == null) {
                // No deberia poder pasar (ver comentario de arriba) -- si
                // alguna vez pasa, no se improvisa: simplemente no arranca.
                return;
            }
            handler = new Handler(looper);
            activo = true;
            tick = new Runnable() {
                @Override
                public void run() {
                    if (!activo) return;
                    long t0 = System.nanoTime();
                    try {
                        registrarTick();
                    } catch (Throwable t) {
                        // Diagnóstico puro: un fallo acá NUNCA debe tirar el
                        // hilo (una excepción sin capturar en este Looper
                        // cierra la app) ni cortar la cadena de ticks.
                        contarFallo(F_GENERAL);
                    } finally {
                        registrarCostoTick((System.nanoTime() - t0) / 1000L);
                        Handler h = handler;
                        if (h != null && activo) {
                            h.postDelayed(this, INTERVALO_MS);
                        }
                    }
                }
            };
            handler.postDelayed(tick, INTERVALO_MS);
        }
    }

    // Cancela el tick pendiente -- sin esto, un tick fantasma podria seguir
    // disparando y contaminar los contadores de la proxima ruta aunque
    // reset() ya se haya llamado.
    static void detener() {
        synchronized (lock) {
            activo = false;
            if (handler != null && tick != null) {
                handler.removeCallbacks(tick);
            }
            handler = null;
            tick = null;
        }
    }

    static void reset() {
        synchronized (lock) {
            totalHeartbeats = 0;
            ultimoHeartbeatTimestamp = -1;
            maxIntervaloHeartbeatSeg = 0;
            huecosHeartbeat.clear();
            // FASE DIAGNÓSTICA ENERGÍA -- mismo criterio: se reinicia junto
            // con el resto de la sesión diagnóstica, nunca a mitad de una
            // grabación. Los "anterior" vuelven a null para que el primer
            // tick de la sesión nueva no compare contra el estado de la
            // sesión previa.
            snapshotsEnergia.clear();
            transicionesEnergia.clear();
            interactiveAnterior = null;
            idleAnterior = null;
            powerSaveAnterior = null;
            batteryExemptAnterior = null;
            resetRelojesBajoLock();
        }
    }

    private static void registrarTick() {
        // Los tres relojes se leen JUNTOS y antes que cualquier otra cosa
        // (las consultas al sistema de abajo pueden tardar y sesgarían la
        // lectura). `ahora` conserva su valor y significado de siempre.
        final FuenteRelojes relojes = fuente;
        long ahora = relojes.pared();
        final long relojUptime = relojes.uptime();
        final long relojElapsed = relojes.elapsed();
        long anteriorTimestamp;
        double intervaloSeg;

        synchronized (lock) {
            totalHeartbeats++;
            anteriorTimestamp = ultimoHeartbeatTimestamp;
            intervaloSeg = anteriorTimestamp >= 0 ? (ahora - anteriorTimestamp) / 1000.0 : -1;
            if (intervaloSeg > maxIntervaloHeartbeatSeg) {
                maxIntervaloHeartbeatSeg = intervaloSeg;
            }
            ultimoHeartbeatTimestamp = ahora;
        }

        // FASE DIAGNÓSTICA ENERGÍA -- a partir de esta ronda, estas lecturas
        // se hacen en TODOS los ticks (antes: solo cuando ya se había
        // detectado un hueco anómalo, ver más abajo). Mismas llamadas que ya
        // se usaban acá desde la auditoría ruta 107 (isDeviceIdleMode/
        // isInteractive/getMyMemoryState), más las 2 nuevas
        // (isPowerSaveMode/isIgnoringBatteryOptimizations) -- todas
        // consultas locales a PowerManager/ActivityManager, mismo orden de
        // costo. Corren en el Looper "CapacitorPlugins" que este heartbeat
        // ya capturaba (ver iniciar()), NUNCA en el Looper "UbicacionGPS" de
        // BackgroundGeolocationService -- no pueden introducir latencia en
        // la entrega de fixes GPS real.
        boolean idle = false;
        boolean interactive = true;
        boolean powerSave = false;
        boolean batteryExempt = false;
        int importancia = -1;
        if (contextoApp != null) {
            PowerManager pm = (PowerManager) contextoApp.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                idle = pm.isDeviceIdleMode();
                interactive = pm.isInteractive();
                powerSave = pm.isPowerSaveMode();
                batteryExempt = pm.isIgnoringBatteryOptimizations(contextoApp.getPackageName());
            }
            ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
            ActivityManager.getMyMemoryState(info);
            importancia = info.importance;
        }

        synchronized (lock) {
            // Snapshot periódico -- un renglón por tick (nunca solo en
            // huecos), buffer acotado igual que el resto de la clase.
            if (snapshotsEnergia.size() >= LIMITE_SNAPSHOTS_ENERGIA) {
                snapshotsEnergia.remove(0);
            }
            snapshotsEnergia.add(new Object[]{ahora, interactive, idle, powerSave, batteryExempt, importancia});

            // Transiciones -- solo cuando el valor cambia respecto del tick
            // anterior de ESTA sesión (null = primer tick, nunca genera una
            // transición espuria). Puramente observacional: no ejecuta
            // ninguna acción ante el cambio, solo lo registra.
            registrarSiCambioBajoLock("screen", interactiveAnterior, interactive, ahora);
            registrarSiCambioBajoLock("doze", idleAnterior, idle, ahora);
            registrarSiCambioBajoLock("powerSave", powerSaveAnterior, powerSave, ahora);
            registrarSiCambioBajoLock("batteryExemption", batteryExemptAnterior, batteryExempt, ahora);
            interactiveAnterior = interactive;
            idleAnterior = idle;
            powerSaveAnterior = powerSave;
            batteryExemptAnterior = batteryExempt;
        }

        // Registro de los tres relojes -- aislado: un fallo acá jamás debe
        // alterar el resto del tick ni los registros existentes de abajo.
        try {
            registrarRelojes(ahora, relojUptime, relojElapsed, interactive, idle, powerSave, batteryExempt, importancia);
        } catch (Throwable t) {
            contarFallo(F_GENERAL);
        }

        // A partir de acá, EXACTAMENTE la misma lógica que ya existía: el
        // registro de "hueco de heartbeat" sigue siendo SOLO para anomalías
        // (intervalo >= UMBRAL_HUECO_SEG) -- reutiliza las lecturas de
        // idle/interactive/importancia ya hechas arriba en vez de leerlas de
        // nuevo (mismo resultado, sin duplicar llamadas a PowerManager).
        boolean huecoAnomalo = intervaloSeg >= UMBRAL_HUECO_SEG;
        if (!huecoAnomalo) return;

        String nombreThread = Thread.currentThread().getName();
        synchronized (lock) {
            if (huecosHeartbeat.size() >= LIMITE_HUECOS) {
                huecosHeartbeat.remove(0);
            }
            huecosHeartbeat.add(new Object[]{
                anteriorTimestamp, ahora, intervaloSeg, idle, interactive, importancia, nombreThread
            });
        }
    }

    // Debe llamarse siempre con `lock` ya tomado (ver registrarTick()) --
    // no sincroniza por su cuenta. `anterior` null significa "sin dato
    // previo todavía", nunca se registra como transición.
    private static void registrarSiCambioBajoLock(String tipo, Boolean anterior, boolean nuevo, long timestamp) {
        if (anterior == null || anterior.booleanValue() == nuevo) return;
        if (transicionesEnergia.size() >= LIMITE_TRANSICIONES_ENERGIA) {
            transicionesEnergia.remove(0);
        }
        transicionesEnergia.add(new Object[]{tipo, anterior, nuevo, timestamp});
    }

    // ----------------------------------------------------------------
    // Tres relojes: registro, retención y exportación.
    // ----------------------------------------------------------------

    private static void resetRelojesBajoLock() {
        tickIndice = 0;
        prevValido = false;
        prevW = 0; prevU = 0; prevE = 0; prevFl = 0;
        pasoSerie = 1;
        serieRelojes.clear();
        ultimoTick = null;
        cortesHeartbeat.clear();
        muestrasLentas.clear();
        cortesDescartados = 0;
        decimaciones = 0;
        costoTickN = 0; costoTickSumaUs = 0; costoTickMaxUs = 0;
        for (int i = 0; i < fallos.length; i++) fallos[i] = 0;
        ultBgr = 0; ultPlugged = 0;
        ultBucket = DESCONOCIDO; ultTermica = DESCONOCIDO; ultPct = DESCONOCIDO; ultTemp = TEMP_DESCONOCIDA;
    }

    private static void contarFallo(int tipo) {
        synchronized (lock) {
            if (tipo >= 0 && tipo < fallos.length) fallos[tipo]++;
        }
    }

    private static void registrarCostoTick(long micros) {
        synchronized (lock) {
            costoTickN++;
            costoTickSumaUs += micros;
            if (micros > costoTickMaxUs) costoTickMaxUs = micros;
        }
    }

    // 0 = desconocido, 1 = false, 2 = true -- nunca se confunde "no se pudo
    // leer" con "false".
    private static int tri(boolean valor) {
        return valor ? 2 : 1;
    }

    // Layout de `fl` (int):
    //   bit0 interactivo | bit1 Doze profundo | bits2-3 Doze ligero (tri)
    //   bit4 ahorro de energía | bit5 exento de optimización de batería
    //   bits6-7 WakeLock retenido (tri) | bits8-9 segundo plano restringido
    //   (tri, última muestra lenta) | bits10-11 cargando (tri, idem)
    private static int armarFlags(boolean interactive, boolean idle, int luz, boolean powerSave,
                                  boolean exento, int wakeLock, int bgr, int plugged) {
        int f = 0;
        if (interactive) f |= 1;
        if (idle) f |= 1 << 1;
        f |= (luz & 3) << 2;
        if (powerSave) f |= 1 << 4;
        if (exento) f |= 1 << 5;
        f |= (wakeLock & 3) << 6;
        f |= (bgr & 3) << 8;
        f |= (plugged & 3) << 10;
        return f;
    }

    private static int muestrearLuz(PowerManager pm, int sdk) {
        if (pm == null || Build.VERSION.SDK_INT < 33 || sdk < 33) return 0;
        try {
            return tri(pm.isDeviceLightIdleMode());
        } catch (Throwable t) {
            contarFallo(F_LUZ);
            return 0;
        }
    }

    private static int muestrearWakeLock() {
        try {
            return tri(GrabacionWakeLock.estaRetenido());
        } catch (Throwable t) {
            contarFallo(F_WAKELOCK);
            return 0;
        }
    }

    // Consultas más caras (binder/broadcast pegajoso): solo 1 de cada
    // CADA_N_TICKS_LENTO ticks y en el primer tick después de cada corte.
    // Solo API públicas, sin permisos nuevos.
    private static void muestrearLentas(Context ctx, PowerManager pm, int sdk) {
        if (Build.VERSION.SDK_INT >= 28 && sdk >= 28) {
            try {
                ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
                ultBgr = am != null ? tri(am.isBackgroundRestricted()) : 0;
            } catch (Throwable t) {
                ultBgr = 0;
                contarFallo(F_BGR);
            }
            try {
                UsageStatsManager u = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
                ultBucket = u != null ? u.getAppStandbyBucket() : DESCONOCIDO;
            } catch (Throwable t) {
                ultBucket = DESCONOCIDO;
                contarFallo(F_BUCKET);
            }
        }
        if (Build.VERSION.SDK_INT >= 29 && sdk >= 29 && pm != null) {
            try {
                ultTermica = pm.getCurrentThermalStatus();
            } catch (Throwable t) {
                ultTermica = DESCONOCIDO;
                contarFallo(F_TERMICA);
            }
        }
        try {
            Intent b = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int nivel = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int escala = b.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                ultPct = (nivel >= 0 && escala > 0) ? (nivel * 100 / escala) : DESCONOCIDO;
                ultPlugged = tri(b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
                ultTemp = b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, TEMP_DESCONOCIDA);
            }
        } catch (Throwable t) {
            contarFallo(F_BATERIA);
        }
    }

    private static void registrarRelojes(long w, long u, long e, boolean interactive, boolean idle,
                                         boolean powerSave, boolean exento, int importancia) {
        final int sdk = fuente.sdk();
        PowerManager pm = contextoApp != null
            ? (PowerManager) contextoApp.getSystemService(Context.POWER_SERVICE) : null;
        int luz = muestrearLuz(pm, sdk);
        int wl = muestrearWakeLock();

        boolean hayCorte;
        long idx;
        synchronized (lock) {
            hayCorte = prevValido && (e - prevE) > UMBRAL_CORTE_MS;
            idx = tickIndice;
        }
        boolean lento = (idx % CADA_N_TICKS_LENTO == 0) || hayCorte;
        if (lento && contextoApp != null) {
            muestrearLentas(contextoApp, pm, sdk);
        }
        int fl = armarFlags(interactive, idle, luz, powerSave, exento, wl, ultBgr, ultPlugged);
        String hilo = Thread.currentThread().getName();

        synchronized (lock) {
            if (hayCorte) {
                if (cortesHeartbeat.size() >= LIMITE_CORTES) {
                    cortesDescartados++;
                } else {
                    cortesHeartbeat.add(new Object[]{
                        idx, prevW, prevU, prevE, w, u, e, prevFl, fl, importancia,
                        ultBucket, ultTermica, ultPct, ultTemp, hilo
                    });
                }
            }
            if (lento) {
                if (muestrasLentas.size() >= LIMITE_LENTAS) {
                    muestrasLentas.remove(0);
                }
                muestrasLentas.add(new long[]{w, e, ultBucket, ultTermica, ultPct, ultTemp});
            }
            if (idx % pasoSerie == 0) {
                serieRelojes.add(new long[]{w, u, e, fl, importancia});
                if (serieRelojes.size() > LIMITE_SERIE) {
                    decimarSerieBajoLock();
                }
            }
            ultimoTick = new long[]{idx, w, u, e, fl, importancia};
            prevValido = true;
            prevW = w; prevU = u; prevE = e; prevFl = fl;
            tickIndice = idx + 1;
        }
    }

    // Conserva las posiciones pares: las muestras guardadas están siempre en
    // los índices de tick 0, paso, 2*paso... (contiguas), así que tras
    // quedarse con las pares siguen siendo múltiplos contiguos del paso
    // nuevo (= 2*paso). El primer tick (índice 0) nunca se pierde.
    private static void decimarSerieBajoLock() {
        List<long[]> pares = new ArrayList<>(serieRelojes.size() / 2 + 1);
        for (int i = 0; i < serieRelojes.size(); i += 2) {
            pares.add(serieRelojes.get(i));
        }
        serieRelojes.clear();
        serieRelojes.addAll(pares);
        pasoSerie *= 2;
        decimaciones++;
    }

    // Todo lo nuevo se exporta bajo claves NUEVAS; las claves y arrays
    // existentes de snapshot() no se tocan.
    private static void exportarRelojesBajoLock(JSONObject resultado) throws JSONException {
        JSONObject serie = new JSONObject();
        serie.put("paso", pasoSerie);
        int n = serieRelojes.size();
        serie.put("n", n);
        if (n > 0) {
            long[] p0 = serieRelojes.get(0);
            serie.put("w0", p0[0]);
            serie.put("u0", p0[1]);
            serie.put("e0", p0[2]);
            JSONArray dw = new JSONArray(), du = new JSONArray(), de = new JSONArray();
            JSONArray fl = new JSONArray(), imp = new JSONArray();
            for (int k = 0; k < n; k++) {
                long[] s = serieRelojes.get(k);
                if (k > 0) {
                    long[] a = serieRelojes.get(k - 1);
                    dw.put(s[0] - a[0]);
                    du.put(s[1] - a[1]);
                    de.put(s[2] - a[2]);
                }
                fl.put(s[3]);
                imp.put(s[4]);
            }
            serie.put("dw", dw);
            serie.put("du", du);
            serie.put("de", de);
            serie.put("fl", fl);
            serie.put("imp", imp);
        }
        if (ultimoTick != null) {
            JSONObject ult = new JSONObject();
            ult.put("i", ultimoTick[0]);
            ult.put("w", ultimoTick[1]);
            ult.put("u", ultimoTick[2]);
            ult.put("e", ultimoTick[3]);
            ult.put("fl", ultimoTick[4]);
            ult.put("imp", ultimoTick[5]);
            serie.put("ultimo", ult);
        }
        resultado.put("relojesHeartbeat", serie);

        JSONArray cortes = new JSONArray();
        for (Object[] c : cortesHeartbeat) {
            long pw = (Long) c[1], pu = (Long) c[2], pe = (Long) c[3];
            long cw = (Long) c[4], cu = (Long) c[5], ce = (Long) c[6];
            long dE = ce - pe;
            JSONObject o = new JSONObject();
            o.put("i", c[0]);
            o.put("pw", pw); o.put("pu", pu); o.put("pe", pe);
            o.put("w", cw); o.put("u", cu); o.put("e", ce);
            o.put("dw", cw - pw); o.put("du", cu - pu); o.put("de", dE);
            // cociente Δuptime/Δelapsed: ~1 = CPU despierta, ~0 = CPU suspendida
            o.put("r", dE > 0 ? Math.round(((double) (cu - pu) / (double) dE) * 1000.0) / 1000.0 : -1.0);
            o.put("f0", c[7]); o.put("f1", c[8]);
            o.put("imp", c[9]);
            o.put("bk", c[10]); o.put("th", c[11]); o.put("pc", c[12]); o.put("tp", c[13]);
            o.put("hilo", c[14]);
            cortes.put(o);
        }
        resultado.put("cortesHeartbeat", cortes);

        JSONArray lentas = new JSONArray();
        for (long[] m : muestrasLentas) {
            JSONObject o = new JSONObject();
            o.put("w", m[0]); o.put("e", m[1]);
            o.put("bk", m[2]); o.put("th", m[3]); o.put("pc", m[4]); o.put("tp", m[5]);
            lentas.put(o);
        }
        resultado.put("muestrasLentas", lentas);

        JSONObject cont = new JSONObject();
        cont.put("version", 1);
        cont.put("sdk", fuente.sdk());
        cont.put("umbralCorteMs", UMBRAL_CORTE_MS);
        cont.put("paso", pasoSerie);
        cont.put("decimaciones", decimaciones);
        cont.put("cortesDescartados", cortesDescartados);
        cont.put("costoTickN", costoTickN);
        cont.put("costoTickMedioUs", costoTickN > 0 ? costoTickSumaUs / costoTickN : 0);
        cont.put("costoTickMaxUs", costoTickMaxUs);
        JSONObject f = new JSONObject();
        f.put("general", fallos[F_GENERAL]);
        f.put("luz", fallos[F_LUZ]);
        f.put("wakelock", fallos[F_WAKELOCK]);
        f.put("bgr", fallos[F_BGR]);
        f.put("bucket", fallos[F_BUCKET]);
        f.put("termica", fallos[F_TERMICA]);
        f.put("bateria", fallos[F_BATERIA]);
        cont.put("fallos", f);
        resultado.put("contadoresHeartbeat", cont);
    }

    static JSONObject snapshot() throws JSONException {
        JSONObject resultado = new JSONObject();
        synchronized (lock) {
            resultado.put("totalHeartbeats", totalHeartbeats);
            resultado.put("ultimoHeartbeatTimestamp", ultimoHeartbeatTimestamp);
            resultado.put("maxIntervaloHeartbeatSeg", maxIntervaloHeartbeatSeg);
            JSONArray huecos = new JSONArray();
            for (Object[] h : huecosHeartbeat) {
                JSONObject o = new JSONObject();
                o.put("anteriorTimestamp", h[0]);
                o.put("actualTimestamp", h[1]);
                o.put("intervaloSeg", h[2]);
                o.put("isDeviceIdleMode", h[3]);
                o.put("isInteractive", h[4]);
                o.put("memoryImportance", h[5]);
                o.put("nombreThread", h[6]);
                huecos.put(o);
            }
            resultado.put("huecosHeartbeat", huecos);

            // FASE DIAGNÓSTICA ENERGÍA
            JSONArray snapshotsJson = new JSONArray();
            for (Object[] s : snapshotsEnergia) {
                JSONObject o = new JSONObject();
                o.put("timestamp", s[0]);
                o.put("isInteractive", s[1]);
                o.put("isDeviceIdleMode", s[2]);
                o.put("isPowerSaveMode", s[3]);
                o.put("isIgnoringBatteryOptimizations", s[4]);
                o.put("memoryImportance", s[5]);
                snapshotsJson.put(o);
            }
            resultado.put("snapshotsEnergia", snapshotsJson);

            JSONArray transicionesJson = new JSONArray();
            for (Object[] t : transicionesEnergia) {
                JSONObject o = new JSONObject();
                o.put("tipo", t[0]);
                o.put("anterior", t[1]);
                o.put("nuevo", t[2]);
                o.put("timestamp", t[3]);
                transicionesJson.put(o);
            }
            resultado.put("transicionesEnergia", transicionesJson);

            exportarRelojesBajoLock(resultado);
        }
        return resultado;
    }
}
