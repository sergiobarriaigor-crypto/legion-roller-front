"use client";

// Publicar un recorrido guardado como ruta de la comunidad: vista previa con los
// extremos ocultos y formulario. Usa una COPIA del trazado: no cambia el recorrido.
import { useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Hoja } from "@/components/Mapa/reportes/HojasReporte";
import { elegirDeGaleriaNativa, tomarFotoNativa } from "@/lib/camaraNativa";
import { comprimirFotoReporte, type FotoReporte } from "@/lib/comprimirImagen";
import { mensajeDe, subirFotoReporte } from "@/lib/reportes";
import {
  colorDificultad,
  DIFICULTADES,
  leerPuntosRecorrido,
  OCULTO_MINIMO_M,
  partirTrazado,
  publicarRuta,
  SUPERFICIES,
  type Dificultad,
  type Superficie,
} from "@/lib/rutasComunidad";
import { TrazadoSvg } from "./TrazadoSvg";

const PRINCIPAL = "mt-3 w-full rounded-xl bg-text-accent py-3 text-sm font-extrabold text-black disabled:opacity-50";
const SECUNDARIO = "w-full py-2.5 text-xs text-text-secondary";
const OPCION = "rounded-xl border border-border-accent text-xs text-text-primary transition active:scale-95 active:bg-surface-2";
const ELEGIDA = "!border-text-accent !bg-text-accent/25 font-bold shadow-[0_0_0_2px_var(--text-accent)]";
const TITULO = "pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary";
const CAMPO = "w-full rounded-xl border border-border-accent bg-surface-2 px-3 py-2 text-[13px] text-text-primary";
const OCULTAR_OPCIONES = [OCULTO_MINIMO_M, 300, 500, 800];
const VISIBLE_MINIMO_M = 500;
// El servidor aún exige este campo (5 a 600 letras): ya no se pide en el formulario.
const RECOMENDACIONES_SIN_DATO = "Sin recomendaciones.";

export interface RecorridoPublicable {
  id: number;
  distanciaKm: number;
  puntos: { lat: number; lon: number }[];
}

export function PublicarRuta({
  recorrido,
  token,
  onCerrar,
  onPublicada,
}: {
  recorrido: RecorridoPublicable;
  token: string;
  onCerrar: () => void;
  onPublicada: () => void;
}) {
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [dificultad, setDificultad] = useState<Dificultad>("principiante");
  const [superficie, setSuperficie] = useState<Superficie>("asfalto");
  const [ocultoInicioM, setOcultoInicioM] = useState(OCULTO_MINIMO_M);
  const [ocultoFinM, setOcultoFinM] = useState(OCULTO_MINIMO_M);
  const [foto, setFoto] = useState<(FotoReporte & { vista: string; kb: number }) | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [verPrivacidad, setVerPrivacidad] = useState(false);
  const [verOpcionesFoto, setVerOpcionesFoto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const camaraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);

  const trazado = useMemo(
    () => partirTrazado(leerPuntosRecorrido(recorrido.puntos), ocultoInicioM, ocultoFinM),
    [recorrido.puntos, ocultoInicioM, ocultoFinM],
  );
  const largoM = recorrido.distanciaKm * 1000;
  const quedaM = largoM - ocultoInicioM - ocultoFinM;
  const muyCorta = quedaM < VISIBLE_MINIMO_M;
  const completo = nombre.trim().length >= 3 && descripcion.trim().length >= 10;

  async function alElegirFoto(archivo: File) {
    setProcesandoFoto(true);
    setAviso(null);
    try {
      const lista = await comprimirFotoReporte(archivo);
      setFoto((actual) => {
        if (actual) URL.revokeObjectURL(actual.vista);
        return { ...lista, vista: URL.createObjectURL(lista.ampliada), kb: Math.round(lista.ampliada.size / 1024) };
      });
    } catch {
      setAviso("No se pudo preparar la foto. Prueba con otra.");
    } finally {
      setProcesandoFoto(false);
    }
  }
  async function elegir(origen: "camara" | "galeria") {
    if (Capacitor.isNativePlatform()) {
      const archivo = origen === "camara" ? await tomarFotoNativa() : await elegirDeGaleriaNativa();
      if (archivo) void alElegirFoto(archivo);
      return;
    }
    (origen === "camara" ? camaraRef : galeriaRef).current?.click();
  }
  const alElegirArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (archivo) void alElegirFoto(archivo);
  };

  async function enviar() {
    setEnviando(true);
    setAviso(null);
    try {
      const fotos = foto ? await subirFotoReporte(foto, token) : {};
      await publicarRuta(
        {
          recorridoId: recorrido.id,
          nombre: nombre.trim(),
          descripcion: descripcion.trim(),
          dificultad,
          superficie,
          recomendaciones: RECOMENDACIONES_SIN_DATO,
          ocultoInicioM,
          ocultoFinM,
          ...fotos,
        },
        token,
      );
      onPublicada();
    } catch (error) {
      setAviso(mensajeDe(error));
    } finally {
      setEnviando(false);
    }
  }

  const fichaOcultar = (titulo: string, valor: number, cambiar: (m: number) => void) => (
    <div className="flex-1">
      <p className="pb-1 text-[11px] text-text-secondary">{titulo}</p>
      <div className="grid grid-cols-4 gap-1">
        {OCULTAR_OPCIONES.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={valor === m}
            onClick={() => cambiar(m)}
            className={`min-h-10 px-0.5 py-1.5 ${OPCION} ${valor === m ? ELEGIDA : ""}`}
          >
            {m} m
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Hoja titulo="Publicar en Mapa Roller" onCerrar={onCerrar}>
      <h2 className="text-base font-bold text-text-primary">Publicar en Mapa Roller</h2>
      <p className="text-xs text-text-secondary">
        Un administrador la revisa antes de que aparezca. Tu recorrido original no cambia.
      </p>

      <h3 className={TITULO}>Vista previa</h3>
      <TrazadoSvg visible={trazado.visible} ocultos={[trazado.inicio, trazado.fin]} color={colorDificultad(dificultad)} />
      <p className="pt-1 text-[11px] text-text-secondary">
        Gris punteado: lo que se oculta por privacidad. Se publican {Math.max(0, quedaM / 1000).toFixed(1).replace(".", ",")} de{" "}
        {recorrido.distanciaKm.toFixed(1).replace(".", ",")} km.
      </p>
      <button
        type="button"
        aria-expanded={verPrivacidad}
        onClick={() => setVerPrivacidad((v) => !v)}
        className={`mt-2 flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] ${OPCION}`}
      >
        <span>
          🔒 {ocultoInicioM === ocultoFinM ? `Se ocultan ${ocultoInicioM} m al inicio y al final` : `Se ocultan ${ocultoInicioM} m al inicio y ${ocultoFinM} m al final`}
        </span>
        <span className="shrink-0 text-[11px] text-text-secondary">{verPrivacidad ? "Listo ⌃" : "Cambiar ›"}</span>
      </button>
      {verPrivacidad && (
        <div className="mt-2 flex gap-2">
          {fichaOcultar("Ocultar al inicio", ocultoInicioM, setOcultoInicioM)}
          {fichaOcultar("Ocultar al final", ocultoFinM, setOcultoFinM)}
        </div>
      )}
      {muyCorta && (
        <p className="pt-2 text-xs text-fill-warning">
          Con estos extremos ocultos la ruta queda muy corta. Reduce lo que ocultas o elige un recorrido más largo.
        </p>
      )}

      <h3 className={TITULO}>Nombre de la ruta</h3>
      <input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Costanera ida y vuelta" className={CAMPO} />
      <h3 className={TITULO}>Descripción</h3>
      <textarea rows={3} maxLength={600} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Cómo es la ruta, para quién sirve…" className={`${CAMPO} resize-none`} />

      <h3 className={TITULO}>Nivel de dificultad</h3>
      <div className="flex gap-1.5">
        {DIFICULTADES.map((d) => (
          <button
            key={d.valor}
            type="button"
            aria-pressed={dificultad === d.valor}
            onClick={() => setDificultad(d.valor)}
            className={`min-h-11 flex-1 px-1 py-2 ${OPCION} ${dificultad === d.valor ? ELEGIDA : ""}`}
          >
            <i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: d.color }} />
            {dificultad === d.valor && <span aria-hidden="true">✓ </span>}
            {d.nombre}
          </button>
        ))}
      </div>

      <h3 className={TITULO}>Tipo de superficie</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {SUPERFICIES.map((s) => (
          <button
            key={s.valor}
            type="button"
            aria-pressed={superficie === s.valor}
            onClick={() => setSuperficie(s.valor)}
            className={`min-h-11 px-1 py-2 ${OPCION} ${superficie === s.valor ? ELEGIDA : ""}`}
          >
            {superficie === s.valor && <span aria-hidden="true">✓ </span>}
            {s.nombre}
          </button>
        ))}
      </div>

      <h3 className={TITULO}>Fotografía (opcional)</h3>
      {!foto && !verOpcionesFoto && (
        <button
          type="button"
          onClick={() => setVerOpcionesFoto(true)}
          className={`flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-[13px] ${OPCION}`}
        >
          <span>📷 Agregar foto</span>
          <span aria-hidden="true" className="text-text-secondary">›</span>
        </button>
      )}
      {foto ? (
        <div className="relative overflow-hidden rounded-xl border border-border-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.vista} alt="Foto de la ruta" className="h-32 w-full object-cover" />
          <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white">Se enviará como ~{foto.kb} KB</span>
          <button type="button" onClick={() => { URL.revokeObjectURL(foto.vista); setFoto(null); }} className="absolute right-2 top-2 rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-bold text-white">
            Quitar foto
          </button>
        </div>
      ) : (
        (verOpcionesFoto || procesandoFoto) && <div className="flex gap-2">
          <button type="button" disabled={procesandoFoto} onClick={() => void elegir("camara")} className={`min-h-11 flex-1 px-2 py-2 ${OPCION} disabled:opacity-50`}>
            {procesandoFoto ? "Preparando…" : "Tomar foto"}
          </button>
          <button type="button" disabled={procesandoFoto} onClick={() => void elegir("galeria")} className={`min-h-11 flex-1 px-2 py-2 ${OPCION} disabled:opacity-50`}>
            Galería
          </button>
        </div>
      )}
      <input ref={camaraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegirArchivo} />
      <input ref={galeriaRef} type="file" accept="image/*" className="hidden" onChange={alElegirArchivo} />

      {aviso && <p className="pt-2 text-xs text-fill-warning">{aviso}</p>}
      <button type="button" className={PRINCIPAL} disabled={enviando || procesandoFoto || !completo || muyCorta} onClick={() => void enviar()}>
        {enviando ? "Enviando…" : "Enviar a revisión"}
      </button>
      <button type="button" className={SECUNDARIO} onClick={onCerrar}>
        Cancelar
      </button>
      <div aria-hidden="true" className="h-14" />
    </Hoja>
  );
}
