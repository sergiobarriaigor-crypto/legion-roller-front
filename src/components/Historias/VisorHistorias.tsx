"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconX,
  IconShare,
  IconVolume,
  IconMessageCircle2,
  IconMessageCircleFilled,
  IconHeart,
  IconHeartFilled,
  IconSend2,
} from "@tabler/icons-react";
import type { EcoEnHistoria, GrupoHistorias } from "@/lib/historias";
import {
  eliminarEcoHistoria,
  marcarVistaHistoria,
  parsearEstiloTexto, MARCA_HISTORIA_DE_RUTA,
  parsearFotosSticker,
  toggleReaccionHistoria,
  MARCO_FOTO_STICKER_DEFECTO,
  DURACION_FOTO_HISTORIA_SEG,
} from "@/lib/historias";
import { obtenerSocket } from "@/lib/socket";
import { tiempoTranscurrido } from "@/lib/tiempo";
import { useSession } from "@/context/SessionContext";
import { Avatar } from "@/components/Avatar";
import { estiloAnclaTexto, estiloVisualTexto } from "@/components/Historias/TextoSobreImagen";
import { estiloVisualMencion } from "@/components/Historias/MencionSobreImagen";
import { ContenidoFotoSticker, estiloVisualFotoSticker } from "@/components/Historias/FotoStickerSobreImagen";
import { PanelSocialHistoria } from "@/components/Historias/PanelSocialHistoria";
import { PanelEcosHistoria } from "@/components/Historias/PanelEcosHistoria";
import { MenuContenido } from "@/components/Convivencia/MenuContenido";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { compartirConLink } from "@/lib/compartir";
import { POSTER_TRANSPARENTE } from "@/lib/videoMiniatura";
import { precargarHistoria } from "@/lib/precargaHistorias";
import { useEnSegundoPlano } from "@/lib/segundoPlano";

const DURACION_FOTO_MS = DURACION_FOTO_HISTORIA_SEG * 1000;
const UMBRAL_SWIPE_CIERRE_PX = 80;
const UMBRAL_HOLD_MS = 200;
const DURACION_BURBUJA_MS = 3000;
const DURACION_SALIDA_BURBUJA_MS = 300;
const MAX_BURBUJAS_VISIBLES = 4;
// A diferencia de las burbujas (efímeras), los Ecos quedan fijos sobre la
// imagen para siempre (mientras la historia siga activa) — el límite acá es
// solo para no saturar la pantalla, no una ventana de tiempo.
const MAX_ECOS_VISIBLES = 4;
// Zona segura reservada abajo para la barra flotante de acciones: la foto/
// video se centra dentro de un área que ya descuenta este espacio (en vez de
// ocupar los 100% del alto), así el contenido nunca queda tapado por la barra.
const ALTURA_ZONA_SEGURA_PX = 110;
// Alto de la cabecera (barras, autor y, si hay, lugar). Los videos de una ruta
// se muestran debajo para que no tape sus datos.
const ALTURA_CABECERA_PX = 60;
const ALTURA_CABECERA_CON_LUGAR_PX = 88;

interface BurbujaFlotante {
  id: string;
  nombre: string;
  fotoUrl: string | null;
  texto: string;
  esReaccion: boolean;
  saliendo: boolean;
  createdAt: string;
}

// Barra de progreso de un segmento, manejada con requestAnimationFrame (en vez
// de una transición CSS) para poder pausarla de verdad al mantener presionado
// — una transición CSS no se puede "congelar" a mitad de camino sin recalcular
// el tiempo restante a mano, así que es más simple llevar el avance en JS.
function SegmentoProgreso({
  duracionMs,
  pausado,
  onComplete,
}: {
  duracionMs: number;
  pausado: boolean;
  onComplete: () => void;
}) {
  const [progreso, setProgreso] = useState(0);
  const acumuladoRef = useRef(0);
  const inicioRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (pausado) {
      if (inicioRef.current !== null) {
        acumuladoRef.current += performance.now() - inicioRef.current;
        inicioRef.current = null;
      }
      return;
    }

    inicioRef.current = performance.now();
    function tick() {
      if (inicioRef.current === null) return;
      const transcurrido = acumuladoRef.current + (performance.now() - inicioRef.current);
      const fraccion = Math.min(1, transcurrido / duracionMs);
      setProgreso(fraccion);
      if (fraccion >= 1) {
        onCompleteRef.current();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [pausado, duracionMs]);

  return <div className="h-full bg-white" style={{ width: `${progreso * 100}%` }} />;
}

export function VisorHistorias({
  grupos,
  indiceInicial,
  indiceHistoriaInicial = 0,
  comentarioDestacadoInicial,
  abrirReaccionesInicial,
  token,
  onClose,
}: {
  grupos: GrupoHistorias[];
  indiceInicial: number;
  indiceHistoriaInicial?: number;
  // Deep-link desde la notificación de "te respondieron un comentario": abre
  // directo con el panel de comentarios mostrando el hilo, resaltando la
  // respuesta que originó la notificación.
  comentarioDestacadoInicial?: number;
  // Deep-link desde la notificación agrupada de reacciones: abre directo en
  // la pestaña de reacciones (y de paso las marca leídas, ver `reaccionesDe`
  // en el backend).
  abrirReaccionesInicial?: boolean;
  token: string | null;
  onClose: () => void;
}) {
  const { sesion } = useSession();
  const router = useRouter();
  // Se guarda el autorId del grupo abierto, no su posición en `grupos` — la
  // lista se reordena sola (no vistos primero) apenas se marca una historia
  // como vista, así que un índice numérico quedaría apuntando a otro grupo
  // en cuanto llegue el próximo refetch (sondeo de BarraHistorias) y cerraría
  // el visor de golpe sin aviso. El autorId es estable ante el reordenamiento.
  const [grupoAutorId, setGrupoAutorId] = useState(
    () => grupos[indiceInicial]?.autorId,
  );
  const [indiceHistoria, setIndiceHistoria] = useState(indiceHistoriaInicial);
  const [duracionVideoMs, setDuracionVideoMs] = useState<number | null>(null);
  // Historia cuya foto o video ya se puede ver: la barra no corre antes.
  const [historiaListaId, setHistoriaListaId] = useState<number | null>(null);
  const [reaccionLocal, setReaccionLocal] = useState<{ count: number; mia: boolean } | null>(null);
  const [panelSocial, setPanelSocial] = useState<"reacciones" | "comentarios" | null>(
    comentarioDestacadoInicial ? "comentarios" : abrirReaccionesInicial ? "reacciones" : null,
  );
  const [comentarioDestacado, setComentarioDestacado] = useState(comentarioDestacadoInicial ?? null);
  const [pausado, setPausado] = useState(false);
  // Aparte de `pausado` (gesto de mantener presionado): si no fueran estados
  // separados, soltar el dedo sobre el campo de texto para enfocarlo dispara
  // el mismo onPointerUp del contenedor que reanuda la cuenta regresiva,
  // cancelando justo la pausa que el foco acababa de activar.
  const [escribiendoMensaje, setEscribiendoMensaje] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const noAutofillMensaje = useNoAutofill();
  const [mensajeEnviado, setMensajeEnviado] = useState(false);
  const [burbujas, setBurbujas] = useState<BurbujaFlotante[]>([]);
  // Cuántos comentarios en vivo se quedaron sin lugar en la pila (más de
  // MAX_BURBUJAS_VISIBLES a la vez) — en vez de un aviso tipo error, se
  // muestra como un contador chico que invita a abrir el hilo completo.
  const [comentariosSinMostrar, setComentariosSinMostrar] = useState(0);
  // Los Ecos son un concepto aparte de los comentarios (sin hilo ni
  // reacciones propias): quedan fijos sobre la imagen para cualquiera que
  // abra la historia, no solo para quien la vio en vivo.
  const [ecos, setEcos] = useState<EcoEnHistoria[]>([]);
  const [panelEcosAbierto, setPanelEcosAbierto] = useState(false);
  // Menú «⋯» (denunciar / bloquear) abierto: la historia espera, como con los comentarios.
  const [menuContenidoAbierto, setMenuContenidoAbierto] = useState(false);
  const [modoEnvio, setModoEnvio] = useState<"comentario" | "eco">("comentario");
  const startYRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const musicaRef = useRef<HTMLAudioElement>(null);
  const holdTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdActivadoRef = useRef(false);
  const socketRef = useRef<ReturnType<typeof obtenerSocket> | null>(null);
  // Compara contra el id anterior (no una bandera de "primera vez") porque en
  // desarrollo React StrictMode invoca este efecto dos veces al montar: con
  // una bandera simple, la segunda invocación ya la encuentra en `false` y
  // termina reseteando `panelSocial` justo después de abrirlo desde el
  // deep-link. Comparando ids, la segunda invocación ve que no cambió nada.
  const historiaIdAnteriorRef = useRef<number | null>(null);

  function agregarBurbuja(
    nombre: string,
    fotoUrl: string | null,
    texto: string,
    esReaccion: boolean,
    createdAt: string,
  ) {
    const id = `${Date.now()}-${Math.random()}`;
    setBurbujas((prev) => {
      const siguiente = [...prev, { id, nombre, fotoUrl, texto, esReaccion, saliendo: false, createdAt }];
      // No cuenta como "sin mostrar" a las que ya estaban saliendo (esas de
      // todas formas iban a desaparecer solas) — solo a las que se quedaron
      // sin lugar en la pila por llegar una nueva de más.
      const activas = siguiente.filter((b) => !b.saliendo).length;
      if (activas > MAX_BURBUJAS_VISIBLES) {
        setComentariosSinMostrar((n) => n + (activas - MAX_BURBUJAS_VISIBLES));
      }
      return siguiente.slice(-MAX_BURBUJAS_VISIBLES);
    });
    setTimeout(() => {
      setBurbujas((prev) => prev.map((b) => (b.id === id ? { ...b, saliendo: true } : b)));
      setTimeout(() => {
        setBurbujas((prev) => prev.filter((b) => b.id !== id));
      }, DURACION_SALIDA_BURBUJA_MS);
    }, DURACION_BURBUJA_MS);
  }

  const indiceGrupo = grupos.findIndex((g) => g.autorId === grupoAutorId);
  const grupo = grupos[indiceGrupo];
  const historia = grupo?.historias[indiceHistoria];

  function avanzar() {
    if (!grupo) return;
    if (indiceHistoria < grupo.historias.length - 1) {
      setIndiceHistoria((i) => i + 1);
    } else if (indiceGrupo < grupos.length - 1) {
      setGrupoAutorId(grupos[indiceGrupo + 1].autorId);
      setIndiceHistoria(0);
    } else {
      onClose();
    }
  }

  function retroceder() {
    if (indiceHistoria > 0) {
      setIndiceHistoria((i) => i - 1);
    } else if (indiceGrupo > 0) {
      const anterior = grupos[indiceGrupo - 1];
      setGrupoAutorId(anterior.autorId);
      setIndiceHistoria(anterior.historias.length - 1);
    }
  }

  useEffect(() => {
    if (!historia) return;
    // La primera vez que se monta, `panelSocial`/`comentarioDestacado` ya
    // vienen inicializados desde el deep-link (ver `comentarioDestacadoInicial`)
    // — este efecto solo debe limpiar esos estados al CAMBIAR de historia
    // después, no pisar el valor inicial apenas se abre el visor.
    if (historiaIdAnteriorRef.current === historia.id) return;
    const esPrimeraCarga = historiaIdAnteriorRef.current === null;
    historiaIdAnteriorRef.current = historia.id;
    if (esPrimeraCarga) return;
    setDuracionVideoMs(null);
    setReaccionLocal(null);
    setPanelSocial(null);
    setComentarioDestacado(null);
    setPausado(false);
    setEscribiendoMensaje(false);
    setMensaje("");
    setMensajeEnviado(false);
    setBurbujas([]);
    setComentariosSinMostrar(0);
    setPanelEcosAbierto(false);
    setModoEnvio("comentario");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historia?.id]);

  // A diferencia del efecto de arriba, este SÍ debe correr también en la
  // primera carga: los Ecos ya existentes de la historia vienen en
  // `historia.ecos` (persistidos, visibles para cualquiera que la abra), no
  // solo desde el deep-link como panelSocial/comentarioDestacado.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEcos(historia?.ecos ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historia?.id]);

  // Se marca como vista apenas se muestra, no solo al abrir el visor completo.
  useEffect(() => {
    if (!historia || !token) return;
    marcarVistaHistoria(historia.id, token).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historia?.id]);

  // Conexión en vivo para las burbujas flotantes: dura mientras el visor esté
  // abierto (se desconecta al cerrarlo), no es una conexión global de la app.
  useEffect(() => {
    if (!token) return;
    const socket = obtenerSocket(token);
    socketRef.current = socket;

    function alRecibirMensaje(data: {
      nombre: string;
      fotoUrl: string | null;
      texto: string;
      createdAt: string;
    }) {
      agregarBurbuja(data.nombre, data.fotoUrl, data.texto, false, data.createdAt);
    }
    function alRecibirReaccion(data: { nombre: string; fotoUrl: string | null; createdAt: string }) {
      agregarBurbuja(data.nombre, data.fotoUrl, "", true, data.createdAt);
    }
    // A diferencia de agregarBurbuja, un Eco no tiene temporizador de salida:
    // queda en la lista hasta que alguien lo borre.
    function alRecibirEco(data: EcoEnHistoria) {
      setEcos((prev) => [...prev, data]);
    }
    socket.on("historia:mensaje", alRecibirMensaje);
    socket.on("historia:reaccion", alRecibirReaccion);
    socket.on("historia:eco", alRecibirEco);

    return () => {
      socket.off("historia:mensaje", alRecibirMensaje);
      socket.off("historia:reaccion", alRecibirReaccion);
      socket.off("historia:eco", alRecibirEco);
      // Sin socket.disconnect() acá: obtenerSocket() da un socket compartido
      // para toda la sesión del navegador (Chat lo usa también). Si este
      // efecto lo desconecta al cerrar el visor, socket.io NO reconecta solo
      // tras un disconnect() manual — la próxima vez que se abre una
      // historia (o el chat) se reutiliza ese mismo socket ya muerto para
      // siempre, y los eco/comentarios se emiten pero nunca llegan al
      // servidor (sin quedar registrados, aunque la UI muestre "enviado ✓").
    };
  }, [token]);

  // Se une a la "sala" de la historia actual para recibir sus burbujas en
  // vivo, y sale al cambiar de historia o cerrar el visor.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !historia) return;
    socket.emit("historia:unirse", historia.id);
    return () => {
      socket.emit("historia:salir", historia.id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historia?.id]);

  // Mantener presionado pausa el video real, además de la barra de progreso
  // — igual que escribir un mensaje o tener abierto el panel de reacciones/
  // comentarios (para poder revisarlos y responder con calma, sin que la
  // historia siga avanzando sola de fondo).
  // Al salir de la app la historia queda detenida (video, música y barra); al volver sigue.
  const enSegundoPlano = useEnSegundoPlano();
  const pausadoEfectivo =
    pausado || escribiendoMensaje || panelSocial !== null || panelEcosAbierto || enSegundoPlano || menuContenidoAbierto;

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      if (pausadoEfectivo) video.pause();
      else video.play().catch(() => {});
    }
    // La música (si esta historia tiene) sigue el mismo estado de pausa que
    // el video/temporizador — no tendría sentido que la canción siga sonando
    // mientras la historia está detenida.
    const musica = musicaRef.current;
    if (musica) {
      if (pausadoEfectivo) musica.pause();
      else musica.play().catch(() => {});
    }
  }, [pausadoEfectivo]);

  // Mientras se mira una historia se va descargando la que viene: la siguiente
  // de la misma persona o, si era la última, la primera de la siguiente.
  const siguienteHistoria =
    grupo?.historias[indiceHistoria + 1] ?? grupos[indiceGrupo + 1]?.historias[0];
  const historiaLista = !!historia && historiaListaId === historia.id;

  useEffect(() => {
    // Recién cuando la actual ya se ve, para no competirle la conexión.
    if (historiaLista) precargarHistoria(siguienteHistoria);
  }, [historiaLista, siguienteHistoria]);

  if (!grupo || !historia) return null;

  const duracionMs = !historiaLista
    ? 0
    : historia.tipo === "foto"
      ? DURACION_FOTO_MS
      : (duracionVideoMs ?? 0);
  // Ojo: el dueño del GRUPO puede no ser el autor real de esta historia en
  // particular (si el grupo es de alguien que aceptó una mención) — por eso
  // se compara contra `historia.autorId`, no `grupo.autorId`.
  const esAutor = sesion?.id === historia.autorId;
  const reaccionesCount = reaccionLocal?.count ?? historia.reaccionesCount;
  const miReaccion = reaccionLocal?.mia ?? historia.miReaccion;

  // El "patín dorado" de Legión Roller: actualización optimista (se ve al
  // Abrir el hilo completo "pone al día" al usuario, así que apaga el
  // contador de comentarios que se quedaron sin lugar en la pila flotante.
  function abrirComentarios() {
    setPanelSocial("comentarios");
    setComentariosSinMostrar(0);
  }

  // toque, sin esperar la respuesta) con reversión si falla la llamada.
  async function reaccionar() {
    if (!token) return;
    const anterior = reaccionLocal;
    const nuevaMia = !miReaccion;
    setReaccionLocal({ count: reaccionesCount + (nuevaMia ? 1 : -1), mia: nuevaMia });
    try {
      const resultado = await toggleReaccionHistoria(historia.id, token);
      setReaccionLocal({ count: resultado.reaccionesCount, mia: resultado.miReaccion });
    } catch {
      setReaccionLocal(anterior);
    }
  }

  // El mensaje no se envía como chat privado, se retransmite en vivo a quien
  // esté viendo esta historia en ese momento (incluido quien lo envía) y
  // queda guardado — la diferencia entre los dos modos es solo qué tan
  // visible queda después: un "Comentario" solo vive en el hilo (la burbuja
  // en pantalla es efímera, 3s); un "Eco" además queda FIJO sobre la imagen
  // para cualquiera que abra la historia más tarde.
  function enviarMensajeHistoria() {
    const texto = mensaje.trim();
    if (!texto || !socketRef.current) return;
    socketRef.current.emit(modoEnvio === "eco" ? "historia:eco" : "historia:mensaje", {
      historiaId: historia.id,
      texto,
    });
    setMensaje("");
    setMensajeEnviado(true);
    setTimeout(() => setMensajeEnviado(false), 2000);
  }

  async function eliminarEco(ecoId: number) {
    if (!token) return;
    try {
      await eliminarEcoHistoria(historia.id, ecoId, token);
      setEcos((prev) => prev.filter((e) => e.id !== ecoId));
    } catch {
      // Sin feedback elaborado: si falla, el eco simplemente sigue ahí.
    }
  }

  // Comparte la foto/video real con el selector nativo del sistema,
  // agregando siempre el link de vuelta a la historia — mismo patrón que
  // compartirPost()/compartirEmprendedor(). Si el navegador no soporta
  // compartir archivos (ej. escritorio), se descarga en su lugar para que el
  // usuario la comparta a mano.
  async function compartirHistoria() {
    const link = `${window.location.origin}/post?historia=${historia.id}`;
    try {
      const respuesta = await fetch(historia.mediaUrl);
      const blob = await respuesta.blob();
      const extension = historia.tipo === "video" ? "mp4" : "jpg";
      const archivo = new File([blob], `historia-legion-roller.${extension}`, { type: blob.type });
      await compartirConLink(
        "Legión Roller",
        historia.texto || "Mira esta historia en Legión Roller",
        link,
        archivo,
      );
    } catch {
      // el usuario canceló el panel de compartir, o el navegador lo rechazó
    }
  }

  // Mantener presionado pausa la historia (barra de progreso + video real);
  // un toque rápido sigue avanzando/retrocediendo como siempre. Se distingue
  // con un pequeño umbral: si se soltó antes de que se activara la pausa, fue
  // un toque normal; si se activó, soltar NO debe además navegar.
  function iniciarPausa(e: React.PointerEvent) {
    startYRef.current = e.clientY;
    holdActivadoRef.current = false;
    holdTimeoutRef.current = setTimeout(() => {
      holdActivadoRef.current = true;
      setPausado(true);
    }, UMBRAL_HOLD_MS);
  }

  function detenerPausa(e: React.PointerEvent) {
    if (holdTimeoutRef.current) clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current = null;
    setPausado(false);
    if (e.clientY - startYRef.current > UMBRAL_SWIPE_CIERRE_PX) onClose();
  }

  const videoBajoCabecera =
    historia.tipo === "video" && historia.textoEstilo === MARCA_HISTORIA_DE_RUTA && !historia.compartida;

  return (
    // Ocupa el 100% del viewport sin ningún max-width: un límite de ancho acá
    // dejaba franjas negras en los costados en celulares donde el ancho real
    // de pantalla supera ese límite (p. ej. con "pantalla completa" activado
    // en Android) — el visor debe verse igual que en Instagram/TikTok, de
    // punta a punta, sin importar la resolución o relación de aspecto.
    <div className="siempre-oscuro fixed inset-0 z-50 bg-black">
      <div
        className="relative h-full w-full bg-black"
        data-no-swipe
        onPointerDown={iniciarPausa}
        onPointerUp={detenerPausa}
        onPointerCancel={detenerPausa}
      >
      {/* Degradado oscuro detrás del encabezado: sin esto, la barra de progreso
          y el nombre quedaban difíciles de leer sobre fotos claras — no basta
          con el z-index, hace falta un fondo propio para que sea legible
          sobre cualquier imagen. */}
      <div className="absolute left-0 right-0 top-0 z-10 bg-gradient-to-b from-black/70 via-black/25 to-transparent px-2 pb-8 pt-2">
        <div className="flex gap-1">
          {grupo.historias.map((h, i) => (
            <div key={h.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
              {i < indiceHistoria ? (
                <div className="h-full w-full bg-white" />
              ) : i === indiceHistoria && duracionMs > 0 ? (
                <SegmentoProgreso duracionMs={duracionMs} pausado={pausadoEfectivo} onComplete={avanzar} />
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between">
          {/* Foto y nombre del autor abren su perfil, salvo en las propias
              historias (ahí no hay nada que abrir). El visor se cierra antes
              de navegar para que no quede abierto si el perfil es de la misma
              pantalla. */}
          <button
            type="button"
            disabled={esAutor}
            aria-label={esAutor ? undefined : `Ver perfil de ${historia.compartida ? historia.autorNombre : grupo.autorNombre}`}
            onClick={() => {
              onClose();
              router.push(
                `/perfil/${historia.autorId}?volver=${encodeURIComponent(`/post?historia=${historia.id}`)}`,
              );
            }}
            className="flex items-center gap-2 text-left disabled:cursor-default"
          >
            {/* La autoría del creador original siempre se mantiene como
                dato principal; "Compartido por X" es solo una aclaración
                secundaria cuando llegó por una mención aceptada. */}
            <Avatar
              fotoUrl={historia.compartida ? historia.autorFotoUrl : grupo.autorFotoUrl}
              nombre={historia.compartida ? historia.autorNombre : grupo.autorNombre}
              tamano={28}
            />
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-white">
                {historia.compartida ? historia.autorNombre : grupo.autorNombre}
              </span>
              {historia.compartida && (
                <span className="text-[11px] text-white/70">Compartido por {grupo.autorNombre}</span>
              )}
            </div>
          </button>
          <div className="flex items-center gap-3">
            <MenuContenido
              tipo="historia"
              contenidoId={historia.id}
              autorId={historia.autorId}
              autorNombre={historia.autorNombre}
              tamano={30}
              className="border-white/40 text-white"
              alCambiarAbierto={setMenuContenidoAbierto}
              onBloqueado={onClose}
            />
            <button type="button" onClick={onClose} aria-label="Cerrar" className="text-white">
              <IconX size={24} />
            </button>
          </div>
        </div>
      </div>

      <div
        className="relative z-0 flex h-full w-full items-center justify-center"
        style={{
          paddingBottom: ALTURA_ZONA_SEGURA_PX,
          paddingTop: videoBajoCabecera
            ? historia.ubicacion
              ? ALTURA_CABECERA_CON_LUGAR_PX
              : ALTURA_CABECERA_PX
            : 0,
        }}
      >
        {videoBajoCabecera && historia.ubicacion && (
          <div className="absolute left-3 top-14 rounded-full bg-black/50 px-3 py-1 text-xs text-white">
            {historia.ubicacion}
          </div>
        )}
        {/* Historias republicadas ("Compartido por..."): en vez del clásico
            fondo difuminado, se arma un estilo propio — difuminado + marca de
            agua del logo al 7% + resplandor dorado detrás, tarjeta flotante
            con marco dorado que brilla un segundo al abrir. Distinto de
            Instagram, mismo lenguaje visual dorado/oscuro de la app. */}
        {historia.compartida && (
          <div className="absolute inset-0 overflow-hidden" aria-hidden>
            {historia.tipo === "video" ? (
              <video
                src={historia.mediaUrl}
                className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
                autoPlay
                muted
                loop
                playsInline
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={historia.mediaUrl}
                alt=""
                className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/75 to-black" />
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{ backgroundImage: "url(/logo-legion-roller-mini.png)", backgroundRepeat: "repeat", backgroundSize: "140px 140px" }}
            />
            <div
              className="absolute inset-0"
              style={{ background: "radial-gradient(ellipse at center, rgba(231,193,104,0.16), transparent 65%)" }}
            />
          </div>
        )}

        <div
          className={
            historia.compartida
              ? "relative h-[80%] w-[80%] rounded-[18px]"
              : videoBajoCabecera
                ? "relative aspect-[9/16] h-full max-w-full"
                : "relative h-full w-full"
          }
          style={
            historia.compartida
              ? {
                  padding: 2,
                  background: "linear-gradient(100deg, #b9852c, #fff3d6, #e7c168, #fff3d6, #b9852c)",
                  backgroundSize: "250% 100%",
                }
              : undefined
          }
        >
          {historia.compartida && (
            <div
              key={`brillo-${historia.id}`}
              className="animate-brillo-marco absolute inset-0 rounded-[18px]"
              style={{
                background: "linear-gradient(100deg, #b9852c, #fff3d6, #e7c168, #fff3d6, #b9852c)",
                backgroundSize: "250% 100%",
              }}
            />
          )}
          <div
            className={
              historia.compartida
                ? "relative h-full w-full overflow-hidden rounded-[16px] bg-black shadow-[0_10px_40px_rgba(0,0,0,0.6),0_0_25px_rgba(231,193,104,0.35)]"
                : "relative h-full w-full"
            }
          >
            {historia.tipo === "video" ? (
              <video
                ref={videoRef}
                key={historia.id}
                src={historia.mediaUrl}
                poster={POSTER_TRANSPARENTE}
                className="h-full w-full object-cover"
                autoPlay
                muted={!!historia.musicaUrl}
                playsInline
                onLoadedMetadata={(e) => setDuracionVideoMs(e.currentTarget.duration * 1000)}
                onLoadedData={() => setHistoriaListaId(historia.id)}
                onEnded={avanzar}
              />
            ) : (
              // Con error también se da por lista, para que la historia avance
              // igual en vez de quedarse detenida.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={historia.id}
                src={historia.mediaUrl}
                alt=""
                className="h-full w-full object-cover"
                onLoad={() => setHistoriaListaId(historia.id)}
                onError={() => setHistoriaListaId(historia.id)}
              />
            )}

            {/* Música elegida por el autor (catálogo propio de la app) — si la
                historia es un video, su audio original queda silenciado
                arriba para que solo suene esta pista. */}
            {historia.musicaUrl && (
              <audio
                ref={musicaRef}
                key={historia.id}
                src={historia.musicaUrl}
                autoPlay
                loop
                onLoadedMetadata={(e) => {
                  if (historia.musicaInicioSeg) e.currentTarget.currentTime = historia.musicaInicioSeg;
                }}
              />
            )}

            {historia.ubicacion && !videoBajoCabecera && (
              <div className="absolute left-3 top-14 rounded-full bg-black/50 px-3 py-1 text-xs text-white">
                {historia.ubicacion}
              </div>
            )}
            {/* Las fotos-sticker van ANTES del texto/menciones a propósito —
                mismo criterio que en el editor: el texto siempre debe quedar
                legible arriba, sin importar en qué posición haya quedado
                cada foto. */}
            {parsearFotosSticker(historia.fotosSticker).map((s, i) => (
              <div key={i} style={estiloVisualFotoSticker(s.x, s.y, s.escala, s.rotacion)}>
                <ContenidoFotoSticker url={s.url} marco={s.marco ?? MARCO_FOTO_STICKER_DEFECTO} />
              </div>
            ))}
            {(() => {
              const estilo = parsearEstiloTexto(historia.textoEstilo);
              if (estilo) {
                return (
                  <div style={estiloAnclaTexto(estilo)}>
                    <div style={estiloVisualTexto(estilo)}>{estilo.contenido}</div>
                  </div>
                );
              }
              // Compatibilidad: historias creadas antes de este editor de texto
              // solo tienen el campo plano, sin posición/estilo — se muestran
              // centradas abajo, como antes.
              if (historia.texto) {
                return (
                  <p className="absolute bottom-10 left-0 right-0 px-6 text-center text-lg font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                    {historia.texto}
                  </p>
                );
              }
              return null;
            })()}
            {historia.menciones.map((m) => (
              <div
                key={m.miembroId}
                style={estiloVisualMencion(m.x, m.y, m.escala)}
                className="flex items-center gap-1 whitespace-nowrap rounded-full bg-black/60 px-3 py-1.5 text-sm font-semibold text-white shadow"
              >
                <span className="text-text-accent">@</span>
                {m.nombre}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Notificaciones flotantes en la esquina inferior izquierda: Ecos
          (fijos sobre la imagen para cualquiera que abra la historia, no
          solo en vivo) arriba, burbujas efímeras de comentarios/reacciones
          en vivo abajo, cerca del campo de escritura — un solo stack para
          que nunca se superpongan entre sí, con la misma animación de
          entrada para ambos tipos. */}
      <div className="pointer-events-none absolute bottom-32 left-3 right-20 z-20 flex flex-col gap-1.5">
        {ecos.slice(-MAX_ECOS_VISIBLES).map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => setPanelEcosAbierto(true)}
            className="animate-burbuja-entrada pointer-events-auto flex w-fit max-w-full items-center gap-2 rounded-full bg-black/55 py-1.5 pl-1.5 pr-3 text-left text-sm text-white ring-1 ring-fill-primary/40"
          >
            <Avatar fotoUrl={e.fotoUrl} nombre={e.nombre} tamano={22} />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="flex items-center gap-1 font-semibold text-text-accent">
                <IconVolume size={12} className="shrink-0" />
                {e.nombre}
              </span>
              <span className="truncate text-white/90">{e.texto}</span>
            </div>
          </button>
        ))}
        {ecos.length > MAX_ECOS_VISIBLES && (
          <button
            type="button"
            onClick={() => setPanelEcosAbierto(true)}
            className="animate-burbuja-entrada pointer-events-auto flex w-fit items-center gap-1 rounded-full bg-fill-primary px-3 py-1 text-xs font-semibold text-on-primary shadow"
          >
            +{ecos.length - MAX_ECOS_VISIBLES} {ecos.length - MAX_ECOS_VISIBLES === 1 ? "eco" : "ecos"} más · Ver
            todos
          </button>
        )}
        {/* Si llegan más comentarios en vivo de los que caben, en vez de un
            aviso de "límite alcanzado" se muestra un contador que invita a
            ver el hilo completo — más útil que un mensaje de error para algo
            que sigue guardándose igual. */}
        {comentariosSinMostrar > 0 && (
          <button
            type="button"
            onClick={abrirComentarios}
            className="animate-burbuja-entrada pointer-events-auto flex w-fit items-center gap-1 rounded-full bg-fill-primary px-3 py-1 text-xs font-semibold text-on-primary shadow"
          >
            +{comentariosSinMostrar} {comentariosSinMostrar === 1 ? "comentario" : "comentarios"} más · Ver todos
          </button>
        )}
        {burbujas.map((b) => (
          <div
            key={b.id}
            className={`animate-burbuja-entrada flex w-fit max-w-full items-center gap-2 rounded-full bg-black/60 py-1.5 pl-1.5 pr-3 text-sm text-white transition-all duration-300 ${
              b.saliendo ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100"
            }`}
          >
            <Avatar fotoUrl={b.fotoUrl} nombre={b.nombre} tamano={22} />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="flex items-center gap-1.5">
                <span className="font-semibold text-text-accent">{b.nombre}</span>
                {b.esReaccion ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/corazon2.png" alt="" className="h-4 w-4 shrink-0" />
                ) : (
                  <span className="truncate">{b.texto}</span>
                )}
              </span>
              <span className="text-[10px] text-white/50">{tiempoTranscurrido(b.createdAt)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Zonas de tap sobre el media: mitad izquierda retrocede, derecha avanza.
          Si el toque activó la pausa (mantener presionado), soltar solo
          reanuda — no debe además navegar a la historia anterior/siguiente. */}
      <button
        type="button"
        aria-label="Historia anterior"
        onClick={() => {
          if (holdActivadoRef.current) {
            holdActivadoRef.current = false;
            return;
          }
          retroceder();
        }}
        className="absolute left-0 top-0 z-[5] h-full w-1/2"
      />
      <button
        type="button"
        aria-label="Historia siguiente"
        onClick={() => {
          if (holdActivadoRef.current) {
            holdActivadoRef.current = false;
            return;
          }
          avanzar();
        }}
        className="absolute right-0 top-0 z-[5] h-full w-1/2"
      />

      {/* El autor ve un resumen en una sola barra (reacciones, comentarios,
          compartir); cualquier otro puede responder (burbuja flotante) y/o
          reaccionar con el corazón. */}
      <div className="absolute bottom-5 left-0 right-0 z-20 px-4" data-no-swipe>
        {esAutor ? (
          <div className="flex justify-center">
            <div className="flex items-center gap-3 rounded-full bg-black/55 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setPanelSocial("reacciones")}
                className="flex items-center gap-1.5 text-sm font-semibold text-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/corazon2.png" alt="" className="h-4 w-4" />
                {reaccionesCount}
              </button>
              <span className="h-4 w-px bg-white/25" aria-hidden />
              <button
                type="button"
                onClick={abrirComentarios}
                aria-label="Ver comentarios"
                className="flex items-center gap-1.5 text-sm font-semibold text-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/habla.png"
                  alt=""
                  className="h-4 w-4 drop-shadow-[0_0_6px_rgba(231,193,104,0.8)]"
                />
                {historia.comentariosCount}
              </button>
              {ecos.length > 0 && (
                <>
                  <span className="h-4 w-px bg-white/25" aria-hidden />
                  <button
                    type="button"
                    onClick={() => setPanelEcosAbierto(true)}
                    aria-label="Ver ecos"
                    className="flex items-center gap-1.5 text-sm font-semibold text-white"
                  >
                    <IconVolume size={16} />
                    {ecos.length}
                  </button>
                </>
              )}
              <span className="h-4 w-px bg-white/25" aria-hidden />
              <button
                type="button"
                onClick={compartirHistoria}
                className="flex items-center gap-1.5 text-sm font-semibold text-white"
              >
                <IconShare size={16} />
                Compartir
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {/* Elegir entre Comentario (va al hilo, burbuja efímera de 3s) y
                Eco (queda fijo sobre la imagen para cualquiera que la abra). */}
            <div className="flex w-fit gap-1 self-start rounded-full bg-black/55 p-1">
              <button
                type="button"
                onClick={() => setModoEnvio("comentario")}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  modoEnvio === "comentario" ? "bg-fill-primary text-on-primary" : "text-white/60"
                }`}
              >
                <IconMessageCircle2 size={14} />
                Comentario
              </button>
              <button
                type="button"
                onClick={() => setModoEnvio("eco")}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  modoEnvio === "eco" ? "bg-fill-primary text-on-primary" : "text-white/60"
                }`}
              >
                <IconVolume size={14} />
                Eco
              </button>
            </div>
            <div className="flex items-center gap-2">
              {mensajeEnviado ? (
                <div className="flex h-11 flex-1 items-center justify-center rounded-full border border-fill-primary/60 bg-black/60 text-sm text-fill-primary">
                  {modoEnvio === "eco" ? "Eco enviado ✓" : "Mensaje enviado ✓"}
                </div>
              ) : (
                <input
                  autoComplete="off"
                  readOnly={noAutofillMensaje.readOnly}
                  value={mensaje}
                  onChange={(e) => setMensaje(e.target.value)}
                  onFocus={() => {
                    noAutofillMensaje.onFocus();
                    setEscribiendoMensaje(true);
                  }}
                  onBlur={() => setEscribiendoMensaje(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") enviarMensajeHistoria();
                  }}
                  placeholder={modoEnvio === "eco" ? "Escribir un eco..." : "Enviar mensaje"}
                  maxLength={300}
                  className="h-11 flex-1 rounded-full border border-white/30 bg-black/40 px-4 text-sm text-white outline-none transition placeholder:text-white/50 focus:border-fill-primary focus:shadow-[0_0_12px_rgba(231,193,104,0.6)]"
                />
              )}
              {/* Botón de enviar independiente: antes reemplazaba al corazón
                  al escribir, lo que resultaba poco intuitivo. Ahora es un
                  botón propio, deshabilitado si no hay texto; el corazón
                  siempre queda visible y siempre reacciona. Es el único
                  elemento con relleno dorado sólido — marca la acción
                  principal sin recurrir a brillos. */}
              <button
                type="button"
                onClick={enviarMensajeHistoria}
                disabled={!mensaje.trim()}
                aria-label="Enviar mensaje"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill-primary text-on-primary transition disabled:opacity-40"
              >
                <IconSend2 size={18} />
              </button>
              {/* Comentarios y reacción agrupados en una sola pastilla neutra
                  (sin brillo, ambos íconos en blanco translúcido) — antes eran
                  dos círculos sueltos con el mismo resplandor dorado que el
                  botón de enviar, lo que competía visualmente con la acción
                  principal. Cualquiera puede abrir el hilo de comentarios
                  (visible para todos, estilo TikTok). */}
              <div className="flex h-11 shrink-0 items-center gap-1 rounded-full bg-black/45 px-2">
                <button
                  type="button"
                  onClick={abrirComentarios}
                  aria-label="Ver comentarios"
                  className="relative flex h-9 w-9 items-center justify-center text-white/80 transition"
                >
                  <IconMessageCircleFilled size={22} className="text-text-accent" />
                  {historia.comentariosCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-fill-primary px-1 text-[10px] text-on-primary">
                      {historia.comentariosCount}
                    </span>
                  )}
                </button>
                <span className="h-5 w-px bg-white/20" aria-hidden />
                <button
                  type="button"
                  onClick={reaccionar}
                  aria-label="Reaccionar con un corazón"
                  className="flex h-9 w-9 items-center justify-center text-white/80 transition"
                >
                  {miReaccion ? (
                    <IconHeartFilled size={22} className="text-text-accent transition" />
                  ) : (
                    <IconHeart size={22} className="text-text-accent transition" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {panelSocial && (
        <PanelSocialHistoria
          historiaId={historia.id}
          historiaAutorId={historia.autorId}
          vistaInicial={panelSocial}
          comentarioDestacadoId={comentarioDestacado}
          token={token}
          onCerrar={() => {
            setPanelSocial(null);
            setComentarioDestacado(null);
          }}
        />
      )}

      {panelEcosAbierto && (
        <PanelEcosHistoria
          historiaAutorId={historia.autorId}
          ecos={ecos}
          onEliminar={eliminarEco}
          onCerrar={() => setPanelEcosAbierto(false)}
        />
      )}
      </div>
    </div>
  );
}
