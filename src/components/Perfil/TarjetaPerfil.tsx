import { IconMusic, IconPlayerPlayFilled } from "@tabler/icons-react";
import type { EnlacePerfil, MusicaPerfil } from "@/lib/perfil";
import { IconoPlataforma, REDES_PERFIL } from "./iconosPerfil";

// Canción favorita arriba y redes abajo, en una sola tarjeta. Todo se abre
// fuera de la app. Si la persona no puso nada, no se muestra.
export function TarjetaPerfil({
  musica,
  enlaces = [],
}: {
  musica?: MusicaPerfil | null;
  enlaces?: EnlacePerfil[];
}) {
  if (!musica && enlaces.length === 0) return null;

  return (
    <div className="card flex flex-col px-3 py-2.5">
      {musica && (
        <a href={musica.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3">
          <IconMusic size={18} className="shrink-0 text-text-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
            {musica.titulo ?? "Mi canción favorita"}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs text-text-muted">
            <IconoPlataforma plataforma={musica.plataforma} />
            {musica.plataforma}
          </span>
          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-fill-primary text-on-primary">
            <IconPlayerPlayFilled size={14} aria-hidden="true" />
          </span>
        </a>
      )}

      {musica && enlaces.length > 0 && <div className="my-2.5 border-t border-border" />}

      {enlaces.length > 0 && (
        <div className="flex gap-2">
          {enlaces.map((enlace) => {
            const red = REDES_PERFIL.find((r) => r.tipo === enlace.tipo);
            // Solo direcciones https, aunque el dato venga raro.
            if (!red || !enlace.url.startsWith("https://")) return null;
            return (
              <a
                key={enlace.tipo}
                href={enlace.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={red.nombre}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-2 text-text-accent"
              >
                <red.Icono size={18} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
