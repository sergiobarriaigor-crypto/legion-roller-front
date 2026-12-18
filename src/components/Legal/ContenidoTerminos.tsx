import { SeccionLegal } from "./SeccionLegal";

const CORREO_CONTACTO = "sergio.barria.igor@gmail.com";

export const ACTUALIZACION_TERMINOS = "18 de diciembre de 2026";

// Términos y normas de convivencia. Lo usan la página /terminos y la ventana que se abre desde
// el registro.
export function ContenidoTerminos() {
  return (
    <>
      <SeccionLegal titulo="Qué es Legión Roller">
        <p>
          Legión Roller es una comunidad de patinaje de Puerto Montt, Chile. Esta app busca que las
          personas que patinan se conecten con otros patinadores y compartan sus experiencias y
          conocimientos del mundo del patín: rutas, técnicas, consejos y rodadas.
        </p>
        <p>
          La app no es solo para integrantes de la Legión: también puede participar gente de otras
          comunidades de patinaje y patinadores independientes. Al registrarte y usarla aceptas
          estos términos y las normas de convivencia de abajo.
        </p>
        <p>
          Tu registro lo revisa y aprueba un administrador. Usa datos reales y una sola cuenta por
          persona. Si eres menor de edad, debes contar con el conocimiento de un adulto responsable.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Tu cuenta">
        <p>
          Eres responsable de tu contraseña y de lo que se haga con tu cuenta. No la compartas. Si
          crees que alguien la usó sin permiso, avísanos de inmediato al correo de contacto.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Lo que publicas">
        <p>
          Eres responsable de lo que publicas: fotos, videos, textos, mensajes, comentarios, rutas
          y avisos del mapa. Solo sube contenido tuyo o que tengas permiso de usar, y no publiques
          fotos o datos de otras personas sin que lo sepan y estén de acuerdo.
        </p>
        <p>
          Conservas tus derechos sobre tu contenido. Nos autorizas a mostrarlo dentro de la app a
          otros integrantes o a la persona destinataria, según dónde lo publiques, mientras siga
          publicado.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Normas de convivencia">
        <p>Está prohibido:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Acosar, insultar, amenazar o discriminar a otras personas.</li>
          <li>Publicar contenido sexual, violento o que incite a hacerse daño o a dañar a otros.</li>
          <li>
            Compartir datos de otras personas sin su permiso (dirección, teléfono, correo, dónde
            están).
          </li>
          <li>Hacerte pasar por otra persona o crear cuentas falsas.</li>
          <li>Publicar spam, publicidad no autorizada o contenido engañoso.</li>
          <li>Subir contenido ilegal o que infrinja derechos de otras personas.</li>
          <li>Activar alertas SOS o avisos del mapa falsos, o abusar de las funciones de la app.</li>
        </ul>
      </SeccionLegal>

      <SeccionLegal titulo="Moderación y sanciones">
        <p>
          Los administradores pueden ocultar o eliminar contenido que incumpla estas normas y, según
          la gravedad, dar una advertencia, suspender la cuenta por un tiempo o eliminarla. Nada se
          sanciona de forma automática: siempre lo revisa una persona.
        </p>
        <p>
          Si ves contenido que incumple estas normas, usa la opción de denuncia donde esté
          disponible (mensajes del chat, avisos del mapa, rutas) o escríbenos al correo de
          contacto.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Seguridad al patinar y ubicación">
        <p>
          Patinar tiene riesgos. Usas la app y participas en las rodadas bajo tu propia
          responsabilidad: respeta las normas de tránsito y de los espacios públicos, y usa tus
          protecciones.
        </p>
        <p>
          El botón SOS avisa a integrantes que estén cerca, pero no reemplaza a los servicios de
          emergencia ni garantiza que alguien llegue. En Chile: ambulancia 131, Carabineros 133 y
          Bomberos 132.
        </p>
        <p>
          Tu ubicación en vivo se muestra a otros integrantes solo mientras patinas o vas en ruta, y
          puedes ocultarte del mapa desde tu perfil. Más detalle en la Política de Privacidad.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Disponibilidad y cambios">
        <p>
          La app se entrega tal como está, sin garantía de que funcione siempre sin interrupciones.
          Podemos cambiar, suspender o mejorar funciones. Si cambiamos estos términos, publicaremos
          la nueva versión en esta página con su fecha.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Eliminar tu cuenta">
        <p>
          Puedes eliminar tu cuenta cuando quieras desde Perfil › ⓘ › Eliminar mi cuenta, con tu
          contraseña. La página «Eliminar cuenta» explica qué se borra y qué se conserva.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Contacto y ley aplicable">
        <p>
          Para cualquier duda, denuncia o consulta sobre estos términos, escríbenos a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>
          . Estos términos se rigen por las leyes de Chile.
        </p>
      </SeccionLegal>
    </>
  );
}