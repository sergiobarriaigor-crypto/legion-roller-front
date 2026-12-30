"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronLeft } from "@tabler/icons-react";
import { FormularioEditarPerfil } from "@/components/Perfil/FormularioEditarPerfil";
import { useSession } from "@/context/SessionContext";
import { apiGet, ApiError } from "@/lib/api";
import type { MiPerfil } from "@/lib/perfil";

// Perfil › Editar perfil. Pantalla propia: así el botón «atrás» del teléfono
// vuelve al perfil.
export default function EditarPerfilPage() {
  const router = useRouter();
  const { sesion, actualizarNombre } = useSession();
  const token = sesion?.token ?? null;
  const [perfil, setPerfil] = useState<MiPerfil | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    apiGet<MiPerfil>("/perfil/mio", token).then(setPerfil, (err) =>
      setError(err instanceof ApiError ? err.message : "No se pudo cargar tu perfil."),
    );
  }, [token]);

  function volver() {
    if (window.history.length > 1) router.back();
    else router.replace("/perfil");
  }

  return (
    <div className="flex flex-col gap-3" data-no-swipe>
      <div className="flex items-center gap-2">
        <button type="button" onClick={volver} aria-label="Volver" className="-ml-1 text-text-secondary">
          <IconChevronLeft size={22} />
        </button>
        <h1 className="text-base font-semibold text-text-accent">Editar perfil</h1>
      </div>
      {error && <p className="text-sm text-fill-warning">{error}</p>}
      {!perfil && !error && <p className="text-sm text-text-secondary">Cargando...</p>}
      {perfil && (
        <FormularioEditarPerfil
          token={token}
          perfil={perfil}
          onGuardado={(nombre) => {
            actualizarNombre(nombre);
            volver();
          }}
        />
      )}
    </div>
  );
}
