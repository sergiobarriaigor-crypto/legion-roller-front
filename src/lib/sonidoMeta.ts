// Sonido "rock power" de las metas de distancia, generado por código con Web
// Audio (sin archivos ni derechos de autor): guitarra distorsionada con
// acordes de potencia + batería sintetizada. Versión corta (~2 s) para las
// metas normales y larga (~4,5 s) para las épicas. Nunca lanza errores: si el
// dispositivo no deja reproducir, simplemente no suena.

interface Cadena {
  ctx: AudioContext;
  guitarra: GainNode;
  bateria: AudioNode;
  ruido: AudioBuffer;
}

let cadena: Cadena | null = null;

function obtenerCadena(): Cadena | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!cadena) {
    const ctx = new Ctor();
    // Amplificador: distorsión + recorte de graves y agudos (caja de guitarra).
    const entrada = ctx.createGain();
    const dist = ctx.createWaveShaper();
    const k = 90;
    const n = 2048;
    const curva = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curva[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    dist.curve = curva;
    dist.oversample = "4x";
    const pasaAltos = ctx.createBiquadFilter();
    pasaAltos.type = "highpass";
    pasaAltos.frequency.value = 85;
    const medios = ctx.createBiquadFilter();
    medios.type = "peaking";
    medios.frequency.value = 1800;
    medios.gain.value = 5;
    medios.Q.value = 0.8;
    const caja = ctx.createBiquadFilter();
    caja.type = "lowpass";
    caja.frequency.value = 4200;
    const volGuitarra = ctx.createGain();
    volGuitarra.gain.value = 0.5;
    entrada.connect(dist);
    dist.connect(pasaAltos);
    pasaAltos.connect(medios);
    medios.connect(caja);
    caja.connect(volGuitarra);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    const master = ctx.createGain();
    master.gain.value = 0.9;
    volGuitarra.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    // Ruido blanco para platillos y caja.
    const ruido = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const datos = ruido.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    cadena = { ctx, guitarra: entrada, bateria: comp, ruido };
  }
  if (cadena.ctx.state === "suspended") void cadena.ctx.resume();
  return cadena;
}

// Acorde de potencia (raíz + quinta + octava), dos sierras desafinadas por nota.
function acorde(c: Cadena, t: number, raiz: number, dur: number, vol: number, apagado: boolean) {
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  if (apagado) g.gain.exponentialRampToValueAtTime(vol * 0.55, t + 0.06);
  g.gain.setValueAtTime(apagado ? vol * 0.55 : vol, t + Math.max(0.05, dur - 0.09));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(c.guitarra);
  for (const m of [1, 1.5, 2]) {
    for (const cents of [-7, 7]) {
      const o = c.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = raiz * m;
      o.detune.value = cents;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}

// Nota solista con "bend" y vibrato.
function solo(c: Cadena, t: number, desde: number, hasta: number, dur: number, vol: number) {
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  g.gain.setValueAtTime(vol, t + dur - 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const o = c.ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(desde, t);
  o.frequency.exponentialRampToValueAtTime(hasta, t + 0.25);
  const lfo = c.ctx.createOscillator();
  const lg = c.ctx.createGain();
  lfo.frequency.value = 6;
  lg.gain.value = hasta * 0.012;
  lfo.connect(lg);
  lg.connect(o.frequency);
  o.connect(g);
  g.connect(c.guitarra);
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}

function bombo(c: Cadena, t: number, vol = 1) {
  const o = c.ctx.createOscillator();
  const g = c.ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g);
  g.connect(c.bateria);
  o.start(t);
  o.stop(t + 0.3);
  const cl = c.ctx.createOscillator();
  const gc = c.ctx.createGain();
  cl.type = "square";
  cl.frequency.value = 3000;
  gc.gain.setValueAtTime(0.12 * vol, t);
  gc.gain.exponentialRampToValueAtTime(0.001, t + 0.01);
  cl.connect(gc);
  gc.connect(c.bateria);
  cl.start(t);
  cl.stop(t + 0.02);
}

function caja(c: Cadena, t: number, vol = 1) {
  const s = c.ctx.createBufferSource();
  s.buffer = c.ruido;
  const f = c.ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 2200;
  f.Q.value = 0.7;
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.7 * vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  s.connect(f);
  f.connect(g);
  g.connect(c.bateria);
  s.start(t, Math.random());
  s.stop(t + 0.25);
  const o = c.ctx.createOscillator();
  const go = c.ctx.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  go.gain.setValueAtTime(0.5 * vol, t);
  go.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(go);
  go.connect(c.bateria);
  o.start(t);
  o.stop(t + 0.15);
}

function tom(c: Cadena, t: number, f: number, vol = 0.8) {
  const o = c.ctx.createOscillator();
  const g = c.ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.2);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g);
  g.connect(c.bateria);
  o.start(t);
  o.stop(t + 0.35);
}

function hat(c: Cadena, t: number, vol = 0.25) {
  const s = c.ctx.createBufferSource();
  s.buffer = c.ruido;
  const f = c.ctx.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 7500;
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  s.connect(f);
  f.connect(g);
  g.connect(c.bateria);
  s.start(t, Math.random());
  s.stop(t + 0.08);
}

function platillo(c: Cadena, t: number, dur = 1.6, vol = 0.55) {
  const s = c.ctx.createBufferSource();
  s.buffer = c.ruido;
  const f = c.ctx.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 5200;
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(c.bateria);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

const E2 = 82.41;
const G2 = 98;
const A2 = 110;
const C3 = 130.81;
const D3 = 146.83;

// Versión corta (~2 s): riff con tres golpes apagados y cierre con platillo.
function sonidoCorto(c: Cadena) {
  const t = c.ctx.currentTime + 0.05;
  const p = 0.21;
  for (const i of [0, 1, 2]) {
    acorde(c, t + i * p, E2, 0.16, 0.34, true);
    hat(c, t + i * p);
  }
  bombo(c, t);
  bombo(c, t + 2 * p);
  hat(c, t + 3 * p);
  caja(c, t + p);
  acorde(c, t + 3 * p, G2, 0.28, 0.4, false);
  caja(c, t + 3 * p);
  bombo(c, t + 3 * p);
  acorde(c, t + 4.5 * p, A2, 1.1, 0.46, false);
  bombo(c, t + 4.5 * p);
  caja(c, t + 4.5 * p);
  platillo(c, t + 4.5 * p, 1.4, 0.5);
}

// Versión épica (~4,5 s): redoble, riff, subida de acordes, solo y platillo final.
function sonidoEpico(c: Cadena) {
  const t = c.ctx.currentTime + 0.05;
  const p = 0.2;
  for (let i = 0; i < 8; i++) caja(c, t + i * 0.085, 0.35 + i * 0.08);
  [180, 150, 120, 95].forEach((f, i) => tom(c, t + 0.68 + i * 0.1, f, 0.9));
  const b = t + 1.12;
  platillo(c, b, 2.2, 0.6);
  bombo(c, b);
  caja(c, b);
  acorde(c, b, E2, 0.9, 0.5, false);
  for (let i = 0; i < 6; i++) {
    const tt = b + 0.95 + i * p;
    acorde(c, tt, E2, 0.15, 0.34, true);
    hat(c, tt);
    if (i % 2 === 0) bombo(c, tt);
    if (i === 2 || i === 5) caja(c, tt);
  }
  const s = b + 0.95 + 6 * p;
  const subida: Array<[number, number]> = [
    [C3, 0],
    [D3, 1.5 * p],
    [E2 * 2, 3 * p],
  ];
  subida.forEach(([f, d], i) => {
    acorde(c, s + d, f, i === 2 ? 1.3 : 0.28, 0.45, false);
    bombo(c, s + d);
    caja(c, s + d);
  });
  platillo(c, s + 3 * p, 1.8, 0.6);
  solo(c, s + 3 * p + 0.05, 659.25, 987.77, 1.25, 0.2);
  solo(c, s + 3 * p + 0.9, 880, 1318.5, 0.7, 0.14);
}

/** Reproduce el sonido de meta. Silencioso ante cualquier fallo del dispositivo. */
export function reproducirSonidoMeta(epico: boolean): void {
  try {
    const c = obtenerCadena();
    if (!c) return;
    if (epico) sonidoEpico(c);
    else sonidoCorto(c);
  } catch {
    // sin sonido: el aviso visual igual se muestra
  }
}
