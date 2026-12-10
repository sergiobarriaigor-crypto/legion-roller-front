// GPS-06 -- verificación manual del descanso como dato estadístico. Mismo patrón que
// grabacionGps.pruebas.manual.ts: script autoejecutable, sin framework.
//
//   npx tsx src/lib/descanso.pruebas.manual.ts
//
// El reloj se controla desde acá (Date.now) y las lecturas entran por el mismo
// camino que en la app: navigator.geolocation -> geolocacionNativa ->
// grabacionGps -> descanso.
import assert from "node:assert/strict";

type Fix = { coords: Record<string, unknown>; timestamp: number };
let entregar: ((pos: Fix) => void) | null = null;
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  writable: true,
  value: {
    geolocation: {
      watchPosition: (ok: (pos: Fix) => void) => {
        entregar = ok;
        return 1;
      },
      clearWatch: () => {},
    },
  },
});

let reloj = 1_800_000_000_000;
Date.now = () => reloj;
console.log = ((original) => (...args: unknown[]) => {
  if (typeof args[0] === "string" && /^\[(grabacionGps|gpsV2)\]/.test(args[0])) return;
  original(...args);
})(console.log);

const LAT0 = -41.4693;
const LON0 = -72.9424;
const M_LAT = 111_320;

// Estado de la persona simulada, en metros hacia el norte.
let norte = 0;

type Opciones = { precision?: number; velocidad?: number | null; deriva?: number };

function emitir(kmh: number, op: Opciones = {}): void {
  const lat = LAT0 + (norte + (op.deriva ?? 0)) / M_LAT;
  entregar!({
    coords: {
      latitude: lat,
      longitude: LON0,
      accuracy: op.precision ?? 5,
      speed: op.velocidad === undefined ? kmh / 3.6 : op.velocidad,
    },
    timestamp: reloj,
  });
}

// Una lectura por segundo, avanzando a kmh.
function andar(segundos: number, kmh: number, op: Opciones = {}): void {
  for (let i = 0; i < segundos; i++) {
    reloj += 1000;
    norte += kmh / 3.6;
    emitir(kmh, op);
  }
}

// Quieto con el GPS saltando: posición errática y velocidad casi nula.
function quietoConSaltos(segundos: number): void {
  for (let i = 0; i < segundos; i++) {
    reloj += 1000;
    emitir(0.7, { deriva: i % 20 < 10 ? 0 : 60 });
  }
}

async function main(): Promise<void> {
  const g = await import("./grabacionGps");
  const d = await import("./descanso");
  const geo = await import("./geo");

  const km = () => geo.distanciaTotalKm(g.obtenerGrabacionActiva()!.puntos);
  const enDescanso = () => d.obtenerEstadoDescanso().desde !== null;

  async function recorrido(): Promise<void> {
    g.detenerGrabacionGps();
    norte = 0;
    d.reiniciarDescansos();
    await g.iniciarGrabacionGps("patinando", true, () => assert.fail("error de GPS"));
    andar(60, 12);
  }
  const descansar = () => d.iniciarDescanso();

  let n = 0;
  async function caso(nombre: string, prueba: () => void): Promise<void> {
    await recorrido();
    prueba();
    n++;
    console.log(`OK: ${nombre}`);
  }

  // El mismo recorrido (patinar, deriva, caminar, volver a patinar), con y sin
  // pausas: la grabación GPS tiene que quedar idéntica.
  async function grabar(conDescanso: boolean) {
    reloj = 1_800_000_000_000;
    await recorrido();
    if (conDescanso) descansar();
    quietoConSaltos(120);
    andar(60, 5);
    andar(30, 0);
    andar(90, 12);
    if (conDescanso) {
      descansar();
      andar(30, 0, { precision: 30 });
    } else {
      andar(30, 0, { precision: 30 });
    }
    andar(60, 12);
    return g.obtenerGrabacionActiva()!.puntos;
  }
  const sinPausas = await grabar(false);
  const conPausas = await grabar(true);
  assert.ok(d.obtenerDescansos().length >= 2);
  assert.ok(sinPausas.length > 10);
  assert.deepEqual(conPausas, sinPausas);
  n++;
  console.log(`OK: con y sin pausas, los mismos ${sinPausas.length} puntos`);

  await caso("la deriva durante una pausa suma igual que sin ella, y no la termina", () => {
    descansar();
    const antes = km();
    quietoConSaltos(1200);
    assert.ok(km() - antes > 0.2);
    assert.equal(enDescanso(), true);
  });

  await caso("reanuda solo al patinar sostenido; la pausa termina al empezar a moverse", () => {
    descansar();
    andar(30, 0);
    const partida = reloj + 1000;
    andar(15, 12);
    assert.equal(enDescanso(), true, "a los 14 s todavía no");
    andar(1, 12);
    assert.equal(enDescanso(), false);
    assert.equal(d.obtenerEstadoDescanso().reanudadoEn, partida);
    assert.equal(d.obtenerDescansos()[0].origenFin, "automatico");
  });

  await caso("caminar a 5 km/h no reanuda", () => {
    descansar();
    andar(30, 0);
    andar(120, 5);
    assert.equal(enDescanso(), true);
  });

  await caso("una carrera de 10 s no reanuda", () => {
    descansar();
    andar(30, 0);
    andar(10, 14);
    andar(30, 0);
    assert.equal(enDescanso(), true);
  });

  await caso("pulsar Descanso mientras todavía rueda no lo anula", () => {
    descansar();
    andar(60, 12);
    assert.equal(enDescanso(), true);
    andar(25, 0);
    andar(16, 12);
    assert.equal(enDescanso(), false);
  });

  await caso("mala precisión o sin velocidad: no reanuda", () => {
    descansar();
    andar(30, 0);
    andar(40, 12, { precision: 25 });
    andar(40, 12, { velocidad: null });
    assert.equal(enDescanso(), true);
  });

  await caso("ubicación simulada (solo la informa Android): no reanuda", () => {
    descansar();
    andar(30, 0);
    for (let i = 0; i < 40; i++) {
      reloj += 1000;
      norte += 12 / 3.6;
      d.observarLecturaDescanso({
        lat: LAT0 + norte / M_LAT,
        lon: LON0,
        accuracy: 5,
        time: reloj,
        speed: 12 / 3.6,
        simulated: true,
      });
    }
    assert.equal(enDescanso(), true);
  });

  await caso("un hueco de más de 5 s reinicia la cuenta", () => {
    descansar();
    andar(30, 0);
    andar(10, 12);
    reloj += 8000;
    andar(10, 12);
    assert.equal(enDescanso(), true);
    andar(6, 12);
    assert.equal(enDescanso(), false);
  });

  await caso("continuar a mano, y varios descansos quedan en la lista", () => {
    descansar();
    andar(30, 0);
    d.terminarDescanso();
    assert.equal(enDescanso(), false);
    assert.equal(d.obtenerEstadoDescanso().reanudadoEn, null);
    andar(60, 12);
    descansar();
    andar(30, 0);
    andar(16, 12);
    assert.deepEqual(
      d.obtenerDescansos().map((x) => x.origenFin),
      ["manual", "automatico"],
    );
  });

  await caso("lo que se guarda: cierra el descanso en curso y conserva el origen", () => {
    descansar();
    andar(30, 0);
    d.terminarDescanso();
    andar(60, 12);
    descansar();
    andar(30, 0);
    andar(16, 12);
    descansar();
    andar(20, 0);
    const lista = d.descansosParaGuardar();
    assert.deepEqual(
      lista.map((x) => x.origen),
      ["manual", "automatico", "termino"],
    );
    assert.equal(lista[2].fin, reloj);
    assert.ok(lista.every((x) => Number.isInteger(x.inicio) && x.fin >= x.inicio));
  });

  await caso("tiempos de un recorrido guardado; sin descansos no se muestran", () => {
    assert.equal(d.resumirTiempos({ distanciaKm: 10, duracionSeg: 3600 }), null);
    assert.equal(
      d.resumirTiempos({ distanciaKm: 10, duracionSeg: 3600, cantidadDescansos: null, descansoSeg: null }),
      null,
    );
    const t = d.resumirTiempos({
      distanciaKm: 10,
      duracionSeg: 3600,
      cantidadDescansos: 2,
      descansoSeg: 1800,
      distanciaDescansoKm: 1,
    })!;
    assert.equal(t.movimientoSeg, 1800);
    assert.equal(t.velocidadMovimiento, 18);
    const todoDescanso = d.resumirTiempos({
      distanciaKm: 1,
      duracionSeg: 60,
      cantidadDescansos: 1,
      descansoSeg: 60,
    })!;
    assert.equal(todoDescanso.velocidadMovimiento, null);
  });

  g.detenerGrabacionGps();
  console.log(`\nTODO OK (${n} verificaciones)`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
