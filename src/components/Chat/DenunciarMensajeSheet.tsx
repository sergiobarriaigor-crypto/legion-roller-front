"use client";

import { useState } from "react";
import { IconCheck, IconX } from "@tabler/icons-react";
import { denunciarMensaje, mensajeDeError, MOTIVOS, type MotivoId } from "@/lib/convivencia";

// «Denunciar mensaje» del chat grupal. La denuncia solo llega a una cola privada
// de los moderadores: no oculta ni sanciona nada por sí sola, y la otra
// persona nunca ve quién denunció.
export function DenunciarMensajeSheet({
  mensajeId,
  autorNombre,
  token,
  onCerrar,
  que,
  enviarDenuncia,
}: {
  mensajeId: number;
  autorNombre: string;
  token: string;
  onCerrar: () => void;
  // Para reutilizarla con publicaciones, comentarios, historias y perfiles:
  // `que` es lo denunciado («Publicación», «Perfil»…) y `enviarDenuncia` la ruta a usar.
  que?: string;
  enviarDenuncia?: (motivo: MotivoId, detalle: string | undefined) => Promise<unknown>;
}) {
  const nombreDeLoDenunciado = que ?? "Mensaje";
  const [motivo, setMotivo] = useState<MotivoId | null>(null);
  const [detalle, setDetalle] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);

  const puedeEnviar = !!motivo && (motivo !== "otro" || detalle.trim().length >= 3);

  async function enviar() {
    if (!motivo || !puedeEnviar) return;
    setEnviando(true);
    setError("");
    try {
      if (enviarDenuncia) await enviarDenuncia(motivo, detalle.trim() || undefined);
      else await denunciarMensaje(mensajeId, motivo, detalle.trim() || undefined, token);
      setListo(true);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50" data-no-swipe>
      <div className="absolute inset-0 bg-black/75" onClick={onCerrar} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface-2 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
        {listo ? (
          <>
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <IconCheck size={36} className="text-text-accent" />
              <h2 className="text-base font-bold text-text-primary">Gracias por avisar</h2>
              <p className="text-sm text-text-secondary">
                Una persona del equipo lo revisará. {autorNombre} no verá quién lo denunció.
              </p>
            </div>
            <button type="button" onClick={onCerrar} className="btn-hero rounded-app px-4 py-3 text-sm">
              Cerrar
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-text-primary">¿Qué pasó?</h2>
                <p className="text-xs text-text-secondary">
                  {nombreDeLoDenunciado} de {autorNombre}
                </p>
              </div>
              <button type="button" onClick={onCerrar} aria-label="Cerrar" className="shrink-0 text-text-secondary">
                <IconX size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {MOTIVOS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMotivo(m.id)}
                  className={`rounded-app border px-3 py-2.5 text-left text-sm ${
                    motivo === m.id
                      ? "border-text-accent bg-bg-accent text-text-primary"
                      : "border-border text-text-primary"
                  }`}
                >
                  {m.nombre}
                </button>
              ))}
            </div>

            {motivo === "otro" && (
              <textarea
                value={detalle}
                onChange={(e) => setDetalle(e.target.value)}
                maxLength={200}
                rows={2}
                placeholder="Cuéntanos brevemente qué pasó"
                className="rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
              />
            )}

            {error && <p className="text-xs text-fill-warning">{error}</p>}

            <button
              type="button"
              onClick={enviar}
              disabled={!puedeEnviar || enviando}
              className="btn-hero rounded-app px-4 py-3 text-sm disabled:opacity-50"
            >
              {enviando ? "Enviando..." : "Enviar denuncia"}
            </button>
            <p className="text-center text-xs text-text-muted">
              {autorNombre} no verá quién denunció. Nada se sanciona sin que una persona del equipo lo revise.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
