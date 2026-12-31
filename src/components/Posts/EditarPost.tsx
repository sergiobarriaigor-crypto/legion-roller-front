"use client";

import { useState } from "react";
import { IconMapPin } from "@tabler/icons-react";
import { SelectorUbicacion } from "@/components/SelectorUbicacion";
import { apiPatch, ApiError } from "@/lib/api";
import { useNoAutofill } from "@/lib/useNoAutofill";
import type { Post } from "@/lib/posts";

// Cambia el título, el texto y el lugar de una publicación propia. La foto o el
// video no se tocan (el carrusel tiene su propio editor).
export function EditarPost({
  post,
  token,
  tituloPredeterminado,
  onCerrar,
  onGuardado,
}: {
  post: Post;
  token: string | null;
  tituloPredeterminado: string;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [titulo, setTitulo] = useState(post.titulo === tituloPredeterminado ? "" : post.titulo);
  const [resena, setResena] = useState(post.resena);
  const [ubicacion, setUbicacion] = useState<string | null>(post.ubicacion);
  const [eligiendoLugar, setEligiendoLugar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const noAutofillTitulo = useNoAutofill();
  const noAutofillResena = useNoAutofill();

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setGuardando(true);
    setError("");
    try {
      await apiPatch(
        `/posts/${post.id}`,
        { titulo: titulo.trim() || tituloPredeterminado, resena: resena.trim(), ubicacion },
        token,
      );
      onGuardado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar.");
      setGuardando(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4" data-no-swipe>
        <form onSubmit={guardar} className="card flex max-h-[85vh] w-full max-w-sm flex-col gap-3 overflow-y-auto p-5">
          <h2 className="text-sm font-semibold text-text-accent">Editar publicación</h2>

          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Título
            <input
              autoComplete="off"
              {...noAutofillTitulo}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ponle un título (opcional)"
              className="w-full rounded-app border border-border bg-transparent px-3 py-2 text-sm font-semibold text-text-primary outline-none placeholder:text-text-muted"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Texto
            <textarea
              autoComplete="off"
              {...noAutofillResena}
              value={resena}
              onChange={(e) => setResena(e.target.value)}
              placeholder="Cuéntanos tu experiencia... (opcional)"
              rows={5}
              className="w-full resize-none rounded-app border border-border bg-transparent px-3 py-2 text-sm text-text-primary outline-none placeholder:text-text-muted"
            />
          </label>

          {ubicacion ? (
            <div className="flex w-fit flex-wrap items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs text-text-secondary">
              <IconMapPin size={14} />
              {ubicacion}
              <button type="button" onClick={() => setEligiendoLugar(true)} className="ml-1 underline">
                Cambiar
              </button>
              <button type="button" onClick={() => setUbicacion(null)} className="text-fill-warning underline">
                Quitar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEligiendoLugar(true)}
              className="flex w-fit items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-text-secondary"
            >
              <IconMapPin size={14} />
              Agregar ubicación
            </button>
          )}

          <p className="text-[11px] text-text-muted">La foto o el video quedan igual.</p>
          {error && <p className="text-xs text-fill-warning">{error}</p>}

          <button
            type="submit"
            disabled={guardando}
            className="btn-hero flex h-[46px] w-full items-center justify-center rounded-[18px] px-4 text-sm disabled:opacity-60"
          >
            {guardando ? "Guardando..." : "Guardar cambios"}
          </button>
          <button type="button" disabled={guardando} onClick={onCerrar} className="text-xs text-text-secondary underline">
            Cancelar
          </button>
        </form>
      </div>

      {eligiendoLugar && (
        <SelectorUbicacion
          onSeleccionar={(nombre) => {
            setUbicacion(nombre);
            setEligiendoLugar(false);
          }}
          onCerrar={() => setEligiendoLugar(false)}
        />
      )}
    </>
  );
}
