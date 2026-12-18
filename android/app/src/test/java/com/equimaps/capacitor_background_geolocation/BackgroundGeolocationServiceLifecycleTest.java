package com.equimaps.capacitor_background_geolocation;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.location.Location;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import androidx.test.core.app.ApplicationProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.MessageHandler;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginCall;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationAvailability;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.mockito.MockedStatic;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.shadows.ShadowLooper;

import java.lang.reflect.Field;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

// FASE 2 -- Started + Bound Foreground Service. Cubre las pruebas A-E
// pedidas: inicio normal, unbind durante grabacion activa, rebind, stop
// oficial, onStartCommand. Aisla Play Services (FusedLocationProviderClient)
// via Mockito.mockStatic() sobre LocationServices -- bajo Robolectric (JVM
// plano, sin dispositivo) no hay una implementacion real de Play Services
// disponible, y esta fase no busca ejercitar esa integracion (ya cubierta
// por el uso real de la app en produccion) sino la logica de lifecycle
// agregada (onStartCommand, guard de onUnbind, stopSelf simetrico en
// removeWatcher, guard de handleOnDestroy en BackgroundGeolocation).
@RunWith(RobolectricTestRunner.class)
public class BackgroundGeolocationServiceLifecycleTest {

    // Mismo patron que BackgroundGeolocationAddWatcherTest (Fase 1.1):
    // getContext()/getPermissionState() delegan en un Bridge real de
    // Capacitor, nunca inicializado fuera del ciclo de vida real de un
    // plugin cargado por la app -- se sobreescriben (ambos publicos, no
    // finales) para inyectar estado controlado.
    private static class BackgroundGeolocationDePrueba extends BackgroundGeolocation {
        @Override
        public PermissionState getPermissionState(String alias) {
            return PermissionState.GRANTED;
        }

        @Override
        public Context getContext() {
            return ApplicationProvider.getApplicationContext();
        }
    }

    private ServiceController<BackgroundGeolocationService> controller;
    private BackgroundGeolocationService service;
    private BackgroundGeolocationService.LocalBinder localBinder;
    private MockedStatic<LocationServices> locationServicesEstatico;
    private FusedLocationProviderClient clienteMock;

    @Before
    public void preparar() {
        crearCanalNotificacion();
        controller = Robolectric.buildService(BackgroundGeolocationService.class);
        service = controller.create().get();
        localBinder = (BackgroundGeolocationService.LocalBinder) service.onBind(new Intent());

        clienteMock = mock(FusedLocationProviderClient.class);
        locationServicesEstatico = mockStatic(LocationServices.class);
        locationServicesEstatico
                .when(() -> LocationServices.getFusedLocationProviderClient(any(Context.class)))
                .thenReturn(clienteMock);
    }

    @After
    public void limpiar() {
        locationServicesEstatico.close();
    }

    private void crearCanalNotificacion() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ApplicationProvider.getApplicationContext()
                    .getSystemService(Context.NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel(
                    BackgroundGeolocationService.class.getPackage().getName(),
                    "canal de prueba",
                    NotificationManager.IMPORTANCE_DEFAULT
            ));
        }
    }

    private BackgroundGeolocationDePrueba crearPluginConServicioReal() throws Exception {
        BackgroundGeolocationDePrueba plugin = new BackgroundGeolocationDePrueba();
        Field campoService = BackgroundGeolocation.class.getDeclaredField("service");
        campoService.setAccessible(true);
        campoService.set(plugin, localBinder);
        return plugin;
    }

    // backgroundMessage != null para que BackgroundGeolocation.addWatcher()
    // construya una Notification real y llegue a startForeground() -- sin
    // esto (como en BackgroundGeolocationAddWatcherTest, Fase 1.1) esa rama
    // se salta a proposito.
    private PluginCall crearLlamadaAddWatcher(String backgroundMessage) {
        JSObject data = new JSObject();
        data.put("requestPermissions", true);
        if (backgroundMessage != null) {
            data.put("backgroundMessage", backgroundMessage);
            data.put("backgroundTitle", "titulo de prueba");
        }
        return new PluginCall(
                mock(MessageHandler.class), "BackgroundGeolocation", "cb-" + System.nanoTime(), "addWatcher", data
        );
    }

    // Cuenta directamente el HashSet privado de watchers de la instancia del
    // Service creada en @Before (fresca en cada test) -- mas confiable que
    // los contadores estaticos de DiagnosticoNativo para aislar pruebas
    // entre si.
    private int cantidadWatchers() throws Exception {
        Field campo = BackgroundGeolocationService.class.getDeclaredField("watchers");
        campo.setAccessible(true);
        HashSet<?> watchers = (HashSet<?>) campo.get(service);
        return watchers.size();
    }

    private Object leerCampoPrivado(String nombre) throws Exception {
        Field campo = BackgroundGeolocationService.class.getDeclaredField(nombre);
        campo.setAccessible(true);
        return campo.get(service);
    }

    // FASE 4.2A -- helpers de reflection para las pruebas de reattach.
    // `Watcher` es una clase interna PRIVADA de BackgroundGeolocationService
    // (ni siquiera visible por paquete) -- se accede solo por reflection,
    // igual que ya se hace con `watchers`/campos privados de arriba.
    private List<Object> obtenerTodosLosWatchersReflexion() throws Exception {
        Field campo = BackgroundGeolocationService.class.getDeclaredField("watchers");
        campo.setAccessible(true);
        HashSet<?> watchers = (HashSet<?>) campo.get(service);
        return new java.util.ArrayList<>(watchers);
    }

    private Object obtenerUnicoWatcherReflexion() throws Exception {
        List<Object> todos = obtenerTodosLosWatchersReflexion();
        return todos.isEmpty() ? null : todos.get(0);
    }

    private String leerCampoIdDeWatcher(Object watcher) throws Exception {
        Field campo = watcher.getClass().getDeclaredField("id");
        campo.setAccessible(true);
        return (String) campo.get(watcher);
    }

    private void fijarCampoPrivadoDePlugin(BackgroundGeolocation plugin, String nombre, Object valor) throws Exception {
        Field campo = BackgroundGeolocation.class.getDeclaredField(nombre);
        campo.setAccessible(true);
        campo.set(plugin, valor);
    }

    private Object leerCampoPrivadoDePlugin(BackgroundGeolocation plugin, String nombre) throws Exception {
        Field campo = BackgroundGeolocation.class.getDeclaredField(nombre);
        campo.setAccessible(true);
        return campo.get(plugin);
    }

    // A. Inicio normal: start service (Intent explicito, sin depender solo
    // del bind), bind, addWatcher, exactamente 1 watcher, foreground activo.
    @Test
    public void inicioNormal_unWatcherYForegroundActivo() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();

        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));

        assertEquals(1, cantidadWatchers());
        assertNotNull("startForeground() debe haberse llamado con una notificacion real",
                Shadows.shadowOf(service).getLastForegroundNotification());

        // Punto 1 de Fase 2: addWatcher() debe iniciar explicitamente el
        // Service (startForegroundService en O+), no depender solo del
        // bind existente. Robolectric no adjunta un componente real a
        // partir de este Intent grabado -- la unica instancia viva sigue
        // siendo `service` (ver cantidadWatchers()==1 arriba, sobre esa
        // misma instancia) -- por lo tanto esto tambien demuestra que NO
        // se crea una segunda instancia del Service.
        Intent servicioIniciado = Shadows
                .shadowOf((Application) ApplicationProvider.getApplicationContext())
                .getNextStartedService();
        assertNotNull("addWatcher() debe iniciar explicitamente el Service", servicioIniciado);
        assertEquals(BackgroundGeolocationService.class.getName(), servicioIniciado.getComponent().getClassName());
    }

    // B. Activity unbind/destruida durante grabacion: el Service sigue
    // vivo, el watcher sigue activo, LocationUpdates no se cancelan, el
    // PendingIntent sigue registrado.
    @Test
    public void unbindDuranteGrabacion_noDestruyeNada() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        Object pendingIntentAntes = leerCampoPrivado("locationPendingIntent");
        assertNotNull(pendingIntentAntes);

        boolean resultadoOnUnbind = service.onUnbind(new Intent());

        assertFalse("el Service no debe autodetenerse mientras hay grabacion activa",
                Shadows.shadowOf(service).isStoppedBySelf());
        assertEquals(1, cantidadWatchers());
        verify(clienteMock, never()).removeLocationUpdates(any(PendingIntent.class));
        assertSame("el PendingIntent no debe recrearse/limpiarse mientras hay grabacion activa",
                pendingIntentAntes, leerCampoPrivado("locationPendingIntent"));
        assertFalse(resultadoOnUnbind);
    }

    // C. Rebind posterior: se conecta a la misma instancia del Service, no
    // crea un segundo watcher, maxWatchersSimultaneos sigue en 1.
    @Test
    public void rebindPosterior_noCreaSegundoWatcher() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        service.onUnbind(new Intent());

        IBinder binderRebind = service.onBind(new Intent());

        assertSame("el rebind debe devolver la misma instancia de Binder (mismo Service)",
                localBinder, binderRebind);
        assertEquals(1, cantidadWatchers());
    }

    // D. Stop oficial: removeWatcher -> LocationUpdates removidos,
    // foreground detenido, stopSelf ejecutado, el Service termina
    // correctamente.
    @Test
    public void stopOficial_removeWatcherDetieneTodoCorrectamente() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);
        String id = llamada.getCallbackId();

        localBinder.removeWatcher(id);

        assertEquals(0, cantidadWatchers());
        verify(clienteMock).removeLocationUpdates(any(PendingIntent.class));
        assertTrue("debe detener el foreground al quedar sin watchers",
                Shadows.shadowOf(service).isForegroundStopped());
        assertTrue("debe autodetenerse (stopSelf) al quedar sin watchers",
                Shadows.shadowOf(service).isStoppedBySelf());
    }

    // E. onStartCommand: devuelve START_NOT_STICKY, no crea watcher
    // automaticamente (el unico camino para crear un watcher sigue siendo
    // addWatcher(), nunca invocado desde aca).
    @Test
    public void onStartCommand_devuelveStartNotStickyYNoCreaWatcher() throws Exception {
        int resultado = service.onStartCommand(new Intent(), 0, 1);

        assertEquals(Service.START_NOT_STICKY, resultado);
        assertEquals(0, cantidadWatchers());
    }

    // FASE 4.1 -- getEstadoGrabacionNativa() (ver
    // LocalBinder.obtenerEstadoGrabacion() en el patch). Pruebas A-D del
    // diseño aprobado: confirman que `activa` se determina exclusivamente
    // por watchers.isEmpty(), nunca por sesionNativaActiva/watcherIdActivo
    // (que pueden quedar "stale" tras removeWatcher(), ver auditoria).

    // A. Sin ningun watcher: activa=false, ids null.
    @Test
    public void estadoGrabacion_sinWatchers_activaFalseSinIds() throws Exception {
        BackgroundGeolocationService.EstadoGrabacionNativa estado = localBinder.obtenerEstadoGrabacion();

        assertFalse(estado.activa);
        assertEquals(null, estado.nativeSessionId);
        assertEquals(null, estado.watcherId);
    }

    // B. Con un watcher activo: activa=true, nativeSessionId/watcherId
    // coinciden exactamente con los campos reales de la sesion/watcher
    // creados por addWatcher().
    @Test
    public void estadoGrabacion_conWatcherActivo_activaTrueConIdsCorrectos() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);

        BackgroundGeolocationService.EstadoGrabacionNativa estado = localBinder.obtenerEstadoGrabacion();

        assertTrue(estado.activa);
        assertEquals(leerCampoPrivado("sesionNativaActiva"), estado.nativeSessionId);
        assertEquals(leerCampoPrivado("watcherIdActivo"), estado.watcherId);
        assertEquals(llamada.getCallbackId(), estado.watcherId);
    }

    // C. addWatcher -> removeWatcher (sin unbind): activa vuelve a false
    // aunque sesionNativaActiva/watcherIdActivo queden "stale" (no se
    // limpian en removeWatcher(), ver auditoria) -- confirma que
    // watchers.isEmpty() es la unica señal real, nunca esos campos.
    @Test
    public void estadoGrabacion_despuesDeRemoveWatcherSinUnbind_activaFalseAunqueCamposQuedenStale() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);
        String id = llamada.getCallbackId();

        localBinder.removeWatcher(id);

        assertNotNull("sesionNativaActiva NO se limpia en removeWatcher() -- queda stale a proposito",
                leerCampoPrivado("sesionNativaActiva"));

        BackgroundGeolocationService.EstadoGrabacionNativa estado = localBinder.obtenerEstadoGrabacion();
        assertFalse("activa debe ser false pese a que sesionNativaActiva sigue con un valor no-null",
                estado.activa);
        assertEquals(null, estado.nativeSessionId);
        assertEquals(null, estado.watcherId);
    }

    // D. Rebind: una nueva conexion (misma instancia de Service/Binder, tal
    // como ocurre en un rebind real) sigue viendo el watcher activo
    // existente sin necesitar recrear nada.
    @Test
    public void estadoGrabacion_trasRebind_sigueViendoElWatcherActivoExistente() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);
        service.onUnbind(new Intent());

        IBinder binderRebind = service.onBind(new Intent());
        BackgroundGeolocationService.LocalBinder localBinderRebind = (BackgroundGeolocationService.LocalBinder) binderRebind;

        BackgroundGeolocationService.EstadoGrabacionNativa estado = localBinderRebind.obtenerEstadoGrabacion();
        assertTrue("el watcher creado antes del rebind debe seguir activo", estado.activa);
        assertEquals(llamada.getCallbackId(), estado.watcherId);
    }

    // FASE 4 -- cierre nativo determinista (marcador posteado al mismo
    // Handler/Looper "UbicacionGPS" que ya usa el receiver, ver
    // cerrarSesionYObtenerFrontera en el patch). Usa
    // Shadows.shadowOf(looper).pause()/idle() para controlar exactamente
    // cuándo corre cada Runnable encolado -- nunca sleep, nunca polling.

    // K. Marcador de Handler: N inserts ya encolados en el Looper ANTES del
    // marcador de cierre -> la frontera (MAX(id)/COUNT) incluye EXACTAMENTE
    // esos N, sin importar que el marcador se poste inmediatamente después
    // (mientras el Looper siga pausado, nada corre todavía).
    @Test
    public void marcadorHandler_fronteraIncluyeExactamenteLoEncoladoAntes() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));

        Handler handler = (Handler) leerCampoPrivado("handlerUbicacion");
        assertNotNull("addWatcher() debe haber creado el Handler de UbicacionGPS", handler);
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");
        assertNotNull(sesionId);

        ShadowLooper shadowLooper = Shadows.shadowOf(handler.getLooper());
        shadowLooper.pause();

        int n = 5;
        for (int i = 0; i < n; i++) {
            final long timestamp = 1000 + i;
            handler.post(() -> SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                    .registrarFix(sesionId, 0, 0, timestamp, null, null, null));
        }

        AtomicLong fronteraFinalRef = new AtomicLong(-1);
        AtomicLong fronteraCountRef = new AtomicLong(-1);
        localBinder.cerrarSesionYObtenerFrontera(sesionId, (fronteraFinal, fronteraCount) -> {
            fronteraFinalRef.set(fronteraFinal);
            fronteraCountRef.set(fronteraCount);
        });

        // Nada corrió todavía (Looper pausado) -- recién acá se drena TODO
        // en orden FIFO: los N inserts primero (se postearon antes), el
        // marcador al final.
        assertEquals(-1, fronteraFinalRef.get());
        shadowLooper.idle();

        assertEquals(n, fronteraCountRef.get());
        long ultimoIdReal = SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                .getUltimoFixId(sesionId);
        assertEquals(ultimoIdReal, fronteraFinalRef.get());
    }

    // L. Straggler posterior: un fix insertado DESPUÉS del marcador (mismo
    // Handler, encolado después) tiene nativeFixId > fronteraFinal y queda
    // fuera del rango oficial -- sin ninguna lógica de rechazo, el propio
    // AUTOINCREMENT lo excluye. No se pierde ni se borra: sigue persistido.
    @Test
    public void stragglerPosteriorAlMarcador_quedaFueraDeLaFrontera() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));

        Handler handler = (Handler) leerCampoPrivado("handlerUbicacion");
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");
        ShadowLooper shadowLooper = Shadows.shadowOf(handler.getLooper());
        shadowLooper.pause();

        handler.post(() -> SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                .registrarFix(sesionId, 0, 0, 1000, null, null, null));

        AtomicLong fronteraFinalRef = new AtomicLong(-1);
        localBinder.cerrarSesionYObtenerFrontera(sesionId, (fronteraFinal, fronteraCount) -> fronteraFinalRef.set(fronteraFinal));

        // Encolado DESPUÉS del marcador -- el straggler.
        handler.post(() -> SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                .registrarFix(sesionId, 1, 1, 2000, null, null, null));

        shadowLooper.idle();

        long fronteraFinal = fronteraFinalRef.get();
        List<SesionGrabacionNativa.FixConId> todos = SesionGrabacionNativa
                .obtener(ApplicationProvider.getApplicationContext()).getFixes(sesionId, 0, 100);
        assertEquals("ambos fixes (previo y straggler) deben seguir persistidos, nunca se pierden/borran", 2, todos.size());
        long idStraggler = todos.get(1).id;
        assertTrue("el straggler debe tener nativeFixId > fronteraFinal", idStraggler > fronteraFinal);
    }

    // -----------------------------------------------------------------
    // FASE 4.2A -- reattach seguro del watcher existente (Activity/Bridge
    // recreados, Service+watcher nativo sobreviven). Pruebas A-J, L, M del
    // diseño aprobado (gate de Fase 4.2 resuelto: keepAlive/savedCalls
    // auditados contra el codigo real de Capacitor -- ver informe
    // entregado). K (round-trip completo con un Bridge real nuevo,
    // savedCalls vacio -> reattach -> savedCalls con la call nueva) NO se
    // prueba dinamicamente aca: requeriria un `Bridge` real (WebView
    // incluido) bajo Robolectric, fuera de lo que este harness (que
    // inyecta `service`/`servicioMock` por reflection, sin bindService()
    // real) puede ejercitar sin una reestructuracion mayor. Se resuelve
    // por inspeccion estructural (ver informe): Bridge.callPluginMethod()
    // guarda la call en el Bridge ACTUAL tras plugin.invoke() cuando
    // isKeptAlive()==true (Bridge.java:843-845), y
    // ServiceReceiver.onReceive() de este archivo busca
    // getBridge().getSavedCall(id) en ESE MISMO Bridge (linea 350) -- el
    // mecanismo es el mismo, ya probado, que usa addWatcher() en
    // produccion hoy; reattacharWatcher() no introduce ningun camino
    // nuevo de guardado/busqueda, solo cambia CUAL callbackId llega en el
    // extra "id" de los broadcasts futuros (ver prueba J, abajo).
    // -----------------------------------------------------------------

    // A. 1 watcher activo -> reattach -> watchers sigue en 1.
    @Test
    public void reattach_conWatcherActivo_watchersSigueEnUno() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionId, "nuevo-callback-id");

        assertTrue("el reattach debe tener exito con la sesion correcta y exactamente 1 watcher", resultado.ok);
        assertEquals(1, cantidadWatchers());
    }

    // B. reattach -> requestLocationUpdates() sigue con exactamente la
    // misma cantidad de invocaciones que ya tenia -- ninguna solicitud
    // nueva.
    @Test
    public void reattach_noVuelveALlamarRequestLocationUpdates() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");
        verify(clienteMock, times(1)).requestLocationUpdates(any(LocationRequest.class), any(PendingIntent.class));

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionId, "nuevo-callback-id");

        assertTrue(resultado.ok);
        verify(clienteMock, times(1)).requestLocationUpdates(any(LocationRequest.class), any(PendingIntent.class));
    }

    // C. reattach -> no crea una sesion SQLite nueva.
    @Test
    public void reattach_noCreaSesionSqliteNueva() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");
        int pendientesAntes = SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                .getSesionesPendientes().size();

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionId, "nuevo-callback-id");

        assertTrue(resultado.ok);
        assertEquals("la sesion nativa activa (por id) no debe cambiar", sesionId, resultado.nativeSessionId);
        int pendientesDespues = SesionGrabacionNativa.obtener(ApplicationProvider.getApplicationContext())
                .getSesionesPendientes().size();
        assertEquals("no debe aparecer ninguna sesion pendiente nueva", pendientesAntes, pendientesDespues);
    }

    // D. nativeSessionId incorrecta -> falla explicitamente, watcher
    // original intacto (ni watcherIdActivo ni el Watcher real se tocan).
    @Test
    public void reattach_conSesionIncorrecta_fallaYWatcherOriginalIntacto() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);
        String idOriginal = llamada.getCallbackId();

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback("sesion-que-no-existe", "nuevo-callback-id");

        assertFalse(resultado.ok);
        assertNotNull(resultado.motivo);
        assertEquals(1, cantidadWatchers());
        assertEquals("watcherIdActivo no debe cambiar tras un reattach fallido",
                idOriginal, leerCampoPrivado("watcherIdActivo"));
        Object watcherReal = obtenerUnicoWatcherReflexion();
        assertNotNull(watcherReal);
        assertEquals("el Watcher real no debe mutarse tras un reattach fallido",
                idOriginal, leerCampoIdDeWatcher(watcherReal));
    }

    // E. 0 watchers -> falla.
    @Test
    public void reattach_sinWatchers_falla() throws Exception {
        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback("cualquier-sesion", "nuevo-callback-id");

        assertFalse(resultado.ok);
        assertNotNull(resultado.motivo);
    }

    // F. mas de 1 watcher (construible porque addWatcher() no deduplica
    // hoy, documentado desde Fase 1) -> falla, NO reattach masivo.
    @Test
    public void reattach_conMasDeUnWatcher_falla() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba 1"));
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba 2"));
        assertEquals(2, cantidadWatchers());
        String sesionActivaTrasSegundo = (String) leerCampoPrivado("sesionNativaActiva");

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionActivaTrasSegundo, "nuevo-callback-id");

        assertFalse("con mas de 1 watcher el reattach debe fallar, nunca reattachar 'todos'", resultado.ok);
        assertEquals(2, cantidadWatchers());
        for (Object w : obtenerTodosLosWatchersReflexion()) {
            assertFalse("ningun watcher.id debe ser el nuevo callbackId propuesto",
                    "nuevo-callback-id".equals(leerCampoIdDeWatcher(w)));
        }
    }

    // G. reattach valido -> watcherIdActivo cambia al nuevo callbackId.
    @Test
    public void reattach_valido_watcherIdActivoCambia() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");

        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionId, "nuevo-callback-id");

        assertTrue(resultado.ok);
        assertEquals("nuevo-callback-id", leerCampoPrivado("watcherIdActivo"));
        assertEquals("nuevo-callback-id", resultado.watcherId);
        assertEquals(sesionId, resultado.nativeSessionId);
    }

    // H. tras el reattach, el id viejo deja de ser un identificador
    // activo -- removeWatcher(idViejo) ya no encuentra nada (no-op).
    @Test
    public void reattach_idViejoDejaDeSerActivo() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        PluginCall llamada = crearLlamadaAddWatcher("mensaje de prueba");
        plugin.addWatcher(llamada);
        String idViejo = llamada.getCallbackId();
        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback((String) leerCampoPrivado("sesionNativaActiva"), "nuevo-callback-id");
        assertTrue(resultado.ok);

        localBinder.removeWatcher(idViejo);

        assertEquals("removeWatcher con el id viejo no debe encontrar nada tras el reattach", 1, cantidadWatchers());
    }

    // I. removeWatcher(nuevoWatcherId) localiza y elimina exactamente el
    // watcher reattachado.
    @Test
    public void reattach_luegoRemoveWatcherConNuevoId_dejaWatchersEnCero() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback((String) leerCampoPrivado("sesionNativaActiva"), "nuevo-callback-id");
        assertTrue(resultado.ok);

        localBinder.removeWatcher("nuevo-callback-id");

        assertEquals(0, cantidadWatchers());
    }

    // J. broadcast posterior al reattach lleva el nuevo callbackId como
    // extra "id". Se simula un LocationResult real llegando al receiver
    // interno (mismo mecanismo PendingIntent+BroadcastReceiver de ruta
    // 112), mockeando estaticamente LocationResult/LocationAvailability
    // (API compilada de Play Services, sin backend real bajo Robolectric)
    // -- mismo patron ya usado en este archivo para LocationServices.
    @Test
    public void reattach_broadcastPosteriorUsaNuevoCallbackId() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        String sesionId = (String) leerCampoPrivado("sesionNativaActiva");
        BackgroundGeolocationService.ResultadoReattach resultado =
                localBinder.reattacharCallback(sesionId, "nuevo-callback-id");
        assertTrue(resultado.ok);

        final Intent[] capturado = new Intent[1];
        BroadcastReceiver capturador = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                capturado[0] = intent;
            }
        };
        LocalBroadcastManager.getInstance(ApplicationProvider.getApplicationContext())
                .registerReceiver(capturador, new IntentFilter(BackgroundGeolocationService.ACTION_BROADCAST));

        BroadcastReceiver receiverInterno = (BroadcastReceiver) leerCampoPrivado("locationReceiver");
        assertNotNull("addWatcher() debe haber creado el receiver interno", receiverInterno);

        Location location = new Location("test");
        location.setLatitude(1.0);
        location.setLongitude(2.0);
        location.setTime(1000L);
        LocationResult resultMock = mock(LocationResult.class);
        when(resultMock.getLastLocation()).thenReturn(location);
        Intent intentEntrante = new Intent();

        try (MockedStatic<LocationResult> locationResultEstatico = mockStatic(LocationResult.class);
             MockedStatic<LocationAvailability> locationAvailabilityEstatico = mockStatic(LocationAvailability.class)) {
            locationResultEstatico.when(() -> LocationResult.hasResult(intentEntrante)).thenReturn(true);
            locationResultEstatico.when(() -> LocationResult.extractResult(intentEntrante)).thenReturn(resultMock);
            locationAvailabilityEstatico.when(() -> LocationAvailability.hasLocationAvailability(intentEntrante)).thenReturn(false);

            receiverInterno.onReceive(ApplicationProvider.getApplicationContext(), intentEntrante);
        }

        // LocalBroadcastManager.sendBroadcast() despacha a los receivers
        // registrados via un Runnable posteado al main looper (nunca
        // sincronicamente) -- hay que dejarlo correr explicitamente.
        Shadows.shadowOf(Looper.getMainLooper()).idle();

        assertNotNull("debe haberse emitido el ACTION_BROADCAST", capturado[0]);
        assertEquals("nuevo-callback-id", capturado[0].getStringExtra("id"));
    }

    // L. destruccion del plugin viejo (handleOnDestroy) -> su receiver
    // queda desregistrado, pero el watcher/Service siguen activos --
    // separacion explicita entre destruccion del Bridge/Plugin y
    // detencion de la grabacion nativa. El harness de este archivo
    // (crearPluginConServicioReal) inyecta `service` por reflection, sin
    // pasar por load() real (evita necesitar un Bridge/bindService real
    // bajo Robolectric) -- para probar el bookkeeping de
    // handleOnDestroy() sin duplicar toda la maquinaria de load(), se
    // replica aca EXACTAMENTE lo que load() hace con el receiver (las
    // mismas dos lineas: registrar + marcar receiverRegistrado=true), via
    // reflection sobre los mismos campos privados que load() ya usa.
    @Test
    public void handleOnDestroy_desregistraReceiverPeroNoTocaWatcherActivo() throws Exception {
        BackgroundGeolocationDePrueba plugin = crearPluginConServicioReal();
        plugin.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        assertEquals(1, cantidadWatchers());

        final int[] contadorBroadcastsRecibidos = {0};
        BroadcastReceiver receiverDePrueba = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                contadorBroadcastsRecibidos[0]++;
            }
        };
        LocalBroadcastManager.getInstance(ApplicationProvider.getApplicationContext())
                .registerReceiver(receiverDePrueba, new IntentFilter(BackgroundGeolocationService.ACTION_BROADCAST));
        fijarCampoPrivadoDePlugin(plugin, "serviceReceiver", receiverDePrueba);
        fijarCampoPrivadoDePlugin(plugin, "receiverRegistrado", true);

        plugin.handleOnDestroy();

        assertEquals("receiverRegistrado debe quedar en false tras handleOnDestroy()",
                Boolean.FALSE, leerCampoPrivadoDePlugin(plugin, "receiverRegistrado"));
        assertEquals("el watcher/Service deben seguir activos -- handleOnDestroy() no debe tocarlos "
                        + "mientras haya un watcher activo",
                1, cantidadWatchers());
        assertFalse("el Service no debe autodetenerse mientras el watcher sigue activo",
                Shadows.shadowOf(service).isStoppedBySelf());

        // Confirma FUNCIONALMENTE que el receiver quedo desregistrado (no
        // solo que el flag interno cambio): LocalBroadcastManager.
        // unregisterReceiver() es tolerante por si sola (no lanza excepcion
        // ante un receiver no registrado, ver comentario en
        // handleOnDestroy()) -- la prueba real es que un broadcast
        // posterior YA NO le llega.
        LocalBroadcastManager.getInstance(ApplicationProvider.getApplicationContext())
                .sendBroadcast(new Intent(BackgroundGeolocationService.ACTION_BROADCAST));
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        assertEquals("un broadcast posterior a handleOnDestroy() no debe llegar al receiver ya desregistrado",
                0, contadorBroadcastsRecibidos[0]);
    }

    // M. un plugin/Bridge nuevo, simplemente al "adjuntarse" al Service ya
    // existente (mismo LocalBinder -- lo que ocurre en un rebind real, ver
    // Fase 2), NO duplica el watcher por si solo: nada en el binding en si
    // invoca addWatcher(). El unico camino que crea un watcher sigue
    // siendo una llamada JS explicita a addWatcher()/reattacharWatcher().
    @Test
    public void nuevoPluginAdjuntadoAlServiceExistente_noDuplicaWatcherPorSiSolo() throws Exception {
        BackgroundGeolocationDePrueba pluginA = crearPluginConServicioReal();
        pluginA.addWatcher(crearLlamadaAddWatcher("mensaje de prueba"));
        assertEquals(1, cantidadWatchers());

        // Simula un Bridge/Activity nueva que se conecta al MISMO Service
        // ya en marcha (mismo LocalBinder -- Fase 2, Started+Bound), sin
        // llamar todavia a ningun metodo de grabacion.
        BackgroundGeolocationDePrueba pluginB = crearPluginConServicioReal();

        assertEquals("el mero binding de un plugin nuevo no debe alterar la cantidad de watchers",
                1, cantidadWatchers());
        assertNotNull(pluginB);
    }
}
