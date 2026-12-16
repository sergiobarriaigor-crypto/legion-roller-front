"use client";

import { useState } from "react";
import {
  IconAlignLeft,
  IconPhoto,
  IconRollerSkating,
  IconSparkles,
  IconTargetArrow,
  IconUserPlus,
  IconUsersGroup,
  IconX,
} from "@tabler/icons-react";
import {
  crearActividad,
  COLOR_CATEGORIA,
  MINUTOS_AVISO_CREADOR_VALIDOS,
  type CategoriaActividad,
} from "@/lib/calendario";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { SelectorInvitadosActividad } from "./SelectorInvitadosActividad";
import { ApoyoVisualActividad } from "./ApoyoVisualActividad";

const TIPOS: { categoria: CategoriaActividad; nombre: string; Icono: typeof IconRollerSkating }[] = [
  { categoria: "patinada_libre", nombre: "Patinada", Icono: IconRollerSkating },
  { categoria: "entrenamiento", nombre: "Entreno", Icono: IconTargetArrow },
  { categoria: "reunion", nombre: "Reunión", Icono: IconUsersGroup },
  { categoria: "otros", nombre: "Otro", Icono: IconSparkles },
];

export function CrearActividadModal({
  propioId,
  token,
  fechaInicial,
  onCreada,
  onCerrar,
}: {
  propioId: number | null | undefined;
  token: string | null;
  fechaInicial: string;
  onCreada: () => void;
  onCerrar: () => void;
}) {
  const [categoria, setCategoria] = useState<CategoriaActividad>("patinada_libre");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState(fechaInicial);
  const [hora, setHora] = useState("");
  const [puntoEncuentro, setPuntoEncuentro] = useState("");
  const [invitadosIds, setInvitadosIds] = useState<number[]>([]);
  const [minutosAvisoCreador, setMinutosAvisoCreador] = useState<number>(60);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [musicaId, setMusicaId] = useState<string | null>(null);
  const [verDetalle, setVerDetalle] = useState(false);
  const [mostrarInvitados, setMostrarInvitados] = useState(false);
  const [mostrarApoyoVisual, setMostrarApoyoVisual] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const noAutofillTitulo = useNoAutofill();
  const noAutofillPunto = useNoAutofill();

  const falta = [!titulo.trim() && "el título", !fecha && "la fecha", !hora && "la hora"].filter(
    Boolean,
  );

  async function guardar() {
    if (!token || falta.length > 0) return;
    setGuardando(true);
    setError("");
    try {
      await crearActividad(
        {
          categoria,
          titulo: titulo.trim(),
          descripcion: descripcion.trim() || undefined,
          fecha,
          hora,
          puntoEncuentro: puntoEncuentro.trim() || undefined,
          fotoUrl: fotoUrl ?? undefined,
          musicaId: musicaId ?? undefined,
          minutosAvisoCreador,
          invitadosIds: invitadosIds.length > 0 ? invitadosIds : undefined,
        },
        token,
      );
      onCreada();
    } catch {
      setError("No se pudo crear la actividad. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" onClick={onCerrar}>
      <div
        className="flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-surface-1 px-4 pt-4"
        style={{
          maxHeight: "90dvh",
          overflowY: "auto",
          paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-accent">¿Qué vas a agendar?</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-text-secondary">
            <IconX size={18} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {TIPOS.map(({ categoria: cat, nombre, Icono }) => {
            const elegido = categoria === cat;
            const color = COLOR_CATEGORIA[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoria(cat)}
                aria-pressed={elegido}
                className={`flex flex-col items-center gap-1.5 text-[11px] ${
                  elegido ? "font-bold text-text-primary" : "text-text-secondary"
                }`}
              >
                <span
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border-2"
                  style={{
                    color,
                    backgroundColor: `${color}${elegido ? "47" : "24"}`,
                    borderColor: elegido ? color : "transparent",
                  }}
                >
                  <Icono size={28} stroke={1.7} />
                </span>
                {nombre}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          autoComplete="off"
          {...noAutofillTitulo}
          placeholder="Título"
          value={titulo}
          maxLength={60}
          onChange={(e) => setTitulo(e.target.value)}
          className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
        />

        <div className="flex gap-2">
          <input
            type="date"
            aria-label="Fecha"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="w-1/2 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
          />
          <input
            type="time"
            aria-label="Hora"
            required
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            className="w-1/2 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
          />
        </div>

        <input
          type="text"
          autoComplete="off"
          {...noAutofillPunto}
          placeholder="Punto de encuentro (opcional)"
          value={puntoEncuentro}
          onChange={(e) => setPuntoEncuentro(e.target.value)}
          className="shrink-0 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
        />

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-text-secondary">Avisarme antes</p>
          <div className="flex gap-1.5">
            {MINUTOS_AVISO_CREADOR_VALIDOS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => setMinutosAvisoCreador(min)}
                aria-pressed={minutosAvisoCreador === min}
                className={`rounded-full border px-3 py-1 text-xs ${
                  minutosAvisoCreador === min
                    ? "border-fill-primary bg-fill-primary font-bold text-on-primary"
                    : "border-border text-text-secondary"
                }`}
              >
                {min < 60 ? `${min} min` : `${min / 60} h`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 py-1">
          {[
            {
              nombre: "Invitar",
              Icono: IconUserPlus,
              marca: invitadosIds.length > 0 ? String(invitadosIds.length) : "",
              abrir: () => setMostrarInvitados(true),
            },
            {
              nombre: "Foto y música",
              Icono: IconPhoto,
              marca: fotoUrl ? "✓" : "",
              abrir: () => setMostrarApoyoVisual(true),
            },
            {
              nombre: "Detalle",
              Icono: IconAlignLeft,
              marca: descripcion.trim() ? "✓" : "",
              abrir: () => setVerDetalle((v) => !v),
            },
          ].map(({ nombre, Icono, marca, abrir }) => (
            <button
              key={nombre}
              type="button"
              onClick={abrir}
              className={`flex flex-col items-center gap-1.5 text-[11px] ${
                marca ? "font-bold text-text-primary" : "text-text-secondary"
              }`}
            >
              <span
                className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 text-text-accent"
                style={{
                  borderColor: marca ? "var(--border-accent)" : "rgba(201,154,62,0.4)",
                  backgroundColor: marca ? "rgba(201,154,62,0.22)" : "rgba(201,154,62,0.08)",
                }}
              >
                <Icono size={22} />
                {marca && (
                  <span className="absolute -right-1.5 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-fill-primary px-1 text-[11px] font-bold text-on-primary">
                    {marca}
                  </span>
                )}
              </span>
              {nombre}
            </button>
          ))}
        </div>

        {verDetalle && (
          <textarea
            autoFocus
            placeholder="Descripción (opcional)"
            value={descripcion}
            maxLength={500}
            rows={2}
            onChange={(e) => setDescripcion(e.target.value)}
            className="shrink-0 resize-none rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
          />
        )}

        {error && <p className="text-xs text-fill-warning">{error}</p>}

        <button
          type="button"
          disabled={falta.length > 0 || guardando}
          onClick={guardar}
          className="btn-hero shrink-0 rounded-app px-4 py-3 text-sm font-semibold disabled:opacity-50"
        >
          {guardando ? "Agendando..." : "Agendar"}
        </button>
        {falta.length > 0 && (
          <p className="-mt-1 text-center text-[11px] text-text-secondary">Falta {falta.join(" y ")}.</p>
        )}
      </div>

      {mostrarInvitados && (
        <div onClick={(e) => e.stopPropagation()}>
          <SelectorInvitadosActividad
            propioId={propioId}
            token={token}
            seleccionados={invitadosIds}
            onCambiar={setInvitadosIds}
            onCerrar={() => setMostrarInvitados(false)}
          />
        </div>
      )}

      {mostrarApoyoVisual && (
        <div onClick={(e) => e.stopPropagation()}>
          <ApoyoVisualActividad
            token={token}
            onListo={(url, musica) => {
              setFotoUrl(url);
              setMusicaId(musica);
              setMostrarApoyoVisual(false);
            }}
            onCerrar={() => setMostrarApoyoVisual(false)}
          />
        </div>
      )}
    </div>
  );
}
