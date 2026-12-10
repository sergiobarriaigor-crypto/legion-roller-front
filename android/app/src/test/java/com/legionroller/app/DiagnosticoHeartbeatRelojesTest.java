package com.legionroller.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.ContextWrapper;
import android.os.Looper;
import android.os.PowerManager;

import androidx.test.core.app.ApplicationProvider;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.shadows.ShadowPowerManager;

import java.io.File;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.util.Iterator;

// FASE DIAGNÓSTICA "TRES RELOJES" -- pruebas de DiagnosticoHeartbeat.
// Archivo APARTE de DiagnosticoHeartbeatTest a propósito: ese queda
// byte a byte idéntico (prueba de no-regresión de las 7 pruebas originales).
//
// Los relojes reales no se pueden mover bajo Robolectric PAUSED
// (ShadowSystemClock.setNanoTime está bloqueado, currentTimeMillis no
// avanza con idleFor), así que se inyecta una fuente controlable vía
// DiagnosticoHeartbeat.usarFuenteParaPruebas().
//
//   ./gradlew :app:testDebugUnitTest --tests "*DiagnosticoHeartbeatRelojesTest"
@RunWith(RobolectricTestRunner.class)
public class DiagnosticoHeartbeatRelojesTest {

    // Reloj controlable: pared / uptime / elapsed avanzan por separado.
    static final class RelojTest implements DiagnosticoHeartbeat.FuenteRelojes {
        long w = 1_790_000_000_000L;
        long u = 400_000_000L;
        long e = 900_000_000L;
        int sdk = 35;
        int fallarProximas = 0;
        @Override public long pared() {
            if (fallarProximas > 0) { fallarProximas--; throw new IllegalStateException("fuente de prueba rota"); }
            return w;
        }
        @Override public long uptime() { return u; }
        @Override public long elapsed() { return e; }
        @Override public int sdk() { return sdk; }
        void avanzar(long dw, long du, long de) { w += dw; u += du; e += de; }
    }

    private RelojTest reloj;

    private Context contexto() {
        return ApplicationProvider.getApplicationContext();
    }

    private ShadowPowerManager shadowPm() {
        PowerManager pm = (PowerManager) contexto().getSystemService(Context.POWER_SERVICE);
        return Shadows.shadowOf(pm);
    }

    @Before
    public void preparar() {
        DiagnosticoHeartbeat.detener();
        DiagnosticoHeartbeat.reset();
        GrabacionWakeLock.liberar();
        reloj = new RelojTest();
        DiagnosticoHeartbeat.usarFuenteParaPruebas(reloj);
        shadowPm().setIsInteractive(true);
        shadowPm().setIsDeviceIdleMode(false);
        shadowPm().setIsDeviceLightIdleMode(false);
        shadowPm().setIsPowerSaveMode(false);
        shadowPm().setIgnoringBatteryOptimizations(contexto().getPackageName(), false);
    }

    @After
    public void limpiar() {
        DiagnosticoHeartbeat.detener();
        DiagnosticoHeartbeat.reset();
        GrabacionWakeLock.liberar();
        DiagnosticoHeartbeat.usarFuenteParaPruebas(null);
    }

    // Ejecuta UN tick de la lógica real (mismo método privado que usa el
    // Runnable de producción), sin depender del Looper.
    private void tick() throws Exception {
        Method m = DiagnosticoHeartbeat.class.getDeclaredMethod("registrarTick");
        m.setAccessible(true);
        m.invoke(null);
    }

    private JSONObject snap() throws Exception {
        return DiagnosticoHeartbeat.snapshot();
    }

    private void ticksNormales(int cantidad) throws Exception {
        for (int i = 0; i < cantidad; i++) {
            reloj.avanzar(5000, 5000, 5000);
            tick();
        }
    }

    // --- 1. ticks normales -------------------------------------------------
    @Test
    public void ticksNormales_noGeneranCortes_yLaSerieTieneDeltasDe5s() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();                 // primer tick (sin tick previo)
        ticksNormales(9);

        JSONObject s = snap();
        assertEquals("10 ticks no deben generar ningún corte", 0, s.getJSONArray("cortesHeartbeat").length());
        JSONObject rel = s.getJSONObject("relojesHeartbeat");
        assertEquals(1, rel.getInt("paso"));
        assertEquals(10, rel.getInt("n"));
        JSONArray de = rel.getJSONArray("de");
        assertEquals(9, de.length());
        for (int i = 0; i < de.length(); i++) {
            assertEquals(5000, de.getLong(i));
            assertEquals(5000, rel.getJSONArray("du").getLong(i));
            assertEquals(5000, rel.getJSONArray("dw").getLong(i));
        }
        assertEquals(9, rel.getJSONObject("ultimo").getLong("i"));
        assertEquals(0, s.getJSONObject("contadoresHeartbeat").getLong("cortesDescartados"));
    }

    // --- 2/3/4. clasificación por cociente Δuptime/Δelapsed ----------------
    @Test
    public void corte_conCpuSuspendida_ratioCercaDeCero() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        long wPrev = reloj.w, uPrev = reloj.u, ePrev = reloj.e;
        reloj.avanzar(300_000, 5_000, 300_000);   // 300 s reales, solo 5 s de CPU despierta
        tick();

        JSONArray cortes = snap().getJSONArray("cortesHeartbeat");
        assertEquals(1, cortes.length());
        JSONObject c = cortes.getJSONObject(0);
        assertEquals(wPrev, c.getLong("pw"));
        assertEquals(uPrev, c.getLong("pu"));
        assertEquals(ePrev, c.getLong("pe"));
        assertEquals(300_000, c.getLong("de"));
        assertEquals(5_000, c.getLong("du"));
        assertEquals(300_000, c.getLong("dw"));
        assertTrue("ratio debería ser ~0,017", c.getDouble("r") < 0.05);
        assertEquals(1, c.getLong("i"));
    }

    @Test
    public void corte_conCpuDespierta_ratioUno() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        reloj.avanzar(300_000, 300_000, 300_000);  // CPU despierta todo el corte
        tick();
        JSONObject c = snap().getJSONArray("cortesHeartbeat").getJSONObject(0);
        assertEquals(1.0, c.getDouble("r"), 0.0005);
    }

    @Test
    public void corte_mixto_ratioIntermedio() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        reloj.avanzar(300_000, 100_000, 300_000);
        tick();
        JSONObject c = snap().getJSONArray("cortesHeartbeat").getJSONObject(0);
        assertEquals(0.333, c.getDouble("r"), 0.001);
    }

    // --- 5. umbral exacto --------------------------------------------------
    @Test
    public void umbralDeCorte_7500noEs_7501si() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        reloj.avanzar(7500, 7500, 7500);
        tick();
        assertEquals("7500 ms exactos NO es corte", 0, snap().getJSONArray("cortesHeartbeat").length());
        reloj.avanzar(7501, 7501, 7501);
        tick();
        assertEquals("7501 ms SÍ es corte", 1, snap().getJSONArray("cortesHeartbeat").length());
    }

    // --- 6. tope de cortes -------------------------------------------------
    @Test
    public void topeDeCortes_conservaLosPrimeros_yCuentaLosDescartados() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        for (int i = 0; i < 45; i++) {
            reloj.avanzar(20_000, 1_000, 20_000);
            tick();
        }
        JSONObject s = snap();
        JSONArray cortes = s.getJSONArray("cortesHeartbeat");
        assertEquals(40, cortes.length());
        assertEquals(5, s.getJSONObject("contadoresHeartbeat").getLong("cortesDescartados"));
        assertEquals("el primer corte (tick 1) se conserva", 1, cortes.getJSONObject(0).getLong("i"));
    }

    // --- 7. decimación adaptativa -----------------------------------------
    @Test
    public void decimacion_cubreTodaLaCorrida_sinPerderElInicio() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        long wInicio = reloj.w;
        ticksNormales(999);              // 1000 ticks totales

        JSONObject s = snap();
        JSONObject rel = s.getJSONObject("relojesHeartbeat");
        int n = rel.getInt("n");
        int paso = rel.getInt("paso");
        assertTrue("n=" + n + " debe respetar el tope de 240", n <= 240);
        assertTrue("el paso debe haber crecido (paso=" + paso + ")", paso > 1);
        assertEquals("el primer tick nunca se pierde", wInicio, rel.getLong("w0"));
        assertEquals(999, rel.getJSONObject("ultimo").getLong("i"));
        assertTrue(s.getJSONObject("contadoresHeartbeat").getLong("decimaciones") >= 1);

        // cobertura: la última muestra guardada llega cerca del final
        JSONArray dw = rel.getJSONArray("dw");
        long wUltimaGuardada = rel.getLong("w0");
        for (int i = 0; i < dw.length(); i++) wUltimaGuardada += dw.getLong(i);
        long wFin = rel.getJSONObject("ultimo").getLong("w");
        double cobertura = (double) (wUltimaGuardada - wInicio) / (double) (wFin - wInicio);
        assertTrue("cobertura=" + cobertura, cobertura >= 0.95);
        // y cada delta es exactamente paso * 5 s (muestras contiguas)
        for (int i = 0; i < dw.length(); i++) assertEquals((long) paso * 5000, dw.getLong(i));
    }

    // --- 8. banderas -------------------------------------------------------
    @Test
    public void banderas_reflejanDozeLigero_wakeLock_ahorro_pantalla() throws Exception {
        shadowPm().setIsInteractive(false);
        shadowPm().setIsDeviceLightIdleMode(true);
        shadowPm().setIsPowerSaveMode(true);
        GrabacionWakeLock.adquirir(contexto());
        assertTrue(GrabacionWakeLock.estaRetenido());

        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        int fl = snap().getJSONObject("relojesHeartbeat").getJSONArray("fl").getInt(0);
        assertEquals("bit0 interactivo=0", 0, fl & 1);
        assertEquals("Doze ligero=2 (true)", 2, (fl >> 2) & 3);
        assertEquals("ahorro de energía=1", 1, (fl >> 4) & 1);
        assertEquals("exento=0", 0, (fl >> 5) & 1);
        assertEquals("WakeLock retenido=2 (true)", 2, (fl >> 6) & 3);

        GrabacionWakeLock.liberar();
        assertFalse(GrabacionWakeLock.estaRetenido());
        reloj.avanzar(5000, 5000, 5000);
        tick();
        int fl2 = snap().getJSONObject("relojesHeartbeat").getJSONArray("fl").getInt(1);
        assertEquals("WakeLock liberado=1 (false)", 1, (fl2 >> 6) & 3);
    }

    // --- 9. guardas por nivel de API --------------------------------------
    @Test
    public void sdkBajo_marcaDesconocido_yNoRompe() throws Exception {
        reloj.sdk = 24;                        // simula un Android < 28
        shadowPm().setIsDeviceLightIdleMode(true);   // aunque el shadow lo diría, la guarda manda
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        JSONObject s = snap();
        int fl = s.getJSONObject("relojesHeartbeat").getJSONArray("fl").getInt(0);
        assertEquals("Doze ligero desconocido (0) con SDK < 33", 0, (fl >> 2) & 3);
        assertEquals("bg restringido desconocido (0) con SDK < 28", 0, (fl >> 8) & 3);
        JSONObject m = s.getJSONArray("muestrasLentas").getJSONObject(0);
        assertEquals("bucket desconocido", -1, m.getInt("bk"));
        assertEquals("térmica desconocida", -1, m.getInt("th"));
    }

    // --- 10. fallos de muestreo no rompen el tick -------------------------
    @Test
    public void fallosDeMuestreo_seContabilizan_yElTickSigueVivo() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        Field campo = DiagnosticoHeartbeat.class.getDeclaredField("contextoApp");
        campo.setAccessible(true);
        campo.set(null, new ContextWrapper(contexto()) {
            @Override public Object getSystemService(String nombre) {
                if (Context.USAGE_STATS_SERVICE.equals(nombre)) throw new SecurityException("sin permiso (prueba)");
                return super.getSystemService(nombre);
            }
        });

        tick();
        ticksNormales(2);
        JSONObject s = snap();
        assertEquals("los registros existentes siguen", 3, s.getJSONArray("snapshotsEnergia").length());
        assertEquals(3, s.getJSONObject("relojesHeartbeat").getInt("n"));
        assertTrue("el fallo del bucket se contabiliza",
            s.getJSONObject("contadoresHeartbeat").getJSONObject("fallos").getLong("bucket") >= 1);
        assertEquals(0, s.getJSONObject("contadoresHeartbeat").getJSONObject("fallos").getLong("general"));
    }

    // --- 11. la cadena de ticks sobrevive a excepciones -------------------
    @Test
    public void fuenteQueLanza_noMataLaCadenaDeTicks() throws Exception {
        reloj.fallarProximas = 2;               // los 2 primeros ticks revientan
        DiagnosticoHeartbeat.iniciar(contexto());
        for (int i = 0; i < 4; i++) {
            Shadows.shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(5000));
            reloj.avanzar(5000, 5000, 5000);
        }
        JSONObject s = snap();
        JSONObject cont = s.getJSONObject("contadoresHeartbeat");
        assertEquals("2 ticks fallaron y se contabilizaron", 2, cont.getJSONObject("fallos").getLong("general"));
        assertEquals("los 2 siguientes sí corrieron: la cadena siguió viva", 2, s.getLong("totalHeartbeats"));
        assertEquals("se midió el costo de los 4 ticks", 4, cont.getLong("costoTickN"));
    }

    // --- 12. costo del tick ------------------------------------------------
    @Test
    public void costoDelTick_seRegistra() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        for (int i = 0; i < 3; i++) {
            Shadows.shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(5000));
            reloj.avanzar(5000, 5000, 5000);
        }
        JSONObject cont = snap().getJSONObject("contadoresHeartbeat");
        assertEquals(3, cont.getLong("costoTickN"));
        assertTrue(cont.getLong("costoTickMaxUs") >= 0);
        assertTrue(cont.getLong("costoTickMedioUs") <= cont.getLong("costoTickMaxUs"));
    }

    // --- 13. reset ---------------------------------------------------------
    @Test
    public void reset_limpiaTodo_yElPrimerTickNuevoNoGeneraCorte() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        reloj.avanzar(60_000, 1_000, 60_000);
        tick();
        assertEquals(1, snap().getJSONArray("cortesHeartbeat").length());

        DiagnosticoHeartbeat.reset();
        JSONObject s = snap();
        assertEquals(0, s.getJSONArray("cortesHeartbeat").length());
        assertEquals(0, s.getJSONObject("relojesHeartbeat").getInt("n"));
        assertEquals(0, s.getJSONArray("muestrasLentas").length());
        assertEquals(0, s.getJSONObject("contadoresHeartbeat").getLong("costoTickN"));

        reloj.avanzar(900_000, 1_000, 900_000);   // salto enorme ANTES del primer tick de la sesión nueva
        tick();
        assertEquals("sin tick previo en esta sesión no hay corte", 0, snap().getJSONArray("cortesHeartbeat").length());
    }

    // --- 14. compatibilidad: estructuras existentes intactas ---------------
    @Test
    public void compatibilidad_clavesExistentesConservanSuForma() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        reloj.avanzar(25_000, 25_000, 25_000);    // dispara además un huecoHeartbeat (>= 20 s)
        tick();

        JSONObject s = snap();
        for (String k : new String[]{"totalHeartbeats", "ultimoHeartbeatTimestamp", "maxIntervaloHeartbeatSeg",
                "huecosHeartbeat", "snapshotsEnergia", "transicionesEnergia"}) {
            assertTrue("falta la clave existente " + k, s.has(k));
        }
        assertEquals(setDe("timestamp", "isInteractive", "isDeviceIdleMode", "isPowerSaveMode",
                "isIgnoringBatteryOptimizations", "memoryImportance"),
            claves(s.getJSONArray("snapshotsEnergia").getJSONObject(0)));
        assertEquals(1, s.getJSONArray("huecosHeartbeat").length());
        assertEquals(setDe("anteriorTimestamp", "actualTimestamp", "intervaloSeg", "isDeviceIdleMode",
                "isInteractive", "memoryImportance", "nombreThread"),
            claves(s.getJSONArray("huecosHeartbeat").getJSONObject(0)));
        assertEquals("el corte nuevo coexiste con el hueco existente", 1, s.getJSONArray("cortesHeartbeat").length());
        assertEquals(2, s.getLong("totalHeartbeats"));
    }

    // --- 15. tamaño del JSON (presupuesto) ---------------------------------
    @Test
    public void tamanoDelJson_30min_ySobreTodoEnPeorCaso() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        tick();
        for (int i = 1; i < 360; i++) {                 // 30 min
            if (i % 60 == 0) {                          // 5 cortes de ~4,5 min
                reloj.avanzar(270_000, i % 120 == 0 ? 6_000 : 265_000, 270_000);
            } else {
                reloj.avanzar(5000, 5000, 5000);
            }
            alternarPantalla(i);
            tick();
        }
        JSONObject s30 = snap();
        long b30 = bytesNuevos(s30);
        long bExistente30 = bytes(s30.getJSONArray("snapshotsEnergia")) + bytes(s30.getJSONArray("transicionesEnergia"))
            + bytes(s30.getJSONArray("huecosHeartbeat"));
        System.out.println("TAMANO 30min: nuevos=" + b30 + " B | existentes(heartbeat)=" + bExistente30 + " B");
        assertTrue("30 min: lo nuevo debe ser <= 12 KB (fue " + b30 + ")", b30 <= 12_000);
        escribir("diag_heartbeat_30min.json", s30);

        // Peor caso: 60 min + 45 cortes + 400 snapshots existentes (tope).
        DiagnosticoHeartbeat.reset();
        reloj = new RelojTest();
        DiagnosticoHeartbeat.usarFuenteParaPruebas(reloj);
        tick();
        for (int i = 1; i < 720; i++) {
            if (i % 15 == 0) reloj.avanzar(60_000, 2_000, 60_000); else reloj.avanzar(5000, 5000, 5000);
            alternarPantalla(i);
            tick();
        }
        JSONObject sPeor = snap();
        long bPeor = bytesNuevos(sPeor);
        System.out.println("TAMANO peor caso (60 min): nuevos=" + bPeor + " B, cortes="
            + sPeor.getJSONArray("cortesHeartbeat").length() + ", n=" + sPeor.getJSONObject("relojesHeartbeat").getInt("n"));
        assertTrue("peor caso: lo nuevo debe ser <= 30 KB (fue " + bPeor + ")", bPeor <= 30_000);
        escribir("diag_heartbeat_60min.json", sPeor);
    }

    private void alternarPantalla(int i) {
        shadowPm().setIsInteractive((i / 40) % 2 == 0);
    }

    private static long bytes(Object json) {
        return json.toString().getBytes(StandardCharsets.UTF_8).length;
    }

    private static long bytesNuevos(JSONObject s) throws Exception {
        return bytes(s.getJSONObject("relojesHeartbeat")) + bytes(s.getJSONArray("cortesHeartbeat"))
            + bytes(s.getJSONArray("muestrasLentas")) + bytes(s.getJSONObject("contadoresHeartbeat"));
    }

    private static void escribir(String nombre, JSONObject json) throws Exception {
        File dir = new File("build/test-output");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        Files.write(new File(dir, nombre).toPath(), json.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static java.util.Set<String> setDe(String... claves) {
        return new java.util.TreeSet<>(java.util.Arrays.asList(claves));
    }

    private static java.util.Set<String> claves(JSONObject o) {
        java.util.Set<String> r = new java.util.TreeSet<>();
        Iterator<String> it = o.keys();
        while (it.hasNext()) r.add(it.next());
        return r;
    }
}
