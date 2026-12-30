import type { Metadata } from "next";
import Link from "next/link";
import { BotonVolver } from "@/components/Legal/BotonVolver";

export const metadata: Metadata = {
  title: "Eliminar cuenta — Legión Roller",
  description:
    "Cómo eliminar tu cuenta de Legión Roller y los datos personales asociados, y qué se borra y qué se conserva.",
};

const CORREO_CONTACTO = "sergio.barria.igor@gmail.com";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="text-base font-semibold text-text-accent">{titulo}</h2>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-text-secondary">
        {children}
      </div>
    </section>
  );
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  return (
    <span className="mr-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-text-primary">
      {children}
    </span>
  );
}

export default function EliminarCuentaPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-10">
      <div className="flex flex-col gap-2">
        <BotonVolver />
        <h1 className="text-xl font-bold text-text-primary">Eliminar tu cuenta</h1>
        <p className="text-xs text-text-muted">Legión Roller</p>
      </div>

      <Seccion titulo="Cómo eliminarla">
        <p>Puedes eliminar tu cuenta tú mismo desde la app, sin pedirle nada a nadie:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Entra a <strong className="text-text-primary">Perfil</strong> y toca el botón{" "}
            <strong className="text-text-primary">ⓘ</strong>.
          </li>
          <li>
            Elige <strong className="text-text-primary">Eliminar mi cuenta</strong>.
          </li>
          <li>Decide si también quieres borrar lo que publicaste, escribe tu contraseña y confirma.</li>
        </ol>
        <p>La cuenta se elimina al tiro y se cierra tu sesión. No se puede deshacer.</p>
        <p>
          Si no puedes entrar a la app, escribe a{" "}
          <a href={`mailto:${CORREO_CONTACTO}?subject=Eliminar%20mi%20cuenta`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>{" "}
          indicando el correo con el que te registraste. Se confirma tu identidad y se elimina la cuenta,
          normalmente en menos de 7 días.
        </p>
      </Seccion>

      <Seccion titulo="Qué se borra y qué se conserva">
        <ul className="space-y-3">
          <li>
            <Etiqueta>Se borra</Etiqueta>
            Tu nombre, foto, correo, teléfono, ciudad y fecha de nacimiento; tu apodo, presentación, redes y canción favorita; tu ubicación en vivo, tus recorridos
            grabados y tus alertas SOS; los avisos del teléfono, tu solicitud de registro, tu negocio de Impulsa,
            tu galería, tu agenda y tus reacciones. Tu contraseña queda inutilizada. Después de eliminar la cuenta
            puedes volver a registrarte con el mismo correo, como una cuenta nueva.
          </li>
          <li>
            <Etiqueta>Tú eliges</Etiqueta>
            Tus publicaciones, comentarios, historias, mensajes de chat, reseñas, reportes del mapa y rutas de la
            comunidad. Si marcas «Borrar también mis publicaciones, comentarios, historias y mensajes», se
            borran junto con sus fotos y videos. Si no, se conservan para no romper las conversaciones de otras
            personas, pero quedan como «Usuario eliminado», sin tu nombre ni tu foto.
          </li>
          <li>
            <Etiqueta>Se conserva</Etiqueta>
            Solo lo que la ley o la seguridad de la comunidad exijan: las denuncias y sanciones de convivencia,
            sin tus datos de contacto.
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="Cuentas de administración">
        <p>
          Las cuentas que administran la app no se pueden eliminar desde la app. Si eres administrador y quieres
          irte, escribe al correo de contacto de arriba.
        </p>
      </Seccion>

      <Seccion titulo="Más información">
        <p>
          Para más detalle sobre qué datos recopila la app y cómo se usan, mira la{" "}
          <Link href="/privacidad" className="text-text-accent underline">
            Política de Privacidad
          </Link>
          .
        </p>
      </Seccion>
    </div>
  );
}
