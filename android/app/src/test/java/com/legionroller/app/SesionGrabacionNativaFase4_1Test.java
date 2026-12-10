package com.legionroller.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.ContentValues;
import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import androidx.test.core.app.ApplicationProvider;

import com.equimaps.capacitor_background_geolocation.SesionGrabacionNativa;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

import java.util.List;

// FASE 4.1 -- pruebas de metadatos minimos (modo/mapeado) y de la
// migracion no-destructiva VERSION_BD 1 -> 2 de SesionGrabacionNativa.
// Archivo NUEVO, separado de SesionGrabacionNativaFase4Test.java (congelado
// -- Fase 4.1 es puramente aditiva, no toca esas pruebas). Mismo patron:
// Robolectric, JVM plana, sin emulador/dispositivo.
//
//   ./gradlew testDebugUnitTest
@RunWith(RobolectricTestRunner.class)
public class SesionGrabacionNativaFase4_1Test {

    private Context contexto() {
        return ApplicationProvider.getApplicationContext();
    }

    // E. Una sesion nueva persiste exactamente el modo/mapeado recibidos --
    // nunca inventados, nunca alterados.
    @Test
    public void iniciarSesion_persisteModoYMapeadoCorrectos() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());

        String sesionId = db.iniciarSesion("w1", 1000L, "patinando", true);

        List<SesionGrabacionNativa.SesionInfo> pendientes = db.getSesionesPendientes();
        SesionGrabacionNativa.SesionInfo info = buscar(pendientes, sesionId);
        assertNotNull(info);
        assertEquals("patinando", info.modo);
        assertEquals(Boolean.TRUE, info.mapeado);
    }

    // E (complemento) -- modo/mapeado null explicitos (o la sobrecarga de
    // compatibilidad de 2 argumentos) se persisten como NULL real en
    // SQLite, nunca como un valor inventado (ej. "" o false por default).
    @Test
    public void iniciarSesion_conMetadatosNull_persisteNullReal() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());

        String sesionId = db.iniciarSesion("w1", 1000L);

        SesionGrabacionNativa.SesionInfo info = buscar(db.getSesionesPendientes(), sesionId);
        assertNotNull(info);
        assertNull(info.modo);
        assertNull(info.mapeado);
    }

    // F. Migracion v1 -> v2: una base creada con el schema ANTERIOR (sin
    // modo/mapeado, sesiones y fixes ya persistidos) sobrevive intacta --
    // ninguna fila se pierde, y las columnas nuevas quedan en NULL para las
    // sesiones historicas (nunca se inventa un modo para ellas).
    @Test
    public void onUpgrade_v1AV2_preservaSesionesYFixesExistentesConMetadatosNull() {
        // Crea la base con el schema v1 (anterior a Fase 4.1) directamente,
        // simulando una instalacion real ya existente en un dispositivo.
        AyudanteEsquemaV1 v1 = new AyudanteEsquemaV1(contexto());
        String sesionHistoricaId = "sesion-historica-v1";
        SQLiteDatabase dbV1 = v1.getWritableDatabase();
        ContentValues sesion = new ContentValues();
        sesion.put("sesion_id", sesionHistoricaId);
        sesion.put("watcher_id", "w-historico");
        sesion.put("inicio", 500L);
        sesion.put("ultimo_fix_timestamp", 1500L);
        sesion.put("finalizada", SesionGrabacionNativa.ESTADO_CERRADA);
        dbV1.insert("sesion_grabacion", null, sesion);

        ContentValues fix = new ContentValues();
        fix.put("sesion_id", sesionHistoricaId);
        fix.put("lat", -33.0);
        fix.put("lon", -70.0);
        fix.put("timestamp", 1500L);
        dbV1.insert("fix_gps", null, fix);
        v1.close();

        // Abre la MISMA base (mismo nombre de archivo, mismo Context) con
        // la version real (2) -- SQLiteOpenHelper dispara onUpgrade(db, 1, 2)
        // automaticamente al detectar que la version en disco (1) es menor
        // a la version solicitada.
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());

        // La sesion historica sigue apareciendo como pendiente, con sus
        // datos originales intactos y modo/mapeado en NULL (nunca
        // inventados para una sesion anterior a esta fase).
        SesionGrabacionNativa.SesionInfo info = buscar(db.getSesionesPendientes(), sesionHistoricaId);
        assertNotNull("la sesion historica debe sobrevivir la migracion", info);
        assertEquals("w-historico", info.watcherId);
        assertEquals(500L, info.inicio);
        assertEquals(SesionGrabacionNativa.ESTADO_CERRADA, info.estado);
        assertNull("modo debe quedar NULL para una sesion migrada, nunca inventado", info.modo);
        assertNull("mapeado debe quedar NULL para una sesion migrada, nunca inventado", info.mapeado);

        // El fix historico tambien sobrevive -- la migracion es puramente
        // aditiva sobre sesion_grabacion, fix_gps no cambia de schema.
        List<SesionGrabacionNativa.FixConId> fixes = db.getFixes(sesionHistoricaId, 0, 10);
        assertEquals(1, fixes.size());
        assertEquals(-33.0, fixes.get(0).lat, 0.0001);

        // Y una sesion NUEVA, creada despues de la migracion, si persiste
        // metadatos normalmente.
        String sesionNuevaId = db.iniciarSesion("w-nuevo", 2000L, "ruta", false);
        SesionGrabacionNativa.SesionInfo infoNueva = buscar(db.getSesionesPendientes(), sesionNuevaId);
        assertNotNull(infoNueva);
        assertEquals("ruta", infoNueva.modo);
        assertEquals(Boolean.FALSE, infoNueva.mapeado);
    }

    private SesionGrabacionNativa.SesionInfo buscar(List<SesionGrabacionNativa.SesionInfo> lista, String sesionId) {
        for (SesionGrabacionNativa.SesionInfo s : lista) {
            if (s.sesionId.equals(sesionId)) return s;
        }
        return null;
    }

    // Replica EXACTA del schema v1 (previo a Fase 4.1, ver onCreate()
    // original de SesionGrabacionNativa antes de esta ronda) -- mismo
    // nombre de archivo de base de datos, version 1. Usado UNICAMENTE para
    // fabricar, en la prueba F, el estado "base ya instalada en un
    // dispositivo real" que onUpgrade() debe migrar.
    private static final class AyudanteEsquemaV1 extends SQLiteOpenHelper {
        private static final String NOMBRE_BD = "sesion_grabacion_gps.db";

        AyudanteEsquemaV1(Context contexto) {
            super(contexto, NOMBRE_BD, null, 1);
        }

        @Override
        public void onCreate(SQLiteDatabase db) {
            db.execSQL(
                "CREATE TABLE sesion_grabacion (" +
                "sesion_id TEXT PRIMARY KEY," +
                "watcher_id TEXT," +
                "inicio INTEGER NOT NULL," +
                "ultimo_fix_timestamp INTEGER," +
                "finalizada INTEGER NOT NULL DEFAULT 0)"
            );
            db.execSQL(
                "CREATE TABLE fix_gps (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "sesion_id TEXT NOT NULL," +
                "lat REAL NOT NULL," +
                "lon REAL NOT NULL," +
                "timestamp INTEGER NOT NULL," +
                "accuracy REAL," +
                "speed REAL," +
                "altitude REAL," +
                "procesado INTEGER NOT NULL DEFAULT 0)"
            );
            db.execSQL("CREATE INDEX idx_fix_gps_sesion ON fix_gps(sesion_id, procesado)");
        }

        @Override
        public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
            // No usado -- esta version siempre se crea desde cero (version 1).
        }
    }
}
