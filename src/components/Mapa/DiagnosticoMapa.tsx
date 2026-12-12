"use client";

// DIAGNÓSTICO TEMPORAL (se quita después): muestra en pantalla qué pasa dentro de la
// app cuando Roller o 3D salen en blanco. Solo lee e informa; no cambia ningún mapa.
import { useEffect, useRef, useState } from "react";

const VERSION_DIAG = "diag-6 · version completa + medicion de letras e iconos";

function txt(e: unknown): string {
  if (e instanceof Error) return e.message.slice(0, 160);
  try {
    return String(e).slice(0, 160);
  } catch {
    return "?";
  }
}

// Cuenta las peticiones del hilo principal del mapa (estilo, letras, iconos, datos).
// Si las letras o los iconos quedan "pendientes", MapLibre no termina de dibujar la tesela.
type Reg = { n: number; ok: number; err: number; pend: number; ms: number; ultimoError: string };
const ESPIA: Record<string, Reg> = {};
function categoriaPeticion(u: string): string {
  if (u.includes("/fonts/")) return "letras";
  if (u.includes("/sprites/")) return "iconos";
  if (u.includes("/styles/")) return "estilo";
  if (u.includes("openfreemap.org/planet") && !u.includes(".pbf")) return "tilejson";
  if (u.includes("openfreemap.org") && u.includes(".pbf")) return "teselas-ofm";
  if (u.includes("/mapa-roller/teselas/")) return "teselas-propias";
  return "";
}
if (typeof window !== "undefined") {
  const marca = window as unknown as { __diagFetch?: boolean };
  if (!marca.__diagFetch) {
    marca.__diagFetch = true;
    const original = window.fetch.bind(window);
    window.fetch = (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const cat = categoriaPeticion(url);
      if (!cat) return original(entrada, init);
      const r = (ESPIA[cat] ??= { n: 0, ok: 0, err: 0, pend: 0, ms: 0, ultimoError: "" });
      r.n++;
      r.pend++;
      const t0 = performance.now();
      return original(entrada, init).then(
        (res) => {
          r.pend--;
          r.ms = Math.max(r.ms, Math.round(performance.now() - t0));
          if (res.ok) r.ok++;
          else {
            r.err++;
            r.ultimoError = String(res.status) + " " + url.slice(-48);
          }
          return res;
        },
        (e: unknown) => {
          r.pend--;
          r.err++;
          r.ultimoError = txt(e) + " " + url.slice(-40);
          throw e;
        },
      );
    };
  }
}

function leerEspia(): string {
  const claves = Object.keys(ESPIA);
  if (!claves.length) return "peticiones del mapa: ninguna vista";
  return (
    "peticiones del mapa (n/ok/error/pendientes/max ms): " +
    claves
      .map((k) => {
        const r = ESPIA[k];
        return k + " " + String(r.n) + "/" + String(r.ok) + "/" + String(r.err) + "/" + String(r.pend) + "/" + String(r.ms) + (r.ultimoError ? " [" + r.ultimoError + "]" : "");
      })
      .join(" · ")
  );
}
function probarWebGL(): string[] {
  const s: string[] = [];
  try {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    const gl = c.getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) return ["WebGL2: NO disponible"];
    s.push("WebGL2: sí · " + String(gl.getParameter(gl.VERSION)));
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    s.push(
      ext
        ? "GPU: " +
            String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) +
            " | " +
            String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL))
        : "GPU: el navegador no la informa",
    );
    s.push(
      "textura máx " + String(gl.getParameter(gl.MAX_TEXTURE_SIZE)) +
        " · atributos " + String(gl.getParameter(gl.MAX_VERTEX_ATTRIBS)),
    );
    // Dibuja un triángulo rojo que cubre todo y lee un píxel: prueba que dibujar funciona.
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return [...s, "dibujo de prueba: no se pudo crear"];
    gl.shaderSource(vs, "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}");
    gl.shaderSource(fs, "#version 300 es\nprecision mediump float;out vec4 o;void main(){o=vec4(1.,0.,0.,1.);}");
    gl.compileShader(vs);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      return [...s, "dibujo de prueba: shader NO compila " + String(gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs))];
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return [...s, "dibujo de prueba: programa NO enlaza " + String(gl.getProgramInfoLog(prog))];
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, 16, 16);
    gl.clearColor(0, 0, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(4);
    gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const bien = px[0] === 255 && px[1] === 0 && px[2] === 0;
    s.push("dibujo de prueba: " + (bien ? "OK" : "FALLA") + " (" + Array.from(px).join(",") + ")");
    const err = gl.getError();
    if (err !== 0) s.push("gl.getError: " + String(err));
  } catch (e) {
    s.push("WebGL error: " + txt(e));
  }
  return s;
}

async function medir(url: string): Promise<string> {
  const t0 = performance.now();
  try {
    const r = await fetch(url, { cache: "no-store" });
    const b = await r.arrayBuffer();
    return (
      String(r.status) + " · " + String(b.byteLength) + " B · " +
      (r.headers.get("content-type") ?? "?") + " · " + String(Math.round(performance.now() - t0)) + " ms"
    );
  } catch (e) {
    return "ERROR " + txt(e);
  }
}

function probarWorker(url: string): Promise<string> {
  return new Promise((resolve) => {
    try {
      const w = new Worker(url, { type: "module" });
      const t = setTimeout(() => {
        w.terminate();
        resolve("arranca sin error (3 s)");
      }, 3000);
      w.onerror = (ev) => {
        clearTimeout(t);
        w.terminate();
        resolve("ERROR: " + (ev.message || "sin detalle"));
      };
    } catch (e) {
      resolve("no se pudo crear: " + txt(e));
    }
  });
}

function leerLienzos(): string {
  const cs = Array.from(document.querySelectorAll("canvas.maplibregl-canvas")) as HTMLCanvasElement[];
  if (!cs.length) return "lienzos de mapa: 0 (no hay motor dibujando)";
  return (
    "lienzos de mapa: " +
    cs
      .map((c) => {
        const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
        return `${c.width}x${c.height} ` + (gl ? (gl.isContextLost() ? "CONTEXTO PERDIDO" : "contexto ok") : "sin contexto");
      })
      .join(" ; ")
  );
}

function leerRecursos(): string {
  const re = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  const f = (p: string) => re.filter((r) => r.name.includes(p));
  const est = (a: PerformanceResourceTiming[]) =>
    String(a.length) +
    (a.length ? " [" + a.slice(-2).map((r) => String((r as PerformanceResourceTiming & { responseStatus?: number }).responseStatus ?? "?")).join(",") + "]" : "");
  return (
    "recursos vistos: worker " + est(f("maplibre-gl-worker")) + " · shared " + est(f("maplibre-gl-shared")) +
    " · teselas propias " + est(f("/mapa-roller/teselas/")) + " · openfreemap " + est(f("openfreemap.org"))
  );
}

export function DiagnosticoMapa({ capa }: { capa: string }) {
  const [fijas, setFijas] = useState<string[]>([]);
  const [vivas, setVivas] = useState<string[]>([]);
  const [errores, setErrores] = useState<string[]>([]);
  const [oculto, setOculto] = useState(false);
  const erroresRef = useRef<string[]>([]);

  useEffect(() => {
    const anota = (m: string) => {
      erroresRef.current = [...erroresRef.current, m.slice(0, 200)].slice(-6);
      setErrores(erroresRef.current);
    };
    const onErr = (e: ErrorEvent) => anota("window.error: " + (e.message || "?"));
    const onRej = (e: PromiseRejectionEvent) => anota("promesa rechazada: " + txt(e.reason));
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    const oe = console.error;
    const ow = console.warn;
    console.error = (...a: unknown[]) => {
      anota("console.error: " + a.map(txt).join(" "));
      oe.apply(console, a);
    };
    console.warn = (...a: unknown[]) => {
      anota("console.warn: " + a.map(txt).join(" "));
      ow.apply(console, a);
    };
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
      console.error = oe;
      console.warn = ow;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const base: string[] = [
        VERSION_DIAG + " · capa " + capa,
        "navegador: " + navigator.userAgent,
        "pantalla " + String(window.screen.width) + "x" + String(window.screen.height) + " · dpr " + String(window.devicePixelRatio),
        ...probarWebGL(),
      ];
      setFijas([...base, "(probando descargas...)"]);
      const o = window.location.origin;
      const w = await medir(o + "/mapa-roller/motor/maplibre-gl-worker.mjs");
      const sh = await medir(o + "/mapa-roller/motor/maplibre-gl-shared.mjs");
      const act = await medir(o + "/mapa-roller/teselas/actual.json");
      let tj = "";
      let tile = "";
      try {
        const r = await fetch("https://tiles.openfreemap.org/planet", { cache: "no-store" });
        const j = (await r.json()) as { tiles?: string[] };
        tj = String(r.status) + " · " + (j.tiles?.[0] ?? "sin tiles");
        if (j.tiles?.[0]) tile = await medir(j.tiles[0].replace("{z}", "14").replace("{x}", "4872").replace("{y}", "10268"));
      } catch (e) {
        tj = "ERROR " + txt(e);
      }
      const wk = await probarWorker(o + "/mapa-roller/motor/maplibre-gl-worker.mjs");
      if (!vivo) return;
      setFijas([
        ...base,
        "archivo worker: " + w,
        "archivo shared: " + sh,
        "teselas propias actual.json: " + act,
        "TileJSON OpenFreeMap: " + tj,
        "tesela OpenFreeMap z14: " + tile,
        "worker de prueba (módulo): " + wk,
      ]);
    })();
    return () => {
      vivo = false;
    };
  }, [capa]);

  useEffect(() => {
    const t = setInterval(() => setVivas([leerLienzos(), leerRecursos(), leerEspia()]), 2000);
    return () => clearInterval(t);
  }, []);

  if (oculto) return null;
  return (
    <div
      style={{
        position: "fixed",
        left: 4,
        right: 4,
        bottom: 84,
        zIndex: 3000,
        maxHeight: "46vh",
        overflowY: "auto",
        background: "rgba(0,0,0,0.88)",
        color: "#e8e8e8",
        font: "10px/1.25 monospace",
        padding: "6px 8px",
        borderRadius: 8,
        wordBreak: "break-all",
        whiteSpace: "pre-wrap",
      }}
    >
      <button
        type="button"
        onClick={() => setOculto(true)}
        style={{ float: "right", color: "#e7c168", font: "bold 11px monospace" }}
      >
        ✕ cerrar
      </button>
      {[...fijas, ...vivas, ...(errores.length ? ["ERRORES:", ...errores] : ["errores: ninguno"])].join("\n")}
    </div>
  );
}
