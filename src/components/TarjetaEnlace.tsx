import {
  IconBrandInstagram,
  IconBrandWhatsapp,
  IconBrandYoutube,
  IconFileText,
  IconMapPin,
  IconWorld,
} from "@tabler/icons-react";

// Qué es el enlace, según su dirección. Lo que no se reconoce es "Página web".
function describirEnlace(url: URL) {
  const sitio = url.hostname.replace(/^www\./, "").toLowerCase();
  if (sitio === "forms.gle" || (sitio === "docs.google.com" && url.pathname.startsWith("/forms"))) {
    return { sitio, nombre: "Formulario", Icono: IconFileText };
  }
  if (sitio === "wa.me" || sitio.endsWith("whatsapp.com")) {
    return { sitio, nombre: "WhatsApp", Icono: IconBrandWhatsapp };
  }
  if (sitio === "instagram.com") return { sitio, nombre: "Instagram", Icono: IconBrandInstagram };
  if (sitio === "youtube.com" || sitio === "youtu.be" || sitio === "m.youtube.com") {
    return { sitio, nombre: "YouTube", Icono: IconBrandYoutube };
  }
  if (sitio === "maps.app.goo.gl" || sitio === "maps.google.com") {
    return { sitio, nombre: "Ubicación", Icono: IconMapPin };
  }
  return { sitio, nombre: "Página web", Icono: IconWorld };
}

// Tarjeta que reemplaza una dirección escrita en el texto. Al tocarla se abre la
// página (en la app Android, en el navegador del teléfono). Se usan <span> para
// que pueda ir dentro de un párrafo.
export function TarjetaEnlace({ direccion }: { direccion: string }) {
  const href = direccion.startsWith("www.") ? `https://${direccion}` : direccion;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return <>{direccion}</>;
  }
  const { sitio, nombre, Icono } = describirEnlace(url);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="my-2 flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-2.5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-bg-accent text-text-accent">
        <Icono size={20} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-text-primary">{nombre}</span>
        <span className="block truncate text-xs text-text-secondary">{sitio}</span>
      </span>
    </a>
  );
}
