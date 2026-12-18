package com.legionroller.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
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
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowPowerManager;

import java.time.Duration;

// FASE DIAGNÓSTICA ENERGÍA -- pruebas del heartbeat extendido
// (DiagnosticoHeartbeat.java): snapshot periódico + transiciones de
// screen/Doze/Power Save/exención de batería, SIN tocar la frecuencia del
// heartbeat existente (5s) ni la lógica de huecos anómalos (>=20s) ya
// probada implícitamente en producción desde ruta 107. Corre en JVM plana
// vía Robolectric (mismo patrón que el resto de pruebas nativas del
// proyecto), controlando el paso del tiempo con ShadowLooper (nunca sleep
// real) y el estado de PowerManager con ShadowPowerManager (setIsInteractive/
// setIsDeviceIdleMode/setIsPowerSaveMode/setIgnoringBatteryOptimizations --
// confirmados por bytecode contra shadows-framework 4.16 antes de escribir
// estas pruebas).
//
// Package-private a propósito (mismo paquete que DiagnosticoHeartbeat, sin
// modificarla para exponer nada nuevo solo para tests).
//
//   ./gradlew :app:testDebugUnitTest --tests "*.DiagnosticoHeartbeatTest"
@RunWith(RobolectricTestRunner.class)
public class DiagnosticoHeartbeatTest {

    private Context contexto() {
        return ApplicationProvider.getApplicationContext();
    }

    private ShadowPowerManager shadowPm() {
        PowerManager pm = (PowerManager) contexto().getSystemService(Context.POWER_SERVICE);
        return Shadows.shadowOf(pm);
    }

    @Before
    public void preparar() {
        // Estado estático compartido (mismo patrón que DiagnosticoNativo/
        // DiagnosticoNativoBuffer en el patch) -- se limpia antes de CADA
        // prueba para que ninguna quede contaminada por la anterior.
        DiagnosticoHeartbeat.detener();
        DiagnosticoHeartbeat.reset();
        shadowPm().setIsInteractive(true);
        shadowPm().setIsDeviceIdleMode(false);
        shadowPm().setIsPowerSaveMode(false);
        shadowPm().setIgnoringBatteryOptimizations(contexto().getPackageName(), false);
    }

    @After
    public void limpiar() {
        DiagnosticoHeartbeat.detener();
        DiagnosticoHeartbeat.reset();
    }

    // Avanza EXACTAMENTE un tick del heartbeat (INTERVALO_MS=5000, ver
    // DiagnosticoHeartbeat.java -- no se toca ni se duplica esa constante
    // acá, se reutiliza el valor real documentado). Bajo LooperMode.PAUSED
    // (default de Robolectric 4.x) nada corre hasta idle()/idleFor()
    // explícito -- nunca sleep real, nunca temporización de verdad.
    private void avanzarUnTick() {
        Shadows.shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(5000));
    }

    // F. Ticks normales continúan (cuenta, no solo estructura).
    @Test
    public void ticksNormalesContinuanYQuedanRegistrados() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick();
        avanzarUnTick();
        avanzarUnTick();

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        assertEquals(3, snap.getLong("totalHeartbeats"));
        assertEquals("cada tick normal debe dejar un snapshot energético -- no solo los huecos anómalos",
                3, snap.getJSONArray("snapshotsEnergia").length());
    }

    // A. screen ON/OFF registrado (snapshot + transición).
    @Test
    public void screenOnOffQuedaRegistrado() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick(); // interactive=true (default de preparar())
        shadowPm().setIsInteractive(false);
        avanzarUnTick(); // interactive=false -> transición

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        JSONArray snaps = snap.getJSONArray("snapshotsEnergia");
        assertEquals(2, snaps.length());
        assertTrue(snaps.getJSONObject(0).getBoolean("isInteractive"));
        assertFalse(snaps.getJSONObject(1).getBoolean("isInteractive"));

        JSONArray transiciones = filtrarPorTipo(snap.getJSONArray("transicionesEnergia"), "screen");
        assertEquals(1, transiciones.length());
        assertTrue(transiciones.getJSONObject(0).getBoolean("anterior"));
        assertFalse(transiciones.getJSONObject(0).getBoolean("nuevo"));
    }

    // B. Doze false/true registrado.
    @Test
    public void dozeFalseTrueQuedaRegistrado() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick(); // idle=false
        shadowPm().setIsDeviceIdleMode(true);
        avanzarUnTick(); // idle=true -> transición

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        JSONArray snaps = snap.getJSONArray("snapshotsEnergia");
        assertFalse(snaps.getJSONObject(0).getBoolean("isDeviceIdleMode"));
        assertTrue(snaps.getJSONObject(1).getBoolean("isDeviceIdleMode"));

        JSONArray transiciones = filtrarPorTipo(snap.getJSONArray("transicionesEnergia"), "doze");
        assertEquals(1, transiciones.length());
        assertFalse(transiciones.getJSONObject(0).getBoolean("anterior"));
        assertTrue(transiciones.getJSONObject(0).getBoolean("nuevo"));
    }

    // C. Power Save false/true registrado.
    @Test
    public void powerSaveFalseTrueQuedaRegistrado() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick(); // powerSave=false
        shadowPm().setIsPowerSaveMode(true);
        avanzarUnTick(); // powerSave=true -> transición

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        JSONArray snaps = snap.getJSONArray("snapshotsEnergia");
        assertFalse(snaps.getJSONObject(0).getBoolean("isPowerSaveMode"));
        assertTrue(snaps.getJSONObject(1).getBoolean("isPowerSaveMode"));

        JSONArray transiciones = filtrarPorTipo(snap.getJSONArray("transicionesEnergia"), "powerSave");
        assertEquals(1, transiciones.length());
    }

    // D. battery exemption false/true registrado.
    @Test
    public void batteryExemptionFalseTrueQuedaRegistrado() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick(); // batteryExempt=false
        shadowPm().setIgnoringBatteryOptimizations(contexto().getPackageName(), true);
        avanzarUnTick(); // batteryExempt=true -> transición

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        JSONArray snaps = snap.getJSONArray("snapshotsEnergia");
        assertFalse(snaps.getJSONObject(0).getBoolean("isIgnoringBatteryOptimizations"));
        assertTrue(snaps.getJSONObject(1).getBoolean("isIgnoringBatteryOptimizations"));

        JSONArray transiciones = filtrarPorTipo(snap.getJSONArray("transicionesEnergia"), "batteryExemption");
        assertEquals(1, transiciones.length());
    }

    // E. Transición registrada una sola vez por cambio -- ticks
    // subsiguientes con el mismo valor NO generan transiciones nuevas.
    @Test
    public void transicionSeRegistraUnaSolaVezPorCambio() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        avanzarUnTick(); // interactive=true
        shadowPm().setIsInteractive(false);
        avanzarUnTick(); // transición 1: true->false
        avanzarUnTick(); // sigue false -- sin transición nueva
        avanzarUnTick(); // sigue false -- sin transición nueva

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        assertEquals(4, snap.getJSONArray("snapshotsEnergia").length());
        assertEquals(1, filtrarPorTipo(snap.getJSONArray("transicionesEnergia"), "screen").length());
    }

    // G. Gap >=20s conserva el diagnóstico anterior (huecosHeartbeat, ya
    // existente) -- confirma que la instrumentación nueva no reemplazó ni
    // rompió la lógica de huecos anómalos ya vigente.
    //
    // NOTA técnica: System.currentTimeMillis() bajo Robolectric (este
    // proyecto, LooperMode.PAUSED por defecto) NO se mueve con
    // idleFor()/advanceBy() -- confirmado empíricamente probando ambos (el
    // segundo, además, revela que ShadowSystemClock.setNanoTime() está
    // explícitamente bloqueado bajo PAUSED: "this action is not supported
    // in PAUSED mode") -- así que no hay forma soportada de simular 25s de
    // reloj de pared real transcurriendo entre dos ejecuciones de
    // registrarTick() manipulando el reloj global. En cambio, se prueba la
    // lógica de detección de hueco en sí misma (que solo depende del VALOR
    // guardado en el campo privado ultimoHeartbeatTimestamp, no de cómo
    // llegó ahí): se fija ese campo por reflection a "25s en el pasado"
    // respecto del System.currentTimeMillis() real (sin shadow -- reloj de
    // pared genuino de la JVM), y se invoca registrarTick() una única vez
    // -- exactamente el mismo cálculo (`(ahora - anteriorTimestamp)/1000.0
    // >= 20`) que ya corre en producción, sin duplicar esa lógica en la
    // prueba.
    @Test
    public void gapMayorA20sConservaHuecoHeartbeatExistente() throws Exception {
        DiagnosticoHeartbeat.iniciar(contexto());
        java.lang.reflect.Method registrarTick = DiagnosticoHeartbeat.class.getDeclaredMethod("registrarTick");
        registrarTick.setAccessible(true);
        registrarTick.invoke(null); // tick normal -- deja al menos 1 snapshot ya antes del "hueco"

        java.lang.reflect.Field campoUltimoTimestamp = DiagnosticoHeartbeat.class.getDeclaredField("ultimoHeartbeatTimestamp");
        campoUltimoTimestamp.setAccessible(true);
        campoUltimoTimestamp.set(null, System.currentTimeMillis() - 25_000);

        registrarTick.invoke(null); // este tick ve un intervalo real de ~25s desde el anterior

        JSONObject snap = DiagnosticoHeartbeat.snapshot();
        assertTrue("el hueco anómalo (>=20s) debe seguir registrándose exactamente igual que antes",
                snap.getJSONArray("huecosHeartbeat").length() >= 1);
        assertTrue("el snapshot periódico también debe existir para ese mismo tick",
                snap.getJSONArray("snapshotsEnergia").length() >= 2);
    }

    private JSONArray filtrarPorTipo(JSONArray transiciones, String tipo) throws Exception {
        JSONArray resultado = new JSONArray();
        for (int i = 0; i < transiciones.length(); i++) {
            JSONObject t = transiciones.getJSONObject(i);
            if (tipo.equals(t.getString("tipo"))) {
                resultado.put(t);
            }
        }
        return resultado;
    }
}
