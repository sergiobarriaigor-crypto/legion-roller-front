"use client";

// DIAGNÓSTICO TEMPORAL (se quita después): muestra en pantalla qué pasa dentro de la
// app cuando Roller o 3D salen en blanco. Solo lee e informa; no cambia ningún mapa.
import { useEffect, useRef, useState } from "react";

const VERSION_DIAG = "diag-5 · base 30e6dbd (solo css) + inspeccion del lienzo";

function txt(e: unknown): string {
  if (e instanceof Error) return e.message.slice(0, 160);
  try {
    return String(e).slice(0, 160);
  } catch {
    return "?";
  }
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

function descr(el: Element | null): string {
  if (!el) return "(nada)";
  const cls = typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className : "";
  return (
    el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") +
    (cls ? "." + cls.trim().split(/\s+/).slice(0, 3).join(".") : "")
  );
}

function estilo(el: Element): string {
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return (
    descr(el) + " [" + String(Math.round(r.left)) + "," + String(Math.round(r.top)) + " " +
    String(Math.round(r.width)) + "x" + String(Math.round(r.height)) + "] disp=" + cs.display +
    " vis=" + cs.visibility + " op=" + cs.opacity + " pos=" + cs.position + " z=" + cs.zIndex + " ovf=" + cs.overflow
  );
}

function inspeccionar(): string[] {
  const out: string[] = [];
  try {
    const cs = Array.from(document.querySelectorAll("canvas.maplibregl-canvas")) as HTMLCanvasElement[];
    cs.forEach((c, i) => {
      out.push("lienzo " + String(i + 1) + ": " + estilo(c));
      let p: Element | null = c.parentElement;
      for (let k = 0; k < 4 && p; k++, p = p.parentElement) out.push("  padre " + String(k + 1) + ": " + estilo(p));
      const r = c.getBoundingClientRect();
      out.push("  en el centro del lienzo está: " + descr(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
    });
    let hojas = 0;
    let reglaLienzo = 0;
    let ilegibles = 0;
    for (const h of Array.from(document.styleSheets)) {
      hojas++;
      try {
        for (const r of Array.from(h.cssRules)) {
          if (((r as CSSStyleRule).selectorText ?? "").includes(".maplibregl-canvas")) reglaLienzo++;
        }
      } catch {
        ilegibles++;
      }
    }
    out.push(
      "hojas de estilo: " + String(hojas) + " · reglas .maplibregl-canvas: " + String(reglaLienzo) +
        " · ilegibles: " + String(ilegibles),
    );
    const lf = document.querySelector(".leaflet-container");
    if (lf) out.push("leaflet-container: " + estilo(lf) + " · paneles " + String(document.querySelectorAll(".leaflet-pane").length));
  } catch (e) {
    out.push("inspeccionar error: " + txt(e));
  }
  return out;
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
    const t = setInterval(() => setVivas([leerLienzos(), leerRecursos(), ...inspeccionar()]), 2000);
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
