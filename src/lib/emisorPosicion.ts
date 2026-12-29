// Manda la posición propia a los demás mientras se graba una ruta. Vive fuera
// de la pantalla del mapa para que no se corte al cambiar de sección. Solo lee
// las posiciones del grabador: no cambia lo que se captura ni lo que se guarda.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { API_URL, apiPost } from "./api";
import { guardandoRecorrido } from "./finRecorrido";
import { distanciaHaversineKm } from "./geo";
import type { PosicionSimple } from "./geolocacionNativa";
import { obtenerGrabacionActiva, suscribirPosicion } from "./grabacionGps";
import { suscribirseASegundoPlano } from "./segundoPlano";

const RUTA = "/mapa/patinando";
// En movimiento: cada 3 s como mínimo y si avanzó unos 10 m.
const MS_ENTRE_ENVIOS = 3000;
const KM_ENTRE_ENVIOS = 0.01;
// Sin moverse: igual avisa cada 20 s, para no desaparecer del mapa.
const MS_SIN_MOVERSE = 20_000;
// Un envío colgado deja de bloquear a los siguientes pasado este tiempo.
const MS_ENVIO_COLGADO = 12_000;

// Por ahora solo administradores, para probarlo en un celular real.
export const emiteEnTodaLaApp = (rol: string | undefined) => rol === "admin";

type Punto = { lat: number; lon: number };

async function enviar(cuerpo: Punto & { modo: string }, token: string, porAndroid: boolean): Promise<void> {
  // En segundo plano el celular frena los envíos de la parte web.
  if (porAndroid && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("CapacitorHttp")) {
    await CapacitorHttp.post({
      // Android exige "https:"; la dirección publicada empieza en "//" y solo
      // el navegador la completa solo.
      url: new URL(`${API_URL}${RUTA}`, globalThis.location?.href).toString(),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      data: cuerpo,
      connectTimeout: 10_000,
      readTimeout: 10_000,
    });
    return;
  }
  await apiPost(RUTA, cuerpo, token);
}

export function emitirPosicion(token: string, conPantallaApagada: boolean): () => void {
  let grabacion: number | null = null;
  let ultima: Punto | null = null;
  let horaUltima = 0;
  let enviada: Punto | null = null;
  let enviadaEn = 0;
  let enCurso = 0;
  let oculta = false;

  function intentar() {
    const actual = obtenerGrabacionActiva();
    // Al terminar la ruta no se manda nada más: volvería a aparecer en el mapa.
    if (!actual || !ultima || guardandoRecorrido()) return;
    const ahora = Date.now();
    if (enCurso && ahora - enCurso < MS_ENVIO_COLGADO) return;
    const espera = ahora - enviadaEn;
    const km = enviada
      ? distanciaHaversineKm({ ...enviada, timestamp: 0 }, { ...ultima, timestamp: 0 })
      : Infinity;
    if (!(espera >= MS_ENTRE_ENVIOS && km >= KM_ENTRE_ENVIOS) && espera < MS_SIN_MOVERSE) return;

    enviada = ultima;
    enviadaEn = ahora;
    enCurso = ahora;
    enviar({ ...ultima, modo: actual.modo }, token, conPantallaApagada && oculta)
      .catch(() => {})
      .finally(() => {
        if (enCurso === ahora) enCurso = 0;
      });
  }

  function alRecibir(pos: PosicionSimple) {
    const inicio = obtenerGrabacionActiva()?.inicioGrabacion ?? null;
    if (inicio !== grabacion) {
      grabacion = inicio;
      ultima = enviada = null;
      horaUltima = enviadaEn = 0;
    }
    // Una lectura atrasada no puede devolver el avatar hacia atrás.
    if (pos.time !== null && pos.time < horaUltima) return;
    horaUltima = pos.time ?? horaUltima;
    ultima = { lat: pos.lat, lon: pos.lon };
    intentar();
  }

  const dejarDeLeer = suscribirPosicion(alRecibir);
  const dejarDeMirar = suscribirseASegundoPlano((enFondo) => {
    oculta = enFondo;
  });
  const reloj = setInterval(intentar, MS_SIN_MOVERSE);
  return () => {
    dejarDeLeer();
    dejarDeMirar();
    clearInterval(reloj);
  };
}