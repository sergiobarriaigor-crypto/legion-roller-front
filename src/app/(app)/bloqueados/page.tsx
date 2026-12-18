"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronLeft } from "@tabler/icons-react";
import { Avatar } from "@/components/Avatar";
import { useSession } from "@/context/SessionContext";
import { desbloquearPersona, personasBloqueadas, type PersonaBloqueada } from "@/lib/bloqueos";
import { mensajeDeError } from "@/lib/convivencia";

function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "short" }).replace(".", "").replace("-", " ");
}

// Perfil › ⓘ › Personas bloqueadas: quién bloqueé y el botón para desbloquear.
export default function BloqueadosPage() {
  const router = useRouter();
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const [lista, setLista] = useState<PersonaBloqueada[] | null>(null);
  const [error, setError] = useState("");
  const [trabajando, setTrabajando] = useState<number | null>(null);

  useEffect(() => {
    if (!token) return;
    personasBloqueadas(token).then(setLista, (e) => setError(mensajeDeError(e)));
  }, [token]);

  async function desbloquear(p: PersonaBloqueada) {
    if (!token) return;
    setTrabajando(p.id);
    setError("");
    try {
      await desbloquearPersona(p.id, token);
      setLista((antes) => antes?.filter((x) => x.id !== p.id) ?? antes);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setTrabajando(null);
    }
  }

  function volver() {
    if (window.history.length > 1) router.back();
    else router.push("/perfil");
  }

  return (
    <div className="flex flex-col gap-3 pb-20">
      <button
        type="button"
        onClick={volver}
        aria-label="Volver"
        className="-ml-1 flex h-9 w-9 items-center justify-center self-start text-text-secondary"
      >
        <IconChevronLeft size={22} />
      </button>
      <h1 className="text-lg font-bold text-text-primary">Personas bloqueadas</h1>

      {error && <p className="text-xs text-fill-warning">{error}</p>}
      {!lista && !error && <p className="text-sm text-text-secondary">Cargando...</p>}
      {lista && lista.length === 0 && <p className="text-sm text-text-secondary">No has bloqueado a nadie.</p>}

      {lista && lista.length > 0 && (
        <ul className="card -mx-4 flex flex-col px-3">
          {lista.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
              <Avatar fotoUrl={p.fotoUrl} nombre={p.nombre} tamano={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-text-primary">{p.nombre}</p>
                <p className="text-xs text-text-muted">Bloqueo del {fechaCorta(p.bloqueadoEn)}</p>
              </div>
              <button
                type="button"
                onClick={() => desbloquear(p)}
                disabled={trabajando === p.id}
                className="shrink-0 rounded-full border border-border-accent px-3 py-1.5 text-xs font-semibold text-text-accent disabled:opacity-50"
              >
                {trabajando === p.id ? "..." : "Desbloquear"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-text-muted">
        Las personas bloqueadas no ven tus publicaciones ni pueden escribirte, y no reciben ningún aviso. Si desbloqueas
        a alguien, todo vuelve a verse.
      </p>
    </div>
  );
}
