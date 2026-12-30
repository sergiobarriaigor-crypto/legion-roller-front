"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconSearch, IconX } from "@tabler/icons-react";
import { Avatar } from "@/components/Avatar";
import { apiGet } from "@/lib/api";
import { useNoAutofill } from "@/lib/useNoAutofill";

interface MiembroSimple {
  id: number;
  nombre: string;
  fotoUrl: string | null;
}

const MAXIMO_RESULTADOS = 20;

// "Sofía" se encuentra escribiendo "sofia".
const sinAcentos = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

// Buscador de personas del Perfil: al tocar a alguien se abre su perfil, desde
// donde se le puede escribir, denunciar o bloquear. Usa la misma lista que Chat
// para iniciar conversaciones, que ya deja fuera a quienes están bloqueados.
export function BuscarPatinadores({ token, miId }: { token: string | null; miId: number }) {
  const router = useRouter();
  const [miembros, setMiembros] = useState<MiembroSimple[] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [fallo, setFallo] = useState(false);
  const noAutofill = useNoAutofill();

  // La lista se pide recién cuando la persona toca el buscador.
  function cargar() {
    if (miembros || !token) return;
    setFallo(false);
    apiGet<MiembroSimple[]>("/chat/miembros", token)
      .then(setMiembros)
      .catch(() => setFallo(true));
  }

  const buscado = sinAcentos(busqueda);
  const encontrados =
    buscado && miembros
      ? miembros
          .filter((m) => m.id !== miId && sinAcentos(m.nombre).includes(buscado))
          .slice(0, MAXIMO_RESULTADOS)
      : [];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 rounded-full border border-border bg-surface-2 px-4 py-2">
        <IconSearch size={16} className="shrink-0 text-text-muted" aria-hidden="true" />
        <input
          autoComplete="off"
          {...noAutofill}
          value={busqueda}
          onFocus={() => {
            noAutofill.onFocus();
            cargar();
          }}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar patinadores"
          aria-label="Buscar patinadores"
          className="w-full bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda("")}
            aria-label="Borrar búsqueda"
            className="shrink-0 text-text-muted"
          >
            <IconX size={16} />
          </button>
        )}
      </div>

      {buscado && (
        <div className="card flex flex-col px-3 py-1">
          {fallo && <p className="py-2 text-sm text-fill-warning">No se pudo buscar. Toca el buscador de nuevo.</p>}
          {!fallo && !miembros && <p className="py-2 text-sm text-text-muted">Buscando...</p>}
          {miembros && encontrados.length === 0 && (
            <p className="py-2 text-sm text-text-muted">Sin resultados.</p>
          )}
          {encontrados.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => router.push(`/perfil/${m.id}?volver=${encodeURIComponent("/perfil")}`)}
              className="flex items-center gap-3 py-2 text-left"
            >
              <Avatar fotoUrl={m.fotoUrl} nombre={m.nombre} tamano={36} />
              <span className="min-w-0 flex-1 truncate text-sm text-text-primary">{m.nombre}</span>
              <span aria-hidden className="text-text-muted">
                ›
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
