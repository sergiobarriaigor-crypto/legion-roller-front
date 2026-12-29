// Verificación manual del envío de la posición a los demás (emisorPosicion.ts).
// Mismo patrón que descanso.pruebas.manual.ts:
//
//   npx tsx src/lib/emisorPosicion.pruebas.manual.ts
import assert from "node:assert/strict";
import { Capacitor } from "@capacitor/core";

type Fix = { coords: Record<string, unknown>; timestamp: number };
let entregar: ((pos: Fix) => void) | null = null;
const definir = (nombre: string, value: unknown) =>
  Object.defineProperty(globalThis, nombre, { configurable: true, writable: true, value });
definir("navigator", {
  geolocation: {
    watchPosition: (ok: (pos: Fix) => void) => {
      entregar = ok;
      return 1;
    },
    clearWatch: () => {},
  },
});
const escuchas: Record<string, () => void> = {};
const documento = {
  visibilityState: "visible",
  addEventListener: (tipo: string, fn: () => void) => (escuchas[tipo] = fn),
  removeEventListener: () => {},
};
definir("document", documento);
// Como en producción: la dirección del servidor empieza en "//".
process.env.NEXT_PUBLIC_API_URL = "//servidor.prueba";
definir("location", { href: "https://app.prueba/comunidad" });
let direcciones: string[] = [];

let reloj = 1_800_000_000_000;
Date.now = () => reloj;
const escribir = console.log;
console.log = (...args: unknown[]) => {
  if (!/^\[/.test(String(args[0]))) escribir(...args);
};

let envios: { lat: number; modo: string }[] = [];
let porAndroid = 0;
let responder = true;
definir("fetch", async (url: string, op: RequestInit) => {
  assert.ok(url.endsWith("/mapa/patinando"));
  direcciones.push(url);
  assert.equal(new Headers(op.headers).get("authorization"), "Bearer ficha");
  envios.push(JSON.parse(String(op.body)));
  if (!responder) return new Promise(() => {});
  return new Response("{}", { headers: { "content-type": "application/json" } });
});

let norte = 0;
function emitir(hora = reloj): void {
  entregar!({ coords: { latitude: -41.4693 + norte / 111_320, longitude: -72.94, accuracy: 5, speed: 3 }, timestamp: hora });
}
async function andar(segundos: number, kmh: number): Promise<void> {
  for (let i = 0; i < segundos; i++) {
    reloj += 1000;
    norte += kmh / 3.6;
    emitir();
    await new Promise((r) => setImmediate(r));
  }
}

async function main(): Promise<void> {
  const g = await import("./grabacionGps");
  const e = await import("./emisorPosicion");
  const fin = await import("./finRecorrido");
  const empezar = async (modo: "patinando" | "ruta" = "patinando") => {
    g.detenerGrabacionGps();
    envios = [];
    await g.iniciarGrabacionGps(modo, true, () => assert.fail("error de GPS"));
  };
  const cambiarPantalla = (estado: string) => {
    documento.visibilityState = estado;
    escuchas.visibilitychange();
  };

  // Sin emisor: puntos de referencia.
  await empezar();
  const inicio = [reloj, norte];
  await andar(60, 18);
  const referencia = JSON.stringify(g.obtenerGrabacionActiva()!.puntos);
  assert.equal(envios.length, 0);

  let parar = e.emitirPosicion("ficha", true);
  [reloj, norte] = inicio;
  await empezar();
  g.registrarCallbackPosicion(null); // ninguna pantalla del mapa abierta
  await andar(60, 18);
  assert.ok(envios.length >= 18 && envios.length <= 21, `envíos: ${envios.length}`);
  assert.equal(envios[0].modo, "patinando");
  assert.equal(JSON.stringify(g.obtenerGrabacionActiva()!.puntos), referencia);
  escribir("OK: manda sin el mapa abierto y la ruta grabada queda idéntica");

  await andar(3, 0);
  envios = [];
  await andar(60, 0);
  assert.equal(envios.length, 3);
  escribir("OK: detenido, avisa cada 20 s");

  await empezar("ruta");
  await andar(1, 18);
  assert.deepEqual([envios.length, envios[0].modo], [1, "ruta"]);
  escribir("OK: una ruta nueva se avisa con la primera lectura");

  envios = [];
  norte -= 500;
  reloj += 5000;
  emitir(reloj - 60_000);
  assert.equal(envios.length, 0);
  norte += 500;
  escribir("OK: una lectura atrasada no devuelve el avatar");

  const web = [Capacitor.isNativePlatform, Capacitor.isPluginAvailable] as const;
  Capacitor.isNativePlatform = () => true;
  Capacitor.isPluginAvailable = (nombre) => {
    if (nombre === "CapacitorHttp") porAndroid++;
    return true;
  };
  await andar(9, 18);
  assert.equal(Number(porAndroid), 0);
  cambiarPantalla("hidden");
  envios = [];
  direcciones = [];
  await andar(9, 18);
  // Android no sabe completar "//": sin "https:" el envío falla en el celular.
  assert.ok(direcciones.every((d) => d.startsWith("https://servidor.prueba/")), direcciones[0]);
  assert.ok(envios.length === 3 && porAndroid === 3, `${envios.length}/${porAndroid}`);
  cambiarPantalla("visible");
  await andar(9, 18);
  assert.equal(porAndroid, 3);
  [Capacitor.isNativePlatform, Capacitor.isPluginAvailable] = web;
  escribir("OK: solo con la pantalla apagada usa la parte Android");

  responder = false;
  envios = [];
  await andar(10, 18);
  assert.equal(envios.length, 1);
  responder = true;
  await andar(10, 18);
  assert.ok(envios.length >= 3);
  escribir("OK: un envío colgado no acumula otros ni bloquea para siempre");

  assert.equal(fin.empezarGuardado(), true);
  envios = [];
  await andar(10, 18);
  assert.equal(envios.length, 0);
  fin.terminarGuardado();
  g.detenerGrabacionGps();
  await andar(5, 18);
  assert.equal(envios.length, 0);
  escribir("OK: al terminar la ruta no manda nada más");

  await empezar();
  parar();
  await andar(10, 18);
  assert.equal(envios.length, 0);
  assert.ok(g.obtenerGrabacionActiva()!.puntos.length > 0);
  escribir("OK: al apagarlo, la grabación sigue");

  // Un lector que falla no puede afectar la grabación.
  parar = g.suscribirPosicion(() => {
    throw new Error("a propósito");
  });
  const antes = g.obtenerGrabacionActiva()!.puntos.length;
  await andar(10, 18);
  assert.ok(g.obtenerGrabacionActiva()!.puntos.length > antes);
  parar();
  g.detenerGrabacionGps();
  escribir("OK: si un lector falla, la grabación sigue");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});