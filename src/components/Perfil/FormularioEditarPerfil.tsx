"use client";

import { useEffect, useState } from "react";
import { IconMusic, IconPlayerPlayFilled, IconPlus, IconX } from "@tabler/icons-react";
import { Avatar } from "@/components/Avatar";
import { ApiError } from "@/lib/api";
import { useNoAutofill } from "@/lib/useNoAutofill";
import {
  editarPerfil,
  vistaMusica,
  type EnlacePerfil,
  type MiPerfil,
  type MusicaPerfil,
  type TipoEnlace,
} from "@/lib/perfil";
import { GRUPO_VACIO, guardarGrupo, type GrupoPerfil } from "@/lib/grupo";
import { MiGrupo } from "./MiGrupo";
import { IconoPlataforma, REDES_PERFIL } from "./iconosPerfil";

const CAMPO =
  "w-full rounded-app border border-border bg-surface-2 px-3 py-2.5 text-sm text-text-primary outline-none";

// Lo guardado es la dirección completa; en el campo se muestra como se escribió
// normalmente: solo el usuario, o la página sin «https://».
const PREFIJOS: Record<TipoEnlace, string> = {
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  youtube: "https://www.youtube.com/@",
  tiktok: "https://www.tiktok.com/@",
  web: "https://",
};

function valorDeEnlace({ tipo, url }: EnlacePerfil) {
  if (!url.startsWith(PREFIJOS[tipo])) return url;
  const resto = url.slice(PREFIJOS[tipo].length);
  if (tipo === "web") return resto.replace(/\/$/, "");
  return /[/?#]/.test(resto) ? url : decodeURIComponent(resto);
}

export function FormularioEditarPerfil({
  token,
  perfil,
  onGuardado,
}: {
  token: string | null;
  perfil: MiPerfil;
  onGuardado: (nombre: string) => void;
}) {
  const noAutofill = useNoAutofill();
  const [nombre, setNombre] = useState(perfil.nombre);
  const [apodo, setApodo] = useState(perfil.apodo ?? "");
  const [presentacion, setPresentacion] = useState(perfil.presentacion ?? "");
  const [enlaces, setEnlaces] = useState(() =>
    (perfil.enlaces ?? []).map((e) => ({ tipo: e.tipo, valor: valorDeEnlace(e) })),
  );
  const [musicaUrl, setMusicaUrl] = useState(perfil.musica?.url ?? "");
  // La vista previa recuerda de qué enlace es, para no mostrar la de uno anterior.
  const [vista, setVista] = useState<{ de: string; musica?: MusicaPerfil; error?: string } | null>(
    perfil.musica ? { de: perfil.musica.url, musica: perfil.musica } : null,
  );
  const [eligiendoRed, setEligiendoRed] = useState(false);
  const [recienAgregado, setRecienAgregado] = useState<TipoEnlace | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [grupo, setGrupo] = useState<GrupoPerfil>(perfil.grupo ?? GRUPO_VACIO);
  const [subiendoInsignia, setSubiendoInsignia] = useState(false);

  const enlaceMusica = musicaUrl.trim();

  useEffect(() => {
    if (!enlaceMusica || vista?.de === enlaceMusica) return;
    const espera = setTimeout(() => {
      vistaMusica(enlaceMusica, token).then(
        (musica) => setVista({ de: enlaceMusica, musica }),
        (err) =>
          setVista({
            de: enlaceMusica,
            error: err instanceof ApiError ? err.message : "No se pudo revisar el enlace.",
          }),
      );
    }, 700);
    return () => clearTimeout(espera);
  }, [enlaceMusica, token, vista?.de]);

  const previa = enlaceMusica && vista?.de === enlaceMusica ? vista : null;

  const bloqueadoHasta = perfil.nombreEditableDesde
    ? new Date(perfil.nombreEditableDesde).toLocaleDateString("es-CL", { day: "numeric", month: "long" })
    : null;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando || subiendoInsignia) return;
    setError("");
    setGuardando(true);
    try {
      const guardado = await editarPerfil(
        { nombre, apodo, presentacion, enlaces, musicaUrl: enlaceMusica },
        token,
      );
      if (JSON.stringify(grupo) !== JSON.stringify(perfil.grupo ?? GRUPO_VACIO)) await guardarGrupo(grupo, token);
      onGuardado(guardado.nombre);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron guardar los cambios.");
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3">
      <div className="flex justify-center">
        <Avatar fotoUrl={perfil.fotoUrl} nombre={perfil.nombre} tamano={96} />
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold text-text-primary">Nombre</span>
        <input
          type="text"
          autoComplete="off"
          {...noAutofill}
          readOnly={noAutofill.readOnly || bloqueadoHasta !== null}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={30}
          required
          className={`${CAMPO} ${bloqueadoHasta ? "opacity-60" : ""}`}
        />
        <span className="text-xs text-text-muted">
          {bloqueadoHasta
            ? `Podrás cambiarlo de nuevo el ${bloqueadoHasta}.`
            : "No se puede repetir. Puedes cambiarlo cada 30 días."}
        </span>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold text-text-primary">Apodo (opcional)</span>
        <input
          type="text"
          autoComplete="off"
          {...noAutofill}
          value={apodo}
          onChange={(e) => setApodo(e.target.value)}
          maxLength={30}
          className={CAMPO}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="flex items-baseline justify-between">
          <span className="text-[13px] font-semibold text-text-primary">Presentación</span>
          <span className="text-[11px] text-text-muted">{presentacion.length}/150</span>
        </span>
        <textarea
          {...noAutofill}
          value={presentacion}
          onChange={(e) => setPresentacion(e.target.value)}
          maxLength={150}
          rows={3}
          className={`${CAMPO} resize-none`}
        />
      </label>

      <MiGrupo
        token={token}
        ciudad={perfil.ciudad}
        grupo={grupo}
        claseCampo={CAMPO}
        onCambiar={(cambios) => setGrupo((actual) => ({ ...actual, ...cambios }))}
        onSubiendo={setSubiendoInsignia}
      />

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold text-text-primary">Redes y enlaces</span>
        {enlaces.map((enlace) => {
          const red = REDES_PERFIL.find((r) => r.tipo === enlace.tipo)!;
          return (
            <div key={enlace.tipo} className={`${CAMPO} flex items-center gap-3`}>
              <red.Icono size={20} className="shrink-0 text-text-accent" aria-hidden="true" />
              <input
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                autoFocus={recienAgregado === enlace.tipo}
                aria-label={red.nombre}
                placeholder={red.ejemplo}
                value={enlace.valor}
                onChange={(e) =>
                  setEnlaces((lista) =>
                    lista.map((x) => (x.tipo === enlace.tipo ? { ...x, valor: e.target.value } : x)),
                  )
                }
                maxLength={200}
                className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none"
              />
              <button
                type="button"
                aria-label={`Quitar ${red.nombre}`}
                onClick={() => setEnlaces((lista) => lista.filter((x) => x.tipo !== enlace.tipo))}
                className="shrink-0 text-text-muted"
              >
                <IconX size={16} />
              </button>
            </div>
          );
        })}
        {enlaces.length < REDES_PERFIL.length && (
          <button
            type="button"
            onClick={() => setEligiendoRed(true)}
            className="flex items-center justify-center gap-2 rounded-app border border-dashed border-border py-2.5 text-sm font-semibold text-text-accent"
          >
            <IconPlus size={16} /> Agregar enlace
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold text-text-primary">Música favorita</span>
        <div className={`${CAMPO} flex items-center gap-2`}>
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            aria-label="Enlace de tu canción favorita"
            placeholder="Pega un enlace de Spotify o YouTube"
            value={musicaUrl}
            onChange={(e) => setMusicaUrl(e.target.value)}
            maxLength={300}
            className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none"
          />
          {musicaUrl && (
            <button
              type="button"
              aria-label="Quitar canción"
              onClick={() => setMusicaUrl("")}
              className="shrink-0 text-text-muted"
            >
              <IconX size={16} />
            </button>
          )}
        </div>
        {previa?.error && <p className="text-xs text-fill-warning">{previa.error}</p>}
        {previa?.musica && (
          <div className="card flex items-center gap-3 p-3">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px] bg-fill-primary text-on-primary">
              <IconMusic size={28} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-text-primary">
                {previa.musica.titulo ?? "Mi canción favorita"}
              </p>
              <p className="flex items-center gap-1 text-xs text-text-muted">
                <IconoPlataforma plataforma={previa.musica.plataforma} />
                {previa.musica.plataforma}
              </p>
            </div>
            <a
              href={previa.musica.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Escuchar"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fill-primary text-on-primary"
            >
              <IconPlayerPlayFilled size={18} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-fill-warning">{error}</p>}

      {/* El margen deja libre el botón redondo del Mapa. */}
      <button type="submit" disabled={guardando || subiendoInsignia} className="btn-hero mb-16 rounded-app py-2.5 text-sm disabled:opacity-60">
        {guardando ? "Guardando..." : "Guardar cambios"}
      </button>

      {eligiendoRed && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => setEligiendoRed(false)}>
          <div
            className="card mx-auto flex w-full max-w-md flex-col px-4 pb-24 pt-3"
            style={{ borderRadius: "22px 22px 0 0" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2">
              <h2 className="text-base font-semibold text-text-accent">Agregar enlace</h2>
              <button type="button" aria-label="Cerrar" onClick={() => setEligiendoRed(false)} className="text-text-secondary">
                <IconX size={18} />
              </button>
            </div>
            {REDES_PERFIL.map((red) => {
              const agregado = enlaces.some((x) => x.tipo === red.tipo);
              return (
                <button
                  key={red.tipo}
                  type="button"
                  disabled={agregado}
                  onClick={() => {
                    setEnlaces((lista) => [...lista, { tipo: red.tipo, valor: "" }]);
                    setRecienAgregado(red.tipo);
                    setEligiendoRed(false);
                  }}
                  className="flex items-center gap-3 border-t border-border py-3 text-left text-sm text-text-primary"
                >
                  <red.Icono size={22} className="shrink-0 text-text-accent" aria-hidden="true" />
                  <span className="flex-1">{red.nombre}</span>
                  <span className="text-xs text-text-muted">{agregado ? "Agregado" : "Agregar"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </form>
  );
}
