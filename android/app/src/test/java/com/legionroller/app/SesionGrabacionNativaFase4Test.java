package com.legionroller.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;

import androidx.test.core.app.ApplicationProvider;

import com.equimaps.capacitor_background_geolocation.SesionGrabacionNativa;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

import java.util.List;

// FASE 4 -- pruebas de la API de reconciliación de SesionGrabacionNativa
// (getFixes/getUltimoFixId/getSesionesPendientes/marcarSesionEstado/
// obtenerIdsHastaFrontera + registrarFix devolviendo el nativeFixId real).
// Mismo patrón que SesionGrabacionNativaTest.java (Fase 1): corre en JVM
// plano vía Robolectric, sin emulador/dispositivo.
//
//   ./gradlew testDebugUnitTest
@RunWith(RobolectricTestRunner.class)
public class SesionGrabacionNativaFase4Test {

    private Context contexto() {
        return ApplicationProvider.getApplicationContext();
    }

    // A. nativeFixId corresponde exactamente al row id SQLite (antes se
    // descartaba el `long` que ya devolvía SQLiteDatabase.insert()).
    @Test
    public void registrarFix_devuelveElIdRealDeLaFila() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());
        String sesionId = db.iniciarSesion("w1", 1000L);

        long id1 = db.registrarFix(sesionId, 0, 0, 1000L, null, null, null);
        long id2 = db.registrarFix(sesionId, 1, 1, 2000L, null, null, null);

        assertTrue("el primer id debe ser positivo (INSERT real)", id1 > 0);
        assertTrue("los ids deben ser crecientes", id2 > id1);

        List<SesionGrabacionNativa.FixConId> fixes = db.getFixes(sesionId, 0, 10);
        assertEquals(2, fixes.size());
        assertEquals("el id devuelto por registrarFix debe coincidir con el id real de la fila",
                id1, fixes.get(0).id);
        assertEquals(id2, fixes.get(1).id);
    }

    // C. getFixes: orden ASC, cursor afterId correcto, paginación por lote.
    @Test
    public void getFixes_ordenAscCursorYLote() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());
        String sesionId = db.iniciarSesion("w1", 1000L);
        long[] ids = new long[5];
        for (int i = 0; i < 5; i++) {
            ids[i] = db.registrarFix(sesionId, i, i, 1000 + i, null, null, null);
        }

        List<SesionGrabacionNativa.FixConId> primerLote = db.getFixes(sesionId, 0, 3);
        assertEquals(3, primerLote.size());
        assertEquals(ids[0], primerLote.get(0).id);
        assertEquals(ids[1], primerLote.get(1).id);
        assertEquals(ids[2], primerLote.get(2).id);

        List<SesionGrabacionNativa.FixConId> segundoLote = db.getFixes(sesionId, ids[2], 10);
        assertEquals(2, segundoLote.size());
        assertEquals(ids[3], segundoLote.get(0).id);
        assertEquals(ids[4], segundoLote.get(1).id);

        // afterId == ultimo id -> lote vacio.
        assertEquals(0, db.getFixes(sesionId, ids[4], 10).size());
    }

    // C (complemento) -- getFixes NUNCA filtra por `procesado`, ni aunque
    // esa columna (nunca escrita por ningún camino real) tuviera un valor
    // puesto a mano.
    @Test
    public void getFixes_ignoraProcesado() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());
        String sesionId = db.iniciarSesion("w1", 1000L);
        long id = db.registrarFix(sesionId, 0, 0, 1000, null, null, null);

        db.getWritableDatabase().execSQL("UPDATE fix_gps SET procesado = 1 WHERE id = ?", new Object[]{id});

        List<SesionGrabacionNativa.FixConId> fixes = db.getFixes(sesionId, 0, 10);
        assertEquals("procesado=1 no debe excluir la fila", 1, fixes.size());
        assertEquals(id, fixes.get(0).id);
    }

    // M. AUTOINCREMENT con huecos -- getFixes/obtenerIdsHastaFrontera no
    // asumen contigüidad, devuelven exactamente los ids que EXISTEN.
    @Test
    public void getFixesYObtenerIdsHastaFrontera_funcionanConHuecosDeId() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());
        String sesionId = db.iniciarSesion("w1", 1000L);
        long id1 = db.registrarFix(sesionId, 0, 0, 1000, null, null, null);
        long id2 = db.registrarFix(sesionId, 1, 1, 2000, null, null, null);
        long id3 = db.registrarFix(sesionId, 2, 2, 3000, null, null, null);

        // Simula un hueco -- borra la fila del medio directamente vía SQL
        // crudo, SOLO para reproducir el escenario "ids no contiguos" del
        // diseño. Ningún camino de producción borra fixes.
        db.getWritableDatabase().execSQL("DELETE FROM fix_gps WHERE id = ?", new Object[]{id2});

        List<SesionGrabacionNativa.FixConId> fixes = db.getFixes(sesionId, 0, 10);
        assertEquals(2, fixes.size());
        assertEquals(id1, fixes.get(0).id);
        assertEquals(id3, fixes.get(1).id);

        List<Long> idsHastaFrontera = db.obtenerIdsHastaFrontera(sesionId, id3);
        assertEquals(2, idsHastaFrontera.size());
        assertTrue(idsHastaFrontera.contains(id1));
        assertTrue(idsHastaFrontera.contains(id3));
        assertFalse("el id borrado (hueco) no debe aparecer", idsHastaFrontera.contains(id2));

        // COUNT(*) (2) != (max-min+1) (3) -- confirma explícitamente que no
        // se puede derivar la cantidad real a partir de MAX/MIN.
        assertNotEquals(id3 - id1 + 1, idsHastaFrontera.size());
    }

    // Estados de sesión: marcarSesionEstado(BACKEND_CONFIRMADA) es lo único
    // que saca a una sesión de getSesionesPendientes().
    @Test
    public void marcarSesionEstado_backendConfirmada_sacaLaSesionDePendientes() {
        SesionGrabacionNativa db = new SesionGrabacionNativa(contexto());
        String sesionId = db.iniciarSesion("w1", 1000L);

        assertTrue("recién creada, debe aparecer como pendiente (estado ABIERTA=0 por default)",
                contieneSesion(db.getSesionesPendientes(), sesionId));

        db.marcarSesionEstado(sesionId, SesionGrabacionNativa.ESTADO_CERRADA);
        assertTrue("CERRADA sigue siendo pendiente (no confirmada por backend)",
                contieneSesion(db.getSesionesPendientes(), sesionId));

        db.marcarSesionEstado(sesionId, SesionGrabacionNativa.ESTADO_BACKEND_CONFIRMADA);
        assertFalse("BACKEND_CONFIRMADA ya no debe aparecer como pendiente",
                contieneSesion(db.getSesionesPendientes(), sesionId));
    }

    private boolean contieneSesion(List<SesionGrabacionNativa.SesionInfo> lista, String sesionId) {
        for (SesionGrabacionNativa.SesionInfo s : lista) {
            if (s.sesionId.equals(sesionId)) return true;
        }
        return false;
    }
}
