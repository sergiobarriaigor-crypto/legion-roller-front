"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconCopy, IconPlus, IconSparkles } from "@tabler/icons-react";
import { EditorEncuadreFoto } from "@/components/EditorEncuadreFoto";
import { ApiError, apiUpload } from "@/lib/api";
import { textoParaIA, type GrupoPerfil } from "@/lib/grupo";
import { useNoAutofill } from "@/lib/useNoAutofill";

function Interruptor({ texto, activo, onCambiar }: { texto: string; activo: boolean; onCambiar: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={() => onCambiar(!activo)}
      className="flex items-center justify-between gap-3 py-1 text-left text-sm text-text-secondary"
    >
      {texto}
      <span
        aria-hidden="true"
        className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 ${activo ? "justify-end bg-fill-primary" : "justify-start bg-border"}`}
      >
        <span className="h-5 w-5 rounded-full bg-white" />
      </span>
    </button>
  );
}

export function MiGrupo({
  token,
  ciudad,
  grupo,
  claseCampo,
  onCambiar,
  onSubiendo,
}: {
  token: string | null;
  ciudad: string | null;
  grupo: GrupoPerfil;
  claseCampo: string;
  onCambiar: (cambios: Partial<GrupoPerfil>) => void;
  // Mientras sube la imagen no se puede guardar el perfil.
  onSubiendo: (subiendo: boolean) => void;
}) {
  const noAutofill = useNoAutofill();
  const inputRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const [verTextoIA, setVerTextoIA] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const textoIA = textoParaIA(grupo.nombre, ciudad);

  async function subir(dataUrl: string) {
    setArchivo(null);
    setError("");
    setSubiendo(true);
    onSubiendo(true);
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const extension = blob.type === "image/png" ? "png" : "webp";
      const { url } = await apiUpload<{ url: string }>("/uploads", blob, token, `insignia.${extension}`);
      onCambiar({ insigniaUrl: url });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
      onSubiendo(false);
    }
  }

  async function copiar() {
    setError("");
    try {
      await navigator.clipboard.writeText(textoIA);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError("No se pudo copiar. Mantén presionado el texto para copiarlo.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-text-primary">Mi grupo (opcional)</span>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          aria-label={grupo.insigniaUrl ? "Cambiar insignia" : "Subir insignia"}
          className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-border text-text-accent disabled:opacity-60"
        >
          {grupo.insigniaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={grupo.insigniaUrl} alt="Insignia de mi grupo" className="h-full w-full object-cover" />
          ) : (
            <IconPlus size={24} aria-hidden="true" />
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <input
            type="text"
            aria-label="Nombre del grupo"
            placeholder="Nombre del grupo"
            autoComplete="off"
            {...noAutofill}
            value={grupo.nombre ?? ""}
            onChange={(e) => onCambiar({ nombre: e.target.value })}
            maxLength={30}
            className={claseCampo}
          />
          <div className="flex gap-4 text-xs font-semibold">
            <button type="button" onClick={() => inputRef.current?.click()} disabled={subiendo} className="text-text-accent underline">
              {subiendo ? "Subiendo..." : grupo.insigniaUrl ? "Cambiar insignia" : "Subir insignia"}
            </button>
            {grupo.insigniaUrl && !subiendo && (
              <button type="button" onClick={() => onCambiar({ insigniaUrl: null })} className="text-text-muted underline">
                Quitar
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-text-muted">
        Imagen cuadrada PNG o JPG, de 500 × 500 o más (ideal 1000 × 1000), con el dibujo al centro, un poco de margen y
        pocas letras grandes. Se recorta en círculo.
      </p>

      <button
        type="button"
        onClick={() => setVerTextoIA((v) => !v)}
        aria-expanded={verTextoIA}
        className="flex items-center gap-1.5 text-xs font-semibold text-text-accent"
      >
        <IconSparkles size={15} aria-hidden="true" />
        ¿No tienes insignia? Créala con IA
      </button>
      {verTextoIA && (
        <div className="card flex flex-col gap-2 p-3">
          <p className="select-text text-xs text-text-secondary">{textoIA}</p>
          <button type="button" onClick={copiar} className="btn-hero flex items-center justify-center gap-1.5 rounded-app py-2 text-sm">
            {copiado ? <IconCheck size={16} aria-hidden="true" /> : <IconCopy size={16} aria-hidden="true" />}
            {copiado ? "Copiado" : "Copiar texto"}
          </button>
          <p className="text-[11px] text-text-muted">
            Pégalo en una aplicación de IA que haga imágenes y cambia lo que está entre [ ]. Revisa que el nombre esté bien
            escrito antes de subirla.
          </p>
        </div>
      )}

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      {grupo.insigniaUrl && (
        <div className="flex flex-col gap-1">
          <Interruptor texto="Usarla en mis fotos y videos" activo={grupo.enContenido} onCambiar={(v) => onCambiar({ enContenido: v })} />
          <Interruptor texto="Mostrarla en Patinadores activos" activo={grupo.enActivos} onCambiar={(v) => onCambiar({ enActivos: v })} />
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const elegido = e.target.files?.[0];
          e.target.value = "";
          if (elegido) setArchivo(elegido);
        }}
      />
      {archivo &&
        createPortal(
          <EditorEncuadreFoto
            archivo={archivo}
            aspecto="circular"
            zoomMinimo={0.5}
            textoConfirmar="Usar esta imagen"
            onConfirmar={subir}
            onCancelar={() => setArchivo(null)}
          />,
          document.body,
        )}
    </div>
  );
}
