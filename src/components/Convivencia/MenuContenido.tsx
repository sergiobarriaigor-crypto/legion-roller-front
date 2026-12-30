"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IconBan, IconCheck, IconDots, IconFlag, IconX } from "@tabler/icons-react";
import { DenunciarMensajeSheet } from "@/components/Chat/DenunciarMensajeSheet";
import { useSession } from "@/context/SessionContext";
import { bloquearPersona } from "@/lib/bloqueos";
import { denunciarContenido, mensajeDeError, type TipoContenido } from "@/lib/convivencia";

const ETIQUETA: Record<TipoContenido, { que: string; accion: string }> = {
  post: { que: "Publicación", accion: "Denunciar publicación" },
  comentario_post: { que: "Comentario", accion: "Denunciar comentario" },
  historia: { que: "Historia", accion: "Denunciar historia" },
  comentario_historia: { que: "Comentario", accion: "Denunciar comentario" },
  perfil: { que: "Perfil", accion: "Denunciar perfil" },
};

interface Props {
  tipo: TipoContenido;
  contenidoId: number;
  autorId: number;
  autorNombre: string;
  // Cuando la persona queda bloqueada: la pantalla quita lo suyo de inmediato.
  onBloqueado?: (autorId: number) => void;
  // Para verlo sobre fondos oscuros (visor de historias) o dentro de líneas apretadas.
  tamano?: number;
  className?: string;
  // Avisa si el menú o alguna de sus hojas está abierto (el visor de historias se pausa).
  alCambiarAbierto?: (abierto: boolean) => void;
}

// Botón «⋯» con «Denunciar» y «Bloquear» para lo que publica otra persona
// (publicación, comentario, historia o perfil). Para lo propio no aparece.
export function MenuContenido({
  tipo,
  contenidoId,
  autorId,
  autorNombre,
  onBloqueado,
  tamano = 34,
  className,
  alCambiarAbierto,
}: Props) {
  const { sesion } = useSession();
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const [hoja, setHoja] = useState<"denunciar" | "bloquear" | null>(null);

  const abierto = menu !== null || hoja !== null;
  useEffect(() => {
    alCambiarAbierto?.(abierto);
    // Al cerrarse o desmontarse, nunca queda nada pausado por culpa de este menú.
    return () => alCambiarAbierto?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const puede = (sesion?.rol === "usuario" || sesion?.rol === "admin") && sesion.id !== autorId;
  if (!puede || !sesion?.token) return null;
  const token: string = sesion.token;
  const textos = ETIQUETA[tipo];

  function abrirMenu(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
  }

  return (
    <>
      <button
        type="button"
        onClick={abrirMenu}
        aria-label="Más opciones"
        aria-haspopup="menu"
        style={{ width: tamano, height: tamano }}
        className={`flex shrink-0 items-center justify-center rounded-full border border-border text-text-secondary ${className ?? ""}`}
      >
        <IconDots size={18} />
      </button>

      {menu &&
        createPortal(
          <Aislar><div className="fixed inset-0 z-50" data-no-swipe onClick={() => setMenu(null)}>
            <div
              role="menu"
              style={{ top: menu.top, right: menu.right }}
              className="absolute w-[170px] overflow-hidden rounded-app border border-border bg-surface-2 shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                role="menuitem"
                aria-label={textos.accion}
                onClick={() => {
                  setMenu(null);
                  setHoja("denunciar");
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left text-sm text-text-primary"
              >
                <IconFlag size={18} className="shrink-0 text-red-400" />
                Denunciar
              </button>
              <button
                type="button"
                role="menuitem"
                aria-label={`Bloquear a ${autorNombre}`}
                onClick={() => {
                  setMenu(null);
                  setHoja("bloquear");
                }}
                className="flex w-full items-center gap-2.5 border-t border-border px-3.5 py-3 text-left text-sm text-text-primary"
              >
                <IconBan size={18} className="shrink-0 text-red-400" />
                Bloquear
              </button>
            </div>
          </div></Aislar>,
          document.body,
        )}

      {hoja === "denunciar" &&
        createPortal(
          <Aislar><DenunciarMensajeSheet
            mensajeId={contenidoId}
            autorNombre={autorNombre}
            token={token}
            que={textos.que}
            enviarDenuncia={(motivo, detalle) => denunciarContenido(tipo, contenidoId, motivo, detalle, token)}
            onCerrar={() => setHoja(null)}
          /></Aislar>,
          document.body,
        )}

      {hoja === "bloquear" &&
        createPortal(
          <Aislar><HojaBloquear
            autorId={autorId}
            autorNombre={autorNombre}
            token={token}
            onCerrar={(bloqueado) => {
              setHoja(null);
              if (bloqueado) onBloqueado?.(autorId);
            }}
          /></Aislar>,
          document.body,
        )}
    </>
  );
}

// Los eventos de un portal suben por el árbol de React hasta quien lo abrió. Aquí
// se cortan para que tocar el menú o una hoja no active, por ejemplo, el «mantener
// presionado» o el deslizar para cerrar del visor de historias.
function Aislar({ children }: { children: React.ReactNode }) {
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div
      onPointerDown={parar}
      onPointerUp={parar}
      onPointerMove={parar}
      onPointerCancel={parar}
      onTouchStart={parar}
      onTouchEnd={parar}
      onMouseDown={parar}
      onClick={parar}
    >
      {children}
    </div>
  );
}

// Confirmación antes de bloquear (siempre se pide: nadie bloquea sin querer).
export function HojaBloquear({
  autorId,
  autorNombre,
  token,
  onCerrar,
}: {
  autorId: number;
  autorNombre: string;
  token: string;
  onCerrar: (bloqueado: boolean) => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");

  async function confirmar() {
    setEnviando(true);
    setError("");
    try {
      await bloquearPersona(autorId, token);
      setListo(true);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50" data-no-swipe>
      <div className="absolute inset-0 bg-black/75" onClick={() => onCerrar(listo)} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface-2 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
        {listo ? (
          <>
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <IconCheck size={36} className="text-text-accent" />
              <h2 className="text-base font-bold text-text-primary">Listo, bloqueaste a {autorNombre}</h2>
              <p className="text-sm text-text-secondary">
                Ya no verás lo que publica. Puedes desbloquear cuando quieras en Perfil › ⓘ › Personas bloqueadas.
              </p>
            </div>
            <button type="button" onClick={() => onCerrar(true)} className="btn-hero rounded-app px-4 py-3 text-sm">
              Cerrar
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-text-primary">¿Bloquear a {autorNombre}?</h2>
              <button type="button" onClick={() => onCerrar(false)} aria-label="Cerrar" className="shrink-0 text-text-secondary">
                <IconX size={20} />
              </button>
            </div>
            <p className="text-sm text-text-secondary">
              No verás sus publicaciones, historias ni comentarios, y no podrán escribirse por chat privado.
            </p>
            <p className="text-sm text-text-secondary">
              {autorNombre} no recibe ningún aviso. Puedes desbloquear cuando quieras en{" "}
              <strong className="text-text-primary">Perfil › ⓘ › Personas bloqueadas</strong>.
            </p>
            {error && <p className="text-xs text-fill-warning">{error}</p>}
            <button
              type="button"
              onClick={confirmar}
              disabled={enviando}
              className="rounded-app bg-red-800 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {enviando ? "Bloqueando..." : "Bloquear"}
            </button>
            <button
              type="button"
              onClick={() => onCerrar(false)}
              className="rounded-app border border-border px-4 py-3 text-sm font-semibold text-text-primary"
            >
              Cancelar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
