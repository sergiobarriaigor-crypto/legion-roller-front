import { SeccionLegal } from "./SeccionLegal";

const CORREO_CONTACTO = "sergio.barria.igor@gmail.com";

// Texto de la política de privacidad. Lo usan la página /privacidad y la ventana que se abre
// desde el registro (así quien se registra la lee sin perder lo que ya escribió).
export function ContenidoPrivacidad() {
  return (
    <>
      <SeccionLegal titulo="Quiénes somos">
        <p>
          Legión Roller es una comunidad de patinaje de Puerto Montt, Chile. Esta app busca que las
          personas que patinan se conecten con otros patinadores y compartan sus experiencias y
          conocimientos del mundo del patín. Está abierta a integrantes de la Legión, de otras
          comunidades de patinaje y a patinadores independientes. Esta política explica qué
          información recopilamos de las personas que usan la app, para qué la usamos, con quién se
          comparte y qué derechos tenés sobre tus propios datos.
        </p>
        <p>
          El responsable del tratamiento de tus datos es Sergio Barría, desarrollador y
          administrador de la app. Podés escribirle a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>{" "}
          por cualquier consulta sobre esta política o tus datos.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Qué información recopilamos">
        <p>
          <strong className="text-text-primary">Datos de tu cuenta:</strong> nombre, correo
          electrónico, fecha de nacimiento y contraseña (guardada siempre cifrada, nunca en texto
          plano) al registrarte. Opcionalmente, una foto de perfil, un apodo, una presentación, tus
          redes o página web y el enlace a tu canción favorita; todo lo opcional que pongas en tu
          perfil lo ven los demás integrantes, y puedes cambiarlo o quitarlo en Perfil › Editar
          perfil.
        </p>
        <p>
          <strong className="text-text-primary">Ubicación (GPS):</strong> cuando activás el modo
          &quot;Patinando&quot; o &quot;En Ruta&quot; en el Mapa, la app registra tu posición para
          mostrarte a otros integrantes patinando en el momento, calcular la distancia/velocidad de
          tu recorrido y, si elegís mapearlo, guardar el trazado de la ruta en tu historial. También
          se usa tu ubicación si activás una alerta de emergencia (SOS), para avisar a los
          integrantes que estén cerca tuyo.
        </p>
        <p>
          <strong className="text-text-primary">Cámara y galería:</strong> para subir foto de
          perfil, fotos en publicaciones, historias, mensajes de chat, tu ficha de emprendedor o tu
          galería personal. Solo se accede a la cámara o galería cuando vos elegís subir una foto o
          video — la app nunca activa la cámara por su cuenta.
        </p>
        <p>
          <strong className="text-text-primary">Micrófono:</strong> únicamente si grabás una nota
          de voz en el Chat.
        </p>
        <p>
          <strong className="text-text-primary">Notificaciones push:</strong> un identificador
          técnico de tu dispositivo (o de tu navegador) para poder enviarte avisos —
          mensajes nuevos, rodadas próximas, alertas de emergencia, recordatorios de eventos, etc.
        </p>
        <p>
          <strong className="text-text-primary">Contenido que generás:</strong> mensajes de chat,
          publicaciones, comentarios, reacciones, encuestas y cualquier otro contenido que crees
          dentro de la app.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Ubicación en segundo plano">
        <p>
          Mientras tenés activo el modo &quot;Patinando&quot; o &quot;En Ruta&quot;, la app puede
          seguir registrando tu ubicación aunque la app esté minimizada, para que el trazado de tu
          recorrido no se corte si bajás la pantalla o cambiás de app un momento. Esto funciona
          mediante un servicio en primer plano de Android, que muestra siempre una notificación
          visible mientras está activo (nunca funciona de forma oculta). Podés desactivarlo en
          cualquier momento deteniendo el modo desde el Mapa, o revocando el permiso de ubicación de
          la app desde los ajustes de tu celular.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Reportes del mapa">
        <p>
          Si publicas un aviso en el mapa (un bache, pavimento mojado, etc.) guardamos el lugar del
          aviso, su categoría, tu comentario, la fecha y qué cuenta lo creó, así como las
          confirmaciones y denuncias. Los demás integrantes no ven tu nombre; el equipo moderador sí
          puede consultarlo, y esa consulta queda registrada. La ubicación desde la que reportas se
          usa solo para comprobar la distancia y no se guarda.
        </p>
        <p>
          Los avisos que dejan de estar vigentes salen del mapa y quedan archivados, no se borran. Si
          tu cuenta se elimina, figuran como de «Usuario eliminado».
        </p>
        <p>
          Puedes agregar una foto de respaldo, que es opcional. Antes de subirla se reduce en tu
          teléfono y se eliminan los datos que trae (ubicación, modelo del teléfono y fecha). La ven
          los integrantes al abrir el aviso y el equipo moderador. Se borra 30 días después de que el
          aviso se archive u oculte; el aviso queda sin la foto.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Rutas de la comunidad">
        <p>
          Si publicas uno de tus recorridos como ruta de la comunidad, guardamos una copia del
          trazado, su nombre, descripción, dificultad, superficie y recomendaciones, y qué cuenta la
          publicó. Tu recorrido original no cambia. Siempre se ocultan al menos los primeros y los
          últimos 200 metros del trazado, para no mostrar dónde vives; puedes ocultar más. El
          trazado completo no se comparte con nadie.
        </p>
        <p>
          Un administrador revisa la ruta antes de mostrarla. Una vez publicada, los demás
          integrantes ven tu nombre como autor, la ruta, la foto opcional y las valoraciones y
          comentarios que reciba. Puedes retirarla cuando quieras: sale del mapa y se borra su foto.
          Las valoraciones y comentarios que dejes en rutas de otras personas muestran tu nombre y el
          equipo moderador puede ocultarlos.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Para qué usamos tu información">
        <ul className="list-disc space-y-1 pl-5">
          <li>Crear y proteger tu cuenta, y verificar que sos parte del grupo.</li>
          <li>Mostrar el mapa en vivo con quién está patinando o en ruta cerca tuyo.</li>
          <li>Calcular y guardar tus recorridos, estadísticas y logros.</li>
          <li>Avisar a integrantes cercanos ante una emergencia (SOS).</li>
          <li>Enviarte notificaciones relevantes que vos mismo activaste.</li>
          <li>
            Mostrar tu contenido (fotos, publicaciones, mensajes) al resto del grupo o a la persona
            destinataria, según corresponda.
          </li>
          <li>Que el Admin del grupo pueda moderar la comunidad (aprobar integrantes, gestionar reportes, etc.).</li>
        </ul>
        <p>No usamos tu información para publicidad ni la vendemos a terceros.</p>
      </SeccionLegal>

      <SeccionLegal titulo="Con quién compartimos información">
        <p>
          Tu información se comparte únicamente con los demás integrantes de Legión Roller, dentro
          de los límites normales de la app (por ejemplo, tu ubicación en vivo solo la ven otros
          mientras estás patinando/en ruta; tus mensajes privados solo los ve el destinatario).
        </p>
        <p>Además, usamos estos servicios externos para que la app funcione:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-text-primary">Google Firebase Cloud Messaging</strong>, para
            entregar las notificaciones push a la app instalada en tu celular.
          </li>
          <li>
            <strong className="text-text-primary">Esri y OpenStreetMap</strong>, como proveedores
            de los mapas e imágenes satelitales que se muestran en la app.
          </li>
          <li>
            <strong className="text-text-primary">Vercel y Railway</strong>, como proveedores de
            hosting donde corren la app y el servidor.
          </li>
          <li>
            <strong className="text-text-primary">Spotify, YouTube u otra plataforma de música</strong>:
            si guardas el enlace de una canción, nuestro servidor le pide el nombre a esa plataforma
            enviándole solo el enlace. Al tocar la canción o una red social de un perfil sales de la
            app a ese servicio.
          </li>
        </ul>
        <p>
          Estos servicios procesan datos técnicos (como tu dirección IP o las coordenadas de un mapa
          que pedís ver) según sus propias políticas de privacidad, únicamente para prestar el
          servicio que ofrecen.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Seguridad">
        <p>
          Las contraseñas se guardan siempre cifradas, nunca en texto plano. Las conexiones entre la
          app y el servidor viajan cifradas (HTTPS). El acceso a funciones de administración está
          restringido a las cuentas con rol de Admin.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Cuánto tiempo conservamos tus datos">
        <p>
          Conservamos tu información mientras tu cuenta esté activa. Puedes eliminar tu cuenta tú
          mismo desde Perfil › ⓘ › Eliminar mi cuenta: se borran al tiro tus datos personales, tu
          ubicación, tus recorridos y tus avisos del teléfono, y tú eliges si también se borran tus
          publicaciones, comentarios, historias y mensajes (si no, quedan como «Usuario eliminado»,
          sin tu nombre ni tu foto). Lo mismo ocurre si el Admin elimina tu cuenta, salvo que ahí el
          contenido queda como «Usuario eliminado». Se conservan solo los registros necesarios para
          prevenir abusos, como las denuncias de convivencia, sin tus datos de contacto. Algunos
          contenidos con vigencia limitada por diseño (por ejemplo, mensajes de chat o fotos de
          eventos pasados) se eliminan automáticamente pasado ese plazo.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Tus derechos">
        <p>
          Puedes eliminar tu cuenta tú mismo desde la app. Para acceder a tus datos o corregirlos, o
          si no puedes entrar a la app, escribe a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>
          . También podés revocar los permisos de ubicación, cámara, micrófono o notificaciones
          directamente desde los ajustes de tu celular en cualquier momento — la app seguirá
          funcionando, solo que sin esa función puntual.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Menores de edad">
        <p>
          Legión Roller no está dirigida a menores de 16 años. Para registrarte pedimos tu fecha de
          nacimiento y no aceptamos cuentas de personas menores de esa edad. No recopilamos
          deliberadamente datos de menores de 16 años: si nos enteramos de que una cuenta pertenece
          a alguien menor de esa edad, la eliminamos junto con sus datos.
        </p>
        <p>
          Si crees que una persona menor de 16 años está usando la app, escríbenos a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>
          .
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Cambios a esta política">
        <p>
          Si actualizamos esta política, publicamos la nueva versión en esta misma página con su
          fecha de actualización.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Contacto">
        <p>
          Ante cualquier duda sobre esta política o tus datos, escribinos a{" "}
          <a href={`mailto:${CORREO_CONTACTO}`} className="text-text-accent underline">
            {CORREO_CONTACTO}
          </a>
          .
        </p>
      </SeccionLegal>
    </>
  );
}