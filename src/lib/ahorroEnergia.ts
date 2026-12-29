"use client";

// Ahorro de energía del celular mientras se graba una ruta. Con el ahorro
// activado y la pantalla apagada, algunos Android dejan de entregar la
// ubicación y el recorrido queda con una línea recta.
//
// Solo LEE un dato que la app instalada ya anota cada 5 s mientras graba (el
// latido, ver gpsV2/diagnosticoNativo.ts). No toca el GPS, la grabación ni sus
// filtros. En la web y en iPhone ese dato no existe: nunca se muestra nada.
import { useSyncExternalStore } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  detenerHeartbeatNativo,
  obtenerDiagnosticoNativo,
  resetDiagnosticoNativo,
} from "./gpsV2/diagnosticoNativo";
import { obtenerEstadoGrabacionNativa } from "./geolocacionNativa";
import { hayGrabacionActiva, hayRecuperacionEnCurso, obtenerGrabacionActiva } from "./grabacionGps";
import { notificarme } from "./push";
import { suscribirseASegundoPlano } from "./segundoPlano";

// Todos los que tienen cuenta; un visitante no graba rutas.
export const conAvisoAhorro = (rol: string | undefined) => rol !== undefined && rol !== "visitante";

export interface EstadoAhorro {
  activo: boolean; // el celular tiene el ahorro activado ahora
  aceptado: boolean; // en esta ruta la persona eligió «Seguir así»
  pasos: boolean; // tocó «Cómo apagarlo» en la cinta
}

const INICIAL: EstadoAhorro = { activo: false, aceptado: false, pasos: false };
let estado: EstadoAhorro = INICIAL;
const oyentes = new Set<() => void>();

function poner(cambio: Partial<EstadoAhorro>) {
  const nuevo = { ...estado, ...cambio };
  if (
    nuevo.activo === estado.activo &&
    nuevo.aceptado === estado.aceptado &&
    nuevo.pasos === estado.pasos
  )
    return;
  estado = nuevo;
  oyentes.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function useAhorroEnergia(): EstadoAhorro {
  return useSyncExternalStore(
    suscribir,
    () => estado,
    () => INICIAL,
  );
}

export const seguirConAhorro = () => poner({ aceptado: true, pasos: false });
export const verPasosAhorro = () => poner({ pasos: true });

// Más viejo que esto, el dato ya no dice cómo está el celular ahora.
const VIGENCIA_DATO_MS = 20_000;

// null = todavía no se sabe.
async function leerAhorro(): Promise<boolean | null> {
  const { snapshotsEnergia } = await obtenerDiagnosticoNativo();
  const ultimo = snapshotsEnergia?.[snapshotsEnergia.length - 1];
  if (!ultimo || Date.now() - ultimo.timestamp > VIGENCIA_DATO_MS) return null;
  return ultimo.isPowerSaveMode === true;
}

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

// --- Antes de grabar ---------------------------------------------------------
// Al abrir el mapa se deja correr el latido el tiempo justo para una lectura y
// se apaga. Así, al tocar «Patinando» ya se sabe si hay que avisar.
const ESPERA_LECTURA_MS = 5_600; // el primer latido llega a los 5 s
const VIGENCIA_PREVIA_MS = 10 * 60_000;
let previa: { valor: boolean; en: number } | null = null;
let turno = 0;
let revisando = false;

// La grabación reinicia el latido por su cuenta: desde acá, una revisión a
// medias ya no debe apagarlo. Llamar justo ANTES de iniciar la grabación.
export function cancelarRevisionPrevia() {
  turno++;
}

export async function revisarAhorroAntesDeGrabar(): Promise<void> {
  if (!Capacitor.isNativePlatform() || revisando) return;
  revisando = true;
  const mio = ++turno;
  const libre = () => mio === turno && !hayGrabacionActiva() && !hayRecuperacionEnCurso();
  try {
    for (let i = 0; i < 20 && hayRecuperacionEnCurso(); i++) await esperar(250);
    // Una sesión que siga viva en el teléfono es dueña del latido.
    const nativo = await obtenerEstadoGrabacionNativa();
    if (nativo.activa || !libre()) return;
    await resetDiagnosticoNativo();
    await esperar(ESPERA_LECTURA_MS);
    if (!libre()) return;
    const valor = await leerAhorro();
    if (valor !== null) previa = { valor, en: Date.now() };
    if (libre()) await detenerHeartbeatNativo();
  } catch {
    // Sin dato previo: se sabrá a los pocos segundos de empezar a grabar.
  } finally {
    revisando = false;
  }
}

// --- Ir a la configuración ---------------------------------------------------
// Solo la trae la app desde la versión que incluye AjustesEnergiaPlugin.java;
// en las anteriores el botón no se muestra.
const AjustesEnergia = registerPlugin<{ abrirAhorro(): Promise<void> }>("AjustesEnergia");
const MS_EN_AJUSTES = 60_000;
let ajustesAbiertosEn = 0;

export const puedeAbrirAjustesAhorro = () =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AjustesEnergia");

export async function abrirAjustesAhorro(): Promise<void> {
  ajustesAbiertosEn = Date.now(); // sale de la app a apagarlo: que no suene el aviso
  try {
    await AjustesEnergia.abrirAhorro();
  } catch {
    ajustesAbiertosEn = 0; // no se abrió: quedan los pasos escritos
  }
}

// --- Durante la grabación ----------------------------------------------------
const MS_LATIDO = 1_000;
const MS_ARRANQUE = 30_000;
// Tras salir de la app, Android tarda un instante en dejar de contarla «a la
// vista», y a la vista no muestra avisos.
const MS_TRAS_SALIR = 1_500;
const MS_REINTENTO_AVISO = 30_000;

export function vigilarAhorroEnergia(token: string | null): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let ruta: number | null = null;
  let desde = 0;
  let ultimaLectura = 0;
  let leyendo = false;
  let confirmado = false; // leído en esta ruta, no solo antes de empezar
  let avisado = false;
  let avisando = false;
  let proximoAviso = 0;
  let ocultaDesde: number | null = null;

  // Cada cuánto preguntar: seguido al empezar y con la ventana abierta (para
  // cerrarla sola); el resto del tiempo, poco.
  function cadaCuanto(ahora: number): number {
    if (ahora - desde < MS_ARRANQUE) return 2_500;
    if (estado.activo && ocultaDesde === null) {
      return !estado.aceptado || estado.pasos ? 3_000 : 10_000;
    }
    return 60_000;
  }

  // Notificación con sonido, una vez por ruta, solo si no está mirando la app.
  async function avisar(ahora: number) {
    if (!token || !confirmado || !estado.activo || estado.aceptado || avisado || avisando) return;
    if (ahora - ajustesAbiertosEn < MS_EN_AJUSTES) return;
    if (ocultaDesde === null || ahora - ocultaDesde < MS_TRAS_SALIR || ahora < proximoAviso) return;
    avisando = true;
    const deRuta = ruta;
    try {
      await notificarme(token, {
        titulo: "Tu ruta puede salir cortada",
        cuerpo: "Tienes activado el ahorro de energía. Apágalo para no perder tu recorrido.",
        url: "/mapa",
      });
      if (deRuta === ruta) avisado = true;
    } catch {
      proximoAviso = Date.now() + MS_REINTENTO_AVISO; // sin conexión
    } finally {
      avisando = false;
    }
  }

  async function revisar() {
    const ahora = Date.now();
    const inicio = obtenerGrabacionActiva()?.inicioGrabacion ?? null;
    if (inicio !== ruta) {
      ruta = inicio;
      desde = ahora;
      ultimaLectura = 0;
      confirmado = false;
      avisado = false;
      proximoAviso = 0;
      const sabido = previa !== null && ahora - previa.en < VIGENCIA_PREVIA_MS && previa.valor;
      poner({ activo: inicio !== null && sabido, aceptado: false, pasos: false });
    }
    if (ruta === null) return;
    void avisar(ahora);
    if (leyendo || ahora - ultimaLectura < cadaCuanto(ahora)) return;
    leyendo = true;
    ultimaLectura = ahora;
    try {
      const deRuta = ruta;
      const valor = await leerAhorro();
      if (valor === null || deRuta !== ruta) return;
      confirmado = true;
      previa = { valor, en: Date.now() };
      poner(valor ? { activo: true } : { activo: false, pasos: false });
    } finally {
      leyendo = false;
    }
  }

  const intervalo = setInterval(() => void revisar(), MS_LATIDO);
  const dejarDeEscuchar = suscribirseASegundoPlano((oculta) => {
    ocultaDesde = oculta ? Date.now() : null;
    if (!oculta) ultimaLectura = 0; // al volver, mirar altiro
  });
  return () => {
    clearInterval(intervalo);
    dejarDeEscuchar();
  };
}
