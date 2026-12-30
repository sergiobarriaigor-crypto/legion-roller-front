import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandSpotify,
  IconBrandTiktok,
  IconBrandYoutube,
  IconMusic,
  IconWorld,
} from "@tabler/icons-react";
import type { TipoEnlace } from "@/lib/perfil";

export const REDES_PERFIL: { tipo: TipoEnlace; nombre: string; Icono: typeof IconWorld; ejemplo: string }[] = [
  { tipo: "instagram", nombre: "Instagram", Icono: IconBrandInstagram, ejemplo: "Tu usuario o la dirección" },
  { tipo: "facebook", nombre: "Facebook", Icono: IconBrandFacebook, ejemplo: "Tu usuario o la dirección" },
  { tipo: "youtube", nombre: "YouTube", Icono: IconBrandYoutube, ejemplo: "Tu canal o la dirección" },
  { tipo: "tiktok", nombre: "TikTok", Icono: IconBrandTiktok, ejemplo: "Tu usuario o la dirección" },
  { tipo: "web", nombre: "Página web", Icono: IconWorld, ejemplo: "www.mipagina.cl" },
];

export function IconoPlataforma({ plataforma }: { plataforma: string }) {
  if (plataforma === "Spotify") return <IconBrandSpotify size={14} aria-hidden="true" />;
  if (plataforma === "YouTube") return <IconBrandYoutube size={14} aria-hidden="true" />;
  return <IconMusic size={14} aria-hidden="true" />;
}
