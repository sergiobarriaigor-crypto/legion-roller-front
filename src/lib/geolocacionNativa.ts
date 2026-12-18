import { Capacitor, registerPlugin } from "@capacitor/core";
import type { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation";
import { PushNotifications } from "@capacitor/push-notifications";
import { Geolocation } from "@capacitor/geolocation";

// El paquete no exporta un objeto JS armado (solo tipos + código nativo
// Android/iOS) -- se registra a mano como indica su propia documentación.
// Se hace en el módulo (no dentro de la función) para no repetir el
// registro en cada llamado a iniciarSeguimientoUbicacion.
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");

// Envuelve el seguimiento de ubicación para que funcione igual en la web
// (PWA, navegador normal) y en la app nativa empaquetada con Capacitor:
// - Web: sigue usando navigator.geolocation.watchPosition tal cual como
//   siempre -- ningún cambio de comportamiento para los usuarios actuales.
// - App nativa: usa @capacitor-community/background-geolocation, que sigue
//   entregando posiciones aunque la pantalla esté bloqueada (mediante un
//   servicio en primer plano con notificación persistente), resolviendo la
//   limitación conocida de la versión web.
// DIAGNÓSTICO TEMPORAL (auditoría GPS V2) -- time/speed/simulated se agregan
// acá para que grabacionGps.ts pueda loguearlos, SIN cambiar en nada la
// aceptación/guardado de puntos todavía (eso sigue usando solo lat/lon/
// accuracy, exactamente como hoy). `time` es la hora REAL en que el fix se
// produjo (epoch ms) -- antes se descartaba acá mismo y grabacionGps.ts
// sellaba Date.now() en su lugar. `speed` es la velocidad que calcula el
// propio chip GPS (m/s), no la nuestra por distancia/tiempo. `simulated`
// (solo tiene sentido en nativo -- BackgroundGeolocation.Location.simulated)
// es null en los caminos que no lo exponen (web, obtenerPosicionActual),
// nunca se inventa un valor.
// FASE 4 -- nativeFixId/nativeSessionId: identidad real del fix en
// SesionGrabacionNativa (id AUTOINCREMENT de fix_gps + sesion_id), usada
// para deduplicacion entre entrega en vivo y reconciliacion (ver
// reconciliacionGps.ts). null en cualquier camino que no tenga esa
// identidad: web, obtenerPosicionActual (one-shot, no pasa por
// registrarFix), o si el INSERT SQLite nativo fallo -- nunca se inventa un
// valor. Opcionales (no solo nullable) a propósito: FixCrudoV2 (GPS V2,
// gpsV2/tipos.ts) es estructuralmente compatible con PosicionSimple desde
// antes de Fase 4 (mismos lat/lon/accuracy/time/speed/simulated) y
// gpsV2/pruebas.manual.ts construye fixes crudos sin estos dos campos --
// si fueran obligatorios, ese archivo (GPS V2, fuera de alcance de esta
// fase) dejaría de compilar. Todo caller real (geolocacionNativa.ts) los
// asigna siempre explícitamente de todas formas.
export interface PosicionSimple {
  lat: number;
  lon: number;
  accuracy: number;
  time: number | null;
  speed: number | null;
  simulated: boolean | null;
  nativeFixId?: number | null;
  nativeSessionId?: string | null;
}

export type DetenerSeguimiento = () => void;

// Mismo mensaje que ve el usuario en la notificación persistente de Android
// mientras el seguimiento está activo (obligatorio para el servicio en
// primer plano) -- se explica qué está pasando en vez de un texto genérico.
const TITULO_NOTIFICACION = "Legión Roller";
const MENSAJE_NOTIFICACION = "Registrando tu ubicación mientras patinás";

// FASE 4.1 -- metadatos minimos de la sesion nativa (ver SesionGrabacionNativa
// .iniciarSesion), pasados unicamente para poder reconstruir `grabacionActiva`
// tras un crash/reapertura. Opcional: si se omite, la sesion nativa queda con
// modo/mapeado = NULL (comportamiento identico al de antes de Fase 4.1).
export interface MetadatosSesionGrabacion {
  modo?: string;
  mapeado?: boolean;
}

export function iniciarSeguimientoUbicacion(
  onPosicion: (p: PosicionSimple) => void,
  onError: () => void,
  metadatosSesion?: MetadatosSesionGrabacion,
): DetenerSeguimiento {
  if (Capacitor.isNativePlatform()) {
    let idObservador: string | null = null;
    let cancelado = false;

    (async () => {
      // Android 13+ exige el permiso POST_NOTIFICATIONS aparte del de
      // ubicación para poder MOSTRAR la notificación persistente del
      // servicio en primer plano -- el plugin de background-geolocation la
      // declara en su manifiesto pero no la pide en tiempo de ejecución (es
      // responsabilidad de la app). Sin este pedido, el GPS en segundo
      // plano sigue funcionando pero la notificación queda invisible sin
      // ningún aviso de por qué (confirmado: ACCESS_FINE_LOCATION
      // concedido, POST_NOTIFICATIONS no). Se pide acá para no depender de
      // que el usuario haya tocado antes la campana de push.
      try {
        await PushNotifications.requestPermissions();
      } catch {
        // Si falla, no bloquea el seguimiento -- en el peor caso la
        // notificación no se ve pero el GPS sigue andando igual.
      }

      try {
        const id = await BackgroundGeolocation.addWatcher(
          {
            backgroundTitle: TITULO_NOTIFICACION,
            backgroundMessage: MENSAJE_NOTIFICACION,
            requestPermissions: true,
            distanceFilter: 0,
            modo: metadatosSesion?.modo,
            mapeado: metadatosSesion?.mapeado,
          },
          (posicion, error) => {
            if (error) {
              onError();
              return;
            }
            if (posicion) {
              onPosicion({
                lat: posicion.latitude,
                lon: posicion.longitude,
                accuracy: posicion.accuracy,
                time: posicion.time,
                speed: posicion.speed,
                simulated: posicion.simulated,
                nativeFixId: posicion.nativeFixId,
                nativeSessionId: posicion.nativeSessionId,
              });
            }
          },
        );
        if (cancelado) {
          BackgroundGeolocation.removeWatcher({ id });
        } else {
          idObservador = id;
        }
      } catch {
        onError();
      }
    })();

    return () => {
      cancelado = true;
      if (idObservador) BackgroundGeolocation.removeWatcher({ id: idObservador });
    };
  }

  if (!navigator.geolocation) {
    onError();
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onPosicion({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? 0,
        time: pos.timestamp,
        speed: pos.coords.speed,
        // La Geolocation API del navegador no expone ningún equivalente a
        // "simulated"/mock provider -- null, no se inventa.
        simulated: null,
        // FASE 4 -- sin persistencia nativa en la rama web, no hay
        // identidad de reconciliacion posible.
        nativeFixId: null,
        nativeSessionId: null,
      });
    },
    () => onError(),
    { enableHighAccuracy: true, maximumAge: 5000 },
  );

  return () => navigator.geolocation.clearWatch(watchId);
}

// Posición puntual (no seguimiento continuo), usada al entrar al Mapa para
// centrar la cámara y al validar cercanía a una rodada antes de activar
// "Estoy en Ruta". En la app nativa, `navigator.geolocation.getCurrentPosition`
// depende del prompt de permisos propio del WebView (`onGeolocationPermissionsShowPrompt`),
// que en la práctica resultó poco confiable ahí -- se quedaba pidiendo la
// ubicación sin resolver nunca ni éxito ni error, ignorando el `timeout`.
// @capacitor/geolocation usa el proveedor de ubicación nativo de Android
// directo (ya estaba instalado como dependencia de background-geolocation
// pero sin usarse), evitando ese puente. En la web sigue exactamente igual
// que antes.
export async function obtenerPosicionActual(opciones?: {
  enableHighAccuracy?: boolean;
  timeout?: number;
}): Promise<PosicionSimple> {
  const enableHighAccuracy = opciones?.enableHighAccuracy ?? false;
  const timeout = opciones?.timeout ?? 10000;

  if (Capacitor.isNativePlatform()) {
    const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy, timeout });
    // @capacitor/geolocation no expone "simulated" (eso es propio de
    // BackgroundGeolocation.Location) -- null, no se inventa.
    return {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? 0,
      time: pos.timestamp,
      speed: pos.coords.speed,
      simulated: null,
      // FASE 4 -- one-shot, nunca pasa por registrarFix/SesionGrabacionNativa.
      nativeFixId: null,
      nativeSessionId: null,
    };
  }

  if (!navigator.geolocation) {
    throw new Error("Geolocalización no soportada");
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 0,
          time: pos.timestamp,
          speed: pos.coords.speed,
          simulated: null,
          nativeFixId: null,
          nativeSessionId: null,
        }),
      (err) => reject(err),
      { enableHighAccuracy, timeout },
    );
  });
}

// FASE 4 -- cierre nativo determinista de una sesion de grabacion (ver
// BackgroundGeolocation.cerrarSesionYObtenerFrontera en el patch, y
// reconciliacionGps.ts, unico consumidor real). Solo tiene sentido en
// nativo -- no-op logico en web (no hay SesionGrabacionNativa ahi); se
// devuelve una frontera vacia en vez de lanzar, para que el flujo de stop
// de reconciliacionGps.ts no necesite ramificar por plataforma.
export async function cerrarSesionNativaYObtenerFrontera(
  sesionId: string,
): Promise<{ fronteraFinal: number; fronteraCount: number }> {
  if (!Capacitor.isNativePlatform()) {
    return { fronteraFinal: -1, fronteraCount: 0 };
  }
  return BackgroundGeolocation.cerrarSesionYObtenerFrontera({ sesionId });
}

// FASE 4.1 -- lectura pura (no crea watchers, no toca GPS/SQLite) del estado
// de grabacion nativo actual, usada por la clasificacion de sesiones
// recuperables (reconciliacionGps.ts). No-op logico en web (no hay
// LocalBinder/watchers ahi): activa=false, sin ids -- mismo patron que
// cerrarSesionNativaYObtenerFrontera de arriba, para no ramificar por
// plataforma en el llamador.
export async function obtenerEstadoGrabacionNativa(): Promise<{
  activa: boolean;
  nativeSessionId: string | null;
  watcherId: string | null;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { activa: false, nativeSessionId: null, watcherId: null };
  }
  return BackgroundGeolocation.getEstadoGrabacionNativa();
}

// FASE 4.2A -- reattach seguro de un watcher nativo YA EXISTENTE (ver
// BackgroundGeolocation.reattacharWatcher() en el patch). Mismo patrón que
// iniciarSeguimientoUbicacion(), pero NUNCA crea un watcher nuevo -- si el
// nativeSessionId no coincide exactamente con la sesión nativa activa (o no
// hay exactamente un watcher), el reattach falla y onError() se dispara vía
// el mismo callback (primer valor con `error` seteado, nunca vía rechazo de
// la promesa -- ver auditoría en el patch: RETURN_CALLBACK no expone el
// resultado nativo a través de la promesa inicial). NO conectado a
// grabacionGps.ts/MapaView.tsx todavía -- eso es trabajo de una ronda
// posterior, no autorizada aún.
export function reattacharSeguimientoUbicacion(
  nativeSessionId: string,
  onPosicion: (p: PosicionSimple) => void,
  onError: () => void,
): DetenerSeguimiento {
  if (!Capacitor.isNativePlatform()) {
    onError();
    return () => {};
  }

  let idObservador: string | null = null;
  let cancelado = false;

  (async () => {
    try {
      const id = await BackgroundGeolocation.reattacharWatcher(
        { nativeSessionId },
        (posicion, error) => {
          if (error) {
            onError();
            return;
          }
          if (posicion) {
            onPosicion({
              lat: posicion.latitude,
              lon: posicion.longitude,
              accuracy: posicion.accuracy,
              time: posicion.time,
              speed: posicion.speed,
              simulated: posicion.simulated,
              nativeFixId: posicion.nativeFixId,
              nativeSessionId: posicion.nativeSessionId,
            });
          }
        },
      );
      if (cancelado) {
        BackgroundGeolocation.removeWatcher({ id });
      } else {
        idObservador = id;
      }
    } catch {
      onError();
    }
  })();

  return () => {
    cancelado = true;
    if (idObservador) BackgroundGeolocation.removeWatcher({ id: idObservador });
  };
}

// FASE 4.2B -- variante AWAITABLE de reattacharSeguimientoUbicacion(): la
// orquestación de recuperación (grabacionGps.ts) necesita saber, de forma
// determinista, si el reattach nativo tuvo éxito o no ANTES de decidir si
// reconstruye grabacionActiva/arranca el replay SQLite o si aborta sin
// tocar nada -- la variante de arriba es deliberadamente "fire and forget"
// (igual que iniciarSeguimientoUbicacion), sin señal awaitable de
// éxito/fallo. Envuelve EXACTAMENTE el mismo BackgroundGeolocation.
// reattacharWatcher() -- no agrega ningún mecanismo nativo nuevo, solo
// cambia cómo se comunica el resultado al caller JS. Resuelve/rechaza según
// el PRIMER resultado que llegue por el callback (éxito = primer resultado
// sin error; fallo = trae `error`, lo que ocurre siempre que las
// precondiciones nativas del reattach no se cumplieron -- ver
// ResultadoReattach, BackgroundGeolocationService.java, Fase 4.2A). A
// partir de ahí, cada fix subsiguiente se entrega a onPosicion
// normalmente, igual que la variante no-awaitable.
export function reattacharSeguimientoUbicacionAwaitable(
  nativeSessionId: string,
  onPosicion: (p: PosicionSimple) => void,
): Promise<DetenerSeguimiento> {
  if (!Capacitor.isNativePlatform()) {
    return Promise.reject(new Error("reattach solo aplica en plataforma nativa"));
  }

  return new Promise((resolve, reject) => {
    let idObservador: string | null = null;
    let cancelado = false;
    let resuelto = false;

    const detener: DetenerSeguimiento = () => {
      cancelado = true;
      if (idObservador) BackgroundGeolocation.removeWatcher({ id: idObservador });
    };

    BackgroundGeolocation.reattacharWatcher({ nativeSessionId }, (posicion, error) => {
      if (!resuelto) {
        resuelto = true;
        if (error) {
          reject(error);
          return;
        }
        resolve(detener);
      }
      if (error) return; // ya rechazado en el primer resultado -- nunca dos veces
      if (posicion) {
        onPosicion({
          lat: posicion.latitude,
          lon: posicion.longitude,
          accuracy: posicion.accuracy,
          time: posicion.time,
          speed: posicion.speed,
          simulated: posicion.simulated,
          nativeFixId: posicion.nativeFixId,
          nativeSessionId: posicion.nativeSessionId,
        });
      }
    })
      .then((id) => {
        if (cancelado) {
          BackgroundGeolocation.removeWatcher({ id });
        } else {
          idObservador = id;
        }
      })
      .catch((err) => {
        if (!resuelto) {
          resuelto = true;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
  });
}
