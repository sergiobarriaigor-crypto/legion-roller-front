"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { VisorHistorias } from "@/components/Historias/VisorHistorias";
import { listarHistorias, type GrupoHistorias } from "@/lib/historias";

// Foto de la cabecera del perfil (propio o de otro miembro). Si esa persona
// tiene historias activas, la foto lleva un aro (dorado = hay sin ver, gris =
// ya las viste) y al tocarla se abren sus historias en el mismo visor del feed.
// Sin historias se ve igual que antes. Usa la misma lista del feed de Post
// (`listarHistorias`): no muestra nada que el feed no muestre ya.
export function FotoPerfilHistorias({
  token,
  miembroId,
  fotoUrl,
  nombre,
  tamano,
  alTocarSinHistorias,
  children,
}: {
  token: string | null;
  miembroId: number;
  fotoUrl: string | null;
  nombre: string;
  tamano: number;
  // Solo el perfil propio lo usa: sin historias, tocar la foto abre las opciones de foto.
  alTocarSinHistorias?: () => void;
  // Para superponer botones (el «+» de cambiar foto).
  children?: ReactNode;
}) {
  const [grupos, setGrupos] = useState<GrupoHistorias[]>([]);
  const [verHistorias, setVerHistorias] = useState(false);

  async function cargar() {
    if (!token) return;
    try {
      setGrupos(await listarHistorias(token));
    } catch {
      // silencioso: sin la lista, la foto se ve como siempre
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, miembroId]);

  const grupo = grupos.find((g) => g.autorId === miembroId && g.historias.length > 0) ?? null;

  const fotoLisa = fotoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fotoUrl}
      alt={nombre}
      className="rounded-full border-2 border-border-accent object-cover"
      style={{ width: tamano, height: tamano }}
    />
  ) : (
    <div
      className="flex items-center justify-center rounded-full border-2 border-border-accent bg-bg-accent text-2xl font-semibold text-text-accent"
      style={{ width: tamano, height: tamano }}
    >
      {nombre.charAt(0).toUpperCase()}
    </div>
  );

  return (
    <div className="relative shrink-0" style={{ width: tamano, height: tamano }}>
      {grupo ? (
        <button
          type="button"
          onClick={() => setVerHistorias(true)}
          aria-label={`Ver historias de ${nombre}`}
          className="block rounded-full"
        >
          <Avatar
            fotoUrl={fotoUrl}
            nombre={nombre}
            tamano={tamano}
            anillo={grupo.vistoCompleto ? "visto" : "dorado"}
          />
        </button>
      ) : alTocarSinHistorias ? (
        <button type="button" onClick={alTocarSinHistorias} aria-label="Cambiar foto de perfil" className="block rounded-full">
          {fotoLisa}
        </button>
      ) : (
        fotoLisa
      )}
      {children}

      {verHistorias && grupo && (
        <VisorHistorias
          grupos={[grupo]}
          indiceInicial={0}
          token={token}
          onClose={() => {
            setVerHistorias(false);
            cargar();
          }}
        />
      )}
    </div>
  );
}
