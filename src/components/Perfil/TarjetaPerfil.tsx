import { IconMusic, IconPlayerPlayFilled } from "@tabler/icons-react";
import type { EnlacePerfil, MusicaPerfil } from "@/lib/perfil";
import { IconoPlataforma, REDES_PERFIL } from "./iconosPerfil";

// El nombre de la cuenta sale de la dirección. Si la dirección no es la de una
// cuenta (un video, una publicación), se muestra el nombre de la red.
function textoEnlace(enlace: EnlacePerfil, nombreRed: string): string {
  try {
    const url = new URL(enlace.url);
    if (enlace.tipo === "web") return url.hostname.replace(/^www\./, "");
    const partes = url.pathname.split("/").filter(Boolean);
    if (partes.length !== 1) return nombreRed;
    const parte = decodeURIComponent(partes[0]);
    if ((enlace.tipo === "youtube" || enlace.tipo === "tiktok") && !parte.startsWith("@")) return nombreRed;
    if (parte.endsWith(".php")) return nombreRed;
    return parte.replace(/^@/, "");
  } catch {
    return nombreRed;
  }
}

// Con tres o más, las redes reparten el ancho: 3 en una línea, 4 en dos y dos,
// 5 en tres y dos. Con una o dos, cada una ocupa solo lo que necesita.
function anchoEnGrilla(total: number, posicion: number): string {
  if (total === 4 || (total === 5 && posicion >= 3)) return "col-span-3";
  return "col-span-2";
}

// Canción favorita en su tarjeta y las redes debajo. Todo se abre fuera de la
// app. Si la persona no puso nada, no se muestra.
export function TarjetaPerfil({
  musica,
  enlaces = [],
}: {
  musica?: MusicaPerfil | null;
  enlaces?: EnlacePerfil[];
}) {
  const redes = enlaces.flatMap((enlace) => {
    const red = REDES_PERFIL.find((r) => r.tipo === enlace.tipo);
    // Solo direcciones https, aunque el dato venga raro.
    return red && enlace.url.startsWith("https://") ? [{ enlace, red }] : [];
  });
  if (!musica && redes.length === 0) return null;

  const repartidas = redes.length >= 3;

  return (
    <div className="flex flex-col gap-2.5">
      {musica && (
        <a href={musica.url} target="_blank" rel="noopener noreferrer" className="card flex items-center gap-3 px-3 py-2.5">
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

      {redes.length > 0 && (
        <div className={repartidas ? "grid grid-cols-6 gap-2" : "flex flex-wrap gap-2"}>
          {redes.map(({ enlace, red }, i) => (
            <a
              key={enlace.tipo}
              href={enlace.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={red.nombre}
              className={`flex h-9 min-w-0 items-center rounded-full border border-border bg-surface-2 text-text-primary ${
                repartidas
                  ? `${anchoEnGrilla(redes.length, i)} justify-center gap-1.5 px-2 text-xs`
                  : "max-w-full gap-2 px-3.5 text-sm"
              }`}
            >
              <red.Icono size={16} className="shrink-0 text-text-accent" aria-hidden="true" />
              <span className="truncate">{textoEnlace(enlace, red.nombre)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
