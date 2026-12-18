package com.legionroller.app;

import com.equimaps.capacitor_background_geolocation.SesionGrabacionNativa;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

// FASE 4 (Legion Roller) -- plugin Capacitor LOCAL de esta app (no un
// paquete npm), mismo patron que DiagnosticoProveedorPlugin.java: expone
// mediante consultas puntuales la API de reconciliacion de
// SesionGrabacionNativa (patch-package, ver ese archivo, mismo paquete que
// BackgroundGeolocationService -- modulo del plugin vendorizado, no puede
// depender de com.legionroller.app, por eso este plugin vive aca y llama
// hacia alla, nunca al reves).
//
// Puramente de lectura/estado -- nunca borra, nunca filtra por `procesado`
// (columna preservada en el schema pero fuera de la logica operativa, ver
// diseño aprobado). cerrarSesionYObtenerFrontera() NO vive aca -- necesita
// el LocalBinder/Handler del Service (ver
// BackgroundGeolocation.cerrarSesionYObtenerFrontera(), en el patch).
@CapacitorPlugin(name = "ReconciliacionGps")
public class ReconciliacionGpsPlugin extends Plugin {

    private SesionGrabacionNativa db() {
        return SesionGrabacionNativa.obtener(getContext());
    }

    // Sesiones con estado != BACKEND_CONFIRMADA -- unico punto de entrada
    // para que JS sepa que hay algo para reconciliar, tanto en un arranque
    // normal como en una reapertura tras crash (mismo camino para ambos
    // casos, ver diseño aprobado).
    @PluginMethod
    public void getSesionesPendientes(PluginCall call) {
        List<SesionGrabacionNativa.SesionInfo> sesiones = db().getSesionesPendientes();
        JSONArray arreglo = new JSONArray();
        for (SesionGrabacionNativa.SesionInfo s : sesiones) {
            JSObject o = new JSObject();
            o.put("sesionId", s.sesionId);
            o.put("watcherId", s.watcherId);
            o.put("inicio", s.inicio);
            o.put("ultimoFixTimestamp", s.ultimoFixTimestamp == null ? JSONObject.NULL : s.ultimoFixTimestamp);
            o.put("estado", s.estado);
            // FASE 4.1 -- metadatos minimos (ver SesionGrabacionNativa,
            // migracion VERSION_BD 1->2). NULL en sesiones historicas --
            // nunca se inventa un valor.
            o.put("modo", s.modo == null ? JSONObject.NULL : s.modo);
            o.put("mapeado", s.mapeado == null ? JSONObject.NULL : s.mapeado);
            arreglo.put(o);
        }
        JSObject resultado = new JSObject();
        resultado.put("sesiones", arreglo);
        call.resolve(resultado);
    }

    // Pagina fixes de una sesion en orden de identidad real (id ASC), sin
    // filtrar por `procesado`. `afterId`/`limite` son puramente el cursor
    // de ESTA llamada -- nativo no recuerda nada entre llamadas. Los
    // numeros llegan desde JS via JSON -- se leen con getDouble() (no
    // getLong(), que solo coincide con Long exacto y descarta Integer/
    // Double silenciosamente, ver PluginCall.java) y se castean a long/int.
    @PluginMethod
    public void getFixes(PluginCall call) {
        String sesionId = call.getString("sesionId");
        if (sesionId == null) {
            call.reject("Missing sesionId.");
            return;
        }
        Double afterIdRaw = call.getDouble("afterId", 0.0);
        Double limiteRaw = call.getDouble("limite", 200.0);
        long afterId = afterIdRaw == null ? 0L : afterIdRaw.longValue();
        int limite = limiteRaw == null ? 200 : limiteRaw.intValue();

        List<SesionGrabacionNativa.FixConId> fixes = db().getFixes(sesionId, afterId, limite);
        JSONArray arreglo = new JSONArray();
        for (SesionGrabacionNativa.FixConId f : fixes) {
            JSObject o = new JSObject();
            o.put("nativeFixId", f.id);
            o.put("lat", f.lat);
            o.put("lon", f.lon);
            o.put("time", f.timestamp);
            o.put("accuracy", f.accuracy == null ? JSONObject.NULL : f.accuracy);
            o.put("speed", f.speed == null ? JSONObject.NULL : f.speed);
            o.put("altitude", f.altitude == null ? JSONObject.NULL : f.altitude);
            arreglo.put(o);
        }
        JSObject resultado = new JSObject();
        resultado.put("fixes", arreglo);
        call.resolve(resultado);
    }

    // MAX(id) real de la sesion -- -1 si no tiene ningun fix. Usado por el
    // doble chequeo del loop de reconciliacion (ver diseño "carrera lote
    // vacio -> live").
    @PluginMethod
    public void getUltimoFixId(PluginCall call) {
        String sesionId = call.getString("sesionId");
        if (sesionId == null) {
            call.reject("Missing sesionId.");
            return;
        }
        long ultimoFixId = db().getUltimoFixId(sesionId);
        JSObject resultado = new JSObject();
        resultado.put("ultimoFixId", ultimoFixId);
        call.resolve(resultado);
    }

    // Unico setter del estado de sesion. `estado` es uno de
    // SesionGrabacionNativa.ESTADO_ABIERTA/CERRADA/BACKEND_CONFIRMADA
    // (0/1/2) -- documentado en el lado JS, sin exponer las constantes por
    // un metodo aparte (son estables y triviales).
    @PluginMethod
    public void marcarSesionEstado(PluginCall call) {
        String sesionId = call.getString("sesionId");
        Double estadoRaw = call.getDouble("estado");
        if (sesionId == null || estadoRaw == null) {
            call.reject("Missing sesionId/estado.");
            return;
        }
        db().marcarSesionEstado(sesionId, estadoRaw.intValue());
        call.resolve();
    }

    // Ids reales existentes hasta fronteraFinal (inclusive) -- para el gate
    // de invariante del stop. No asume contigüidad.
    @PluginMethod
    public void obtenerIdsHastaFrontera(PluginCall call) {
        String sesionId = call.getString("sesionId");
        Double fronteraFinalRaw = call.getDouble("fronteraFinal");
        if (sesionId == null || fronteraFinalRaw == null) {
            call.reject("Missing sesionId/fronteraFinal.");
            return;
        }
        List<Long> ids = db().obtenerIdsHastaFrontera(sesionId, fronteraFinalRaw.longValue());
        JSONArray arreglo = new JSONArray();
        for (Long id : ids) {
            arreglo.put(id);
        }
        JSObject resultado = new JSObject();
        resultado.put("ids", arreglo);
        call.resolve(resultado);
    }
}
