import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { apiPost, apiDelete } from "./api";

// Plugin local de la app Android (AvisosNativosPlugin.java): solo existe en la
// versión de la app que arma ella misma los avisos (foto, cuadro de color,
// agrupado). Las versiones anteriores no lo tienen y responden que no está
// implementado: ahí el servidor sigue mandando el aviso de siempre.
interface AvisosNativosPlugin {
  estado(): Promise<{ version: number }>;
}
const AvisosNativos = registerPlugin<AvisosNativosPlugin>("AvisosNativos");

async function appArmaAvisos(): Promise<boolean> {
  try {
    const { version } = await AvisosNativos.estado();
    return version >= 1;
  } catch {
    return false;
  }
}

// Contraparte nativa de lib/push.ts (Web Push/VAPID). En la app Android
// empaquetada con Capacitor no existe Service Worker ni PushManager -- el
// registro pasa por Firebase Cloud Messaging vía @capacitor/push-notifications,
// que entrega el token FCM del dispositivo por el evento "registration". En
// la web esto no hace nada (Capacitor.isNativePlatform() es false), sigue
// usando lib/push.ts como siempre.
const CLAVE_ULTIMO_TOKEN = "legion-roller-token-push-nativo";

// Canal de Android usado por el backend (ver CANAL_ALERTAS en
// notificaciones-push.service.ts -- debe coincidir con este id). Un canal
// nuevo (no el que crea Capacitor/FCM por defecto) porque una vez que
// Android crea un canal, su importancia ya no se puede subir por código
// en dispositivos donde ya existía -- solo el usuario puede cambiarla a
// mano. Con importance 5 (máxima) y visibility 1 (pública) la notificación
// aparece emergente (heads-up) y con el contenido visible en la pantalla
// de bloqueo, no solo en la barra de notificaciones.
const CANAL_ALERTAS = "legion_alertas";

// Un canal por categoría: son los que ve la persona en Ajustes de Android →
// Apps → Legión Roller → Notificaciones, y desde ahí puede silenciar uno sin
// perder los demás. Los ids deben coincidir con CATEGORIAS_PUSH del servidor
// (backend/src/notificaciones-push/categorias-push.ts). El canal general
// (CANAL_ALERTAS) se mantiene para los avisos sin categoría.
const CANALES_PUSH = [
  { id: CANAL_ALERTAS, name: "Alertas de Legión", description: "Avisos generales", importance: 5 },
  { id: "legion_chat", name: "Chat", description: "Mensajes directos y grupales", importance: 5 },
  { id: "legion_comunidad", name: "Comunidad", description: "Comentarios, menciones y etiquetas", importance: 4 },
  { id: "legion_agenda", name: "Agenda", description: "Rodadas y actividades", importance: 4 },
  { id: "legion_rutas", name: "Rutas y video", description: "Revisión de rutas y video 3D", importance: 4 },
  { id: "legion_impulsa", name: "Impulsa", description: "Reseñas de emprendimientos", importance: 4 },
  { id: "legion_seguridad", name: "Seguridad", description: "SOS y avisos de emergencia", importance: 5 },
  { id: "legion_admin", name: "Administración", description: "Solo para administradores", importance: 4 },
] as const;

// El canal de Administración solo se crea para administradores: al resto no
// les llega nada por ahí y no tiene sentido que lo vean en sus ajustes.
async function crearCanalAlertas(esAdmin: boolean): Promise<void> {
  for (const canal of CANALES_PUSH) {
    if (canal.id === "legion_admin" && !esAdmin) continue;
    await PushNotifications.createChannel({
      ...canal,
      visibility: 1,
      vibration: true,
      lights: true,
    });
  }
}

export function estaSuscritoNativo(): boolean {
  return Capacitor.isNativePlatform() && localStorage.getItem(CLAVE_ULTIMO_TOKEN) !== null;
}

// Oyentes del registro en curso (ver suscribirPushNativo).
let oyentesRegistro: PluginListenerHandle[] = [];

export async function suscribirPushNativo(token: string | null, esAdmin = false): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  const permiso = await PushNotifications.requestPermissions();
  console.log("[push-nativo] permiso:", permiso.receive);
  if (permiso.receive !== "granted") return false;

  await crearCanalAlertas(esAdmin);

  // Si esta función ya se llamó antes en esta misma sesión de la app (p.
  // ej. el usuario tocó la campanita más de una vez), hay que sacar los
  // oyentes viejos antes de agregar los nuevos -- si no, cada "registration"
  // futuro dispara todos los oyentes acumulados a la vez. Solo los propios:
  // removeAllListeners() también borraría el que abre el aviso al tocarlo
  // (components/AbrirAviso.tsx).
  const viejos = oyentesRegistro;
  oyentesRegistro = [];
  await Promise.all(viejos.map((oyente) => oyente.remove()));
  const recordar = (oyente: PluginListenerHandle) => {
    oyentesRegistro.push(oyente);
  };

  return new Promise((resolve) => {
    PushNotifications.addListener("registration", async (resultado) => {
      console.log("[push-nativo] token FCM recibido:", resultado.value.slice(0, 12) + "...");
      localStorage.setItem(CLAVE_ULTIMO_TOKEN, resultado.value);
      try {
        await apiPost(
          "/notificaciones-push/token-nativo",
          { token: resultado.value, avisosNativos: await appArmaAvisos() },
          token,
        );
        console.log("[push-nativo] token enviado al backend OK");
      } catch (e) {
        console.error("[push-nativo] fallo enviando token al backend:", e);
      }
      resolve(true);
    }).then(recordar);
    PushNotifications.addListener("registrationError", (error) => {
      console.error("[push-nativo] registrationError:", JSON.stringify(error));
      resolve(false);
    }).then(recordar);
    console.log("[push-nativo] llamando PushNotifications.register()");
    PushNotifications.register();
  });
}

export async function desuscribirPushNativo(token: string | null): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const ultimoToken = localStorage.getItem(CLAVE_ULTIMO_TOKEN);
  await PushNotifications.unregister();
  if (ultimoToken) {
    localStorage.removeItem(CLAVE_ULTIMO_TOKEN);
    await apiDelete(`/notificaciones-push/token-nativo?token=${encodeURIComponent(ultimoToken)}`, token);
  }
}
