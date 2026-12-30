"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IconCheck,
  IconTarget,
  IconLock,
  IconPlayerPlay,
  IconPhoto,
  IconX,
  IconPencil,
  IconSparkles,
  IconHeart,
  IconHistory,
  IconPlus,
  IconCamera,
  IconTrash,
  IconInfoCircle,
} from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { useEmergencias } from "@/context/EmergenciaContext";
import { apiGet, apiPatch, apiPut, apiDelete, ApiError } from "@/lib/api";
import { personasBloqueadas } from "@/lib/bloqueos";
import {
  CATALOGO_TECNICAS,
  HITOS_DISTANCIA_KM,
  formatearDuracionCorta,
  lineaBajoNombre,
  setModoOculto,
  type MiPerfil,
} from "@/lib/perfil";
import { ETIQUETA_MOTIVO, type MiEmergencia } from "@/lib/emergencias";
import type { Post } from "@/lib/posts";
import { ImageUploadCrop, type ImageUploadCropHandle } from "@/components/ImageUploadCrop";
import { GaleriaPerfil } from "@/components/Perfil/GaleriaPerfil";
import { AccesosPerfil } from "@/components/Perfil/AccesosPerfil";
import { BuscarPatinadores } from "@/components/Perfil/BuscarPatinadores";
import { TarjetaPerfil } from "@/components/Perfil/TarjetaPerfil";
import { FotoPerfilHistorias } from "@/components/Perfil/FotoPerfilHistorias";
import { Avatar } from "@/components/Avatar";
import { CalendarioPanel } from "@/components/Calendario/CalendarioPanel";
import { listarMesCalendario, misInvitacionesPendientes } from "@/lib/calendario";
import {
  tiempoTranscurrido,
  dentroDeFiltroFecha,
  OPCIONES_FILTRO_FECHA,
  type FiltroFecha,
} from "@/lib/tiempo";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";
import { miniaturaVideo } from "@/lib/carrusel";

interface RecorridoResumen {
  id: number;
  tipo: string;
  mapeado: boolean;
  distanciaKm: number;
  duracionSeg: number;
  createdAt: string;
}

export default function PerfilPage() {
  const { sesion, logout } = useSession();
  const { refrescar: refrescarEmergencias } = useEmergencias();
  const token = sesion?.token ?? null;
  const router = useRouter();
  const searchParams = useSearchParams();

  const [perfil, setPerfil] = useState<MiPerfil | null>(null);
  const [misPosts, setMisPosts] = useState<Post[]>([]);
  const [misRecorridos, setMisRecorridos] = useState<RecorridoResumen[]>([]);
  const [miEmergencia, setMiEmergencia] = useState<MiEmergencia | null>(null);
  const [nuevoEstado, setNuevoEstado] = useState("");
  const noAutofillEstado = useNoAutofill();
  const [error, setError] = useState("");
  // Rediseño del perfil: los temas (técnicas, metas, reconocimientos e historial)
  // se abren en una hoja desde abajo, y la galería y las publicaciones van en
  // dos pestañas. El contenido y las funciones son los mismos de antes.
  const [hoja, setHoja] = useState<
    "tecnicas" | "metas" | "reconocimientos" | "historial" | "legal" | null
  >(null);
  const [pestana, setPestana] = useState<"fotos" | "publicaciones">("fotos");
  // Cuántas personas tengo bloqueadas (se pide al abrir «Información y privacidad»).
  const [numBloqueados, setNumBloqueados] = useState<number | null>(null);
  function abrirLegal() {
    setHoja("legal");
    if (token) {
      personasBloqueadas(token).then(
        (lista) => setNumBloqueados(lista.length),
        () => setNumBloqueados(null),
      );
    }
  }
  const [editandoEstado, setEditandoEstado] = useState(false);
  // Foto de perfil: el «+» sobre la foto abre una hoja con tomar foto, elegir
  // de la galería y quitar; el recorte y la subida son los de siempre.
  const [hojaFoto, setHojaFoto] = useState(false);
  const recorteFotoRef = useRef<ImageUploadCropHandle>(null);
  const [mostrarTodosRecorridos, setMostrarTodosRecorridos] = useState(false);
  const [mostrarTodasPublicaciones, setMostrarTodasPublicaciones] = useState(false);
  const [filtroFecha, setFiltroFecha] = useState<FiltroFecha>("todos");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  // Doble confirmación al marcar una técnica como dominada (pedido explícito:
  // evitar selecciones accidentales). Solo aplica al activarla — al quitarla
  // (ya dominada -> pendiente) no hace falta confirmar nada.
  const [confirmarTecnica, setConfirmarTecnica] = useState<{
    clave: string;
    etiqueta: string;
    paso: 1 | 2;
  } | null>(null);

  const [mostrarCalendario, setMostrarCalendario] = useState(false);
  const [eventosHoyCalendario, setEventosHoyCalendario] = useState(0);
  // Día que se abre directo al llegar desde un aviso de la campana.
  const [diaAgenda, setDiaAgenda] = useState<string | null>(null);

  // Al tocar el aviso de una invitación en la campana (AppHeader.tsx navega
  // acá con ?calendario=1), se abre el calendario directo.
  useEffect(() => {
    if (searchParams.get("calendario") !== "1") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDiaAgenda(searchParams.get("dia"));
    setMostrarCalendario(true);
  }, [searchParams]);

  useEffect(() => {
    if (!token) return;
    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(
      hoy.getDate(),
    ).padStart(2, "0")}`;
    Promise.all([
      listarMesCalendario(hoy.getFullYear(), hoy.getMonth() + 1, token),
      misInvitacionesPendientes(token),
    ])
      .then(([items, pendientes]) => {
        const deHoy = items.filter((i) => i.fecha === hoyStr && !i.cancelada).length;
        setEventosHoyCalendario(deHoy + pendientes.length);
      })
      .catch(() => {});
  }, [token, mostrarCalendario]);

  async function cargar() {
    if (!token || !sesion?.id) return;
    try {
      const datos = await apiGet<MiPerfil>("/perfil/mio", token);
      setPerfil(datos);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar tu perfil.");
    }
    try {
      const posts = await apiGet<Post[]>(`/posts?autorId=${sesion.id}`, token);
      setMisPosts(posts);
    } catch {
      // ignorar
    }
    try {
      const recorridos = await apiGet<RecorridoResumen[]>("/mapa/historial", token);
      setMisRecorridos(recorridos);
    } catch {
      // ignorar
    }
    try {
      const emergencia = await apiGet<MiEmergencia | null>("/emergencias/mia", token);
      setMiEmergencia(emergencia);
    } catch {
      // ignorar
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function toggleTecnica(tecnica: string) {
    if (!token) return;
    try {
      await apiPatch(`/perfil/tecnicas/${tecnica}`, {}, token);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar la técnica.");
    }
  }

  function onClickTecnica(clave: string, etiqueta: string) {
    if (perfil?.tecnicas.includes(clave)) {
      toggleTecnica(clave);
      return;
    }
    setConfirmarTecnica({ clave, etiqueta, paso: 1 });
  }

  function confirmarPrimerPaso() {
    setConfirmarTecnica((prev) => (prev ? { ...prev, paso: 2 } : null));
  }

  function confirmarSegundoPaso() {
    if (confirmarTecnica) toggleTecnica(confirmarTecnica.clave);
    setConfirmarTecnica(null);
  }

  async function publicarEstado(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !nuevoEstado.trim()) return;
    try {
      await apiPut("/perfil/estado", { texto: nuevoEstado }, token);
      setNuevoEstado("");
      setEditandoEstado(false);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo publicar el estado.");
    }
  }

  async function borrarEstado() {
    if (!token) return;
    try {
      await apiDelete("/perfil/estado", token);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo borrar el estado.");
    }
  }

  async function guardarFoto(url: string) {
    if (!token) return;
    try {
      await apiPut("/perfil/foto", { fotoUrl: url }, token);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar la foto.");
    }
  }

  async function quitarFoto() {
    if (!token) return;
    try {
      await apiDelete("/perfil/foto", token);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo quitar la foto.");
    }
  }

  async function alternarModoOculto() {
    if (!token || !perfil) return;
    try {
      await setModoOculto(!perfil.modoOculto, token);
      setPerfil({ ...perfil, modoOculto: !perfil.modoOculto });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cambiar el modo oculto.");
    }
  }

  async function cancelarEmergencia() {
    if (!token) return;
    try {
      await apiDelete("/emergencias/mia", token);
      cargar();
      refrescarEmergencias();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cancelar la emergencia.");
    }
  }

  if (!perfil) {
    return <p className="text-sm text-text-secondary">Cargando...</p>;
  }

  const totalTecnicas = CATALOGO_TECNICAS.reduce((n, c) => n + c.tecnicas.length, 0);
  const metasLogradas = HITOS_DISTANCIA_KM.filter((km) => perfil.mejorDistanciaRuta >= km).length;
  const siguienteMeta = HITOS_DISTANCIA_KM.find((km) => perfil.mejorDistanciaRuta < km);
  const recorridosFiltrados = misRecorridos.filter((r) =>
    dentroDeFiltroFecha(r.createdAt, filtroFecha, fechaDesde, fechaHasta),
  );
  const claseDestacado =
    "flex h-[54px] w-[54px] items-center justify-center rounded-full border-2 border-border-accent bg-bg-accent text-text-accent";

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-sm text-fill-warning">{error}</p>}

      {miEmergencia && (
        <div className="card -mx-4 flex items-center justify-between border-fill-warning bg-red-700/10 px-3 py-4">
          <p className="text-sm text-fill-warning">
            🚨 Tienes una emergencia activa —{" "}
            {ETIQUETA_MOTIVO[miEmergencia.motivo as keyof typeof ETIQUETA_MOTIVO] ??
              miEmergencia.motivo}
          </p>
          <button
            type="button"
            onClick={cancelarEmergencia}
            className="text-xs text-fill-warning underline"
          >
            Cancelar
          </button>
        </div>
      )}

      {sesion?.id && <BuscarPatinadores token={token} miId={sesion.id} />}

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <FotoPerfilHistorias
            token={token}
            miembroId={sesion?.id ?? perfil.id}
            fotoUrl={perfil.fotoUrl}
            nombre={perfil.nombre}
            tamano={76}
            alTocarSinHistorias={() => setHojaFoto(true)}
          >
            <button
              type="button"
              onClick={() => setHojaFoto(true)}
              aria-label="Cambiar foto de perfil"
              className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-page-bg bg-fill-primary text-on-primary"
            >
              <IconPlus size={14} />
            </button>
          </FotoPerfilHistorias>
          <div className="grid flex-1 grid-cols-3 text-center">
            <div>
              <p className="text-lg font-semibold text-text-accent">{perfil.stats.numRutas}</p>
              <p className="text-xs text-text-muted">rutas</p>
            </div>
            <div>
              <p className="text-lg font-semibold text-text-accent">{perfil.stats.kmTotales}</p>
              <p className="text-xs text-text-muted">km totales</p>
            </div>
            <div>
              <p className="text-lg font-semibold text-text-accent">
                {formatearDuracionCorta(perfil.stats.duracionMinutos)}
              </p>
              <p className="text-xs text-text-muted">tiempo</p>
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-text-primary">{perfil.nombre}</h1>
          <p className="text-sm text-text-secondary">{lineaBajoNombre(perfil)}</p>
        </div>

        {perfil.presentacion && (
          <p className="whitespace-pre-line break-words text-sm text-text-primary">{perfil.presentacion}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/perfil/editar")}
            className="card h-9 min-w-0 flex-1 truncate text-sm font-semibold text-text-primary"
          >
            Editar perfil
          </button>
          <AccesosPerfil
            oculto={perfil.modoOculto}
            eventosHoy={eventosHoyCalendario}
            onCambiarOculto={alternarModoOculto}
            onAbrirCalendario={() => setMostrarCalendario(true)}
          />
        </div>

        <TarjetaPerfil musica={perfil.musica} enlaces={perfil.enlaces} />

        {editandoEstado ? (
          <form onSubmit={publicarEstado} className="flex gap-2">
            <input
              type="text"
              autoComplete="off"
              autoFocus
              {...noAutofillEstado}
              placeholder="¿Qué estás haciendo?"
              value={nuevoEstado}
              onChange={(e) => setNuevoEstado(e.target.value)}
              className="min-w-0 flex-1 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
            />
            <button type="submit" className="btn-hero rounded-app px-4 py-2 text-sm">
              Publicar
            </button>
            <button
              type="button"
              aria-label="Cancelar"
              onClick={() => {
                setEditandoEstado(false);
                setNuevoEstado("");
              }}
              className="px-1 text-text-secondary"
            >
              <IconX size={18} />
            </button>
          </form>
        ) : perfil.estado ? (
          <div className="flex items-center justify-between gap-2 rounded-full border border-border bg-surface-2 px-4 py-2">
            <p className="min-w-0 truncate text-sm text-text-secondary">
              &quot;{perfil.estado.texto}&quot;
            </p>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                aria-label="Editar estado"
                onClick={() => setEditandoEstado(true)}
                className="text-text-accent"
              >
                <IconPencil size={16} />
              </button>
              <button type="button" onClick={borrarEstado} className="text-xs text-fill-warning underline">
                Quitar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditandoEstado(true)}
            className="rounded-full border border-dashed border-border px-4 py-2 text-left text-sm text-text-muted"
          >
            ¿Qué estás haciendo? (dura 8 h)
          </button>
        )}

        <div className="flex flex-wrap gap-2">
          <span className="rounded-app border border-border px-3 py-1 text-xs text-text-secondary">
            {perfil.stats.kmOficiales} km oficiales
          </span>
          <span className="rounded-app border border-border px-3 py-1 text-xs text-text-secondary">
            {perfil.stats.asistencias} asistencias
          </span>
          <span className="rounded-app border border-border px-3 py-1 text-xs text-text-secondary">
            {perfil.stats.eventos} eventos
          </span>
        </div>

        <ImageUploadCrop ref={recorteFotoRef} sinBotones token={token} onSubido={guardarFoto} />
      </div>

      <div className="card flex flex-col gap-1.5 px-3 py-3">
        {siguienteMeta !== undefined ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-primary">Próxima meta: {siguienteMeta} km en una ruta</span>
              <span className="text-xs text-text-muted">
                mejor: {perfil.mejorDistanciaRuta.toFixed(1).replace(".", ",")} km
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-fill-primary"
                style={{
                  width: `${Math.min(100, Math.round((perfil.mejorDistanciaRuta / siguienteMeta) * 100))}%`,
                }}
              />
            </div>
          </>
        ) : (
          <p className="text-sm text-text-primary">Completaste todas las metas de distancia.</p>
        )}
      </div>

      <div className="flex justify-around">
        <button type="button" onClick={() => setHoja("tecnicas")} className="flex flex-col items-center gap-1">
          <span className={claseDestacado}>
            <IconSparkles size={22} />
          </span>
          <span className="text-xs text-text-secondary">
            Técnicas <b className="text-text-accent">{perfil.tecnicas.length}/{totalTecnicas}</b>
          </span>
        </button>
        <button type="button" onClick={() => setHoja("metas")} className="flex flex-col items-center gap-1">
          <span className={claseDestacado}>
            <IconTarget size={22} />
          </span>
          <span className="text-xs text-text-secondary">
            Metas <b className="text-text-accent">{metasLogradas}/{HITOS_DISTANCIA_KM.length}</b>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setHoja("reconocimientos")}
          className="flex flex-col items-center gap-1"
        >
          <span className={claseDestacado}>
            <IconHeart size={22} />
          </span>
          <span className="text-xs text-text-secondary">
            Reconoc. <b className="text-text-accent">{perfil.reconocimientos.length}</b>
          </span>
        </button>
        <button type="button" onClick={() => setHoja("historial")} className="flex flex-col items-center gap-1">
          <span className={claseDestacado}>
            <IconHistory size={22} />
          </span>
          <span className="text-xs text-text-secondary">
            Historial <b className="text-text-accent">{misRecorridos.length}</b>
          </span>
        </button>
      </div>

      <div className="-mx-4 flex border-b border-border">
        <button
          type="button"
          onClick={() => setPestana("fotos")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm ${
            pestana === "fotos"
              ? "border-b-2 border-border-accent font-semibold text-text-accent"
              : "text-text-muted"
          }`}
        >
          <IconPhoto size={16} /> Fotos
        </button>
        <button
          type="button"
          onClick={() => setPestana("publicaciones")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm ${
            pestana === "publicaciones"
              ? "border-b-2 border-border-accent font-semibold text-text-accent"
              : "text-text-muted"
          }`}
        >
          <IconPlayerPlay size={16} /> Publicaciones · {misPosts.length}
        </button>
      </div>

      {/* Ambas pestañas quedan montadas y solo se ocultan: así la galería no
          vuelve a cargar sus fotos cada vez que se cambia de pestaña. */}
      <div className={pestana === "fotos" ? "-mx-4" : "hidden"}>
        <GaleriaPerfil miembroId={perfil.id} esPropio token={token} />
      </div>

      <div className={pestana === "publicaciones" ? "flex flex-col gap-2" : "hidden"}>
        {misPosts.length === 0 && (
          <p className="text-sm text-text-secondary">Todavía no tienes publicaciones.</p>
        )}
        {(mostrarTodasPublicaciones ? misPosts : misPosts.slice(0, 2)).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => router.push(`/post?post=${p.id}`)}
            className="card flex items-center gap-3 p-2 text-left"
          >
            {miniaturaVideo(p) ? (
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-app bg-surface-2">
                <video
                  src={urlConPrimerCuadro(miniaturaVideo(p) ?? "")}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
                <IconPlayerPlay size={18} className="absolute inset-0 m-auto text-white" />
              </div>
            ) : p.fotos.length > 0 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.fotos[0]}
                alt={p.titulo}
                className="h-16 w-16 shrink-0 rounded-app object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-app bg-surface-2">
                <IconPhoto size={22} className="text-text-muted" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text-primary">{p.titulo}</p>
              <p className="truncate text-sm text-text-secondary">{p.resena}</p>
              <p className="mt-1 text-[11px] text-text-muted">
                {tiempoTranscurrido(p.createdAt)} · {p.reaccionesCount} me gusta
              </p>
            </div>
          </button>
        ))}
        {misPosts.length > 2 && (
          <button
            type="button"
            onClick={() => setMostrarTodasPublicaciones((v) => !v)}
            className="self-start text-xs text-text-accent underline"
          >
            {mostrarTodasPublicaciones ? "Ocultar" : `Mostrar todas (${misPosts.length})`}
          </button>
        )}
      </div>

      {/* mb-16 (64px) es a propósito solo acá, no en SwipeNavigator.tsx: ese
          contenedor lo comparten todas las pestañas (Chat incluido), y
          agregarle más aire ahí generaba un hueco enorme bajo la caja de
          texto del Chat. Medido en un dispositivo real (?debug=1 en
          BottomNav.tsx): el botón redondo del Mapa se superpone ~55px sobre
          el último elemento cuando el contenedor solo tiene su padding
          normal (16px) -- 64px de margen acá deja ~8px de aire, ajustado a
          propósito para que no se vea un hueco grande. */}
      <div className="mb-16 flex gap-2">
        <button
          type="button"
          onClick={logout}
          className="card flex-1 px-4 py-3 text-sm text-fill-warning"
        >
          Cerrar sesión
        </button>
        <button
          type="button"
          aria-label="Información legal"
          onClick={abrirLegal}
          className="card flex w-12 flex-none items-center justify-center text-text-secondary"
        >
          <IconInfoCircle size={20} />
        </button>
      </div>

      {hoja === "legal" && (
        <HojaInferior titulo="Información y privacidad" onCerrar={() => setHoja(null)}>
          {[
            { texto: "Personas bloqueadas", ruta: "/bloqueados", cuenta: numBloqueados },
            { texto: "Términos y normas de convivencia", ruta: "/terminos", cuenta: null },
            { texto: "Política de privacidad", ruta: "/privacidad", cuenta: null },
            { texto: "Eliminar mi cuenta", ruta: "/eliminar-mi-cuenta", cuenta: null },
          ].map((e) => (
            <button
              key={e.ruta}
              type="button"
              onClick={() => router.push(e.ruta)}
              className="flex items-center justify-between gap-2 border-t border-border py-3 text-left text-sm text-text-primary"
            >
              <span className="min-w-0 flex-1">{e.texto}</span>
              {e.cuenta !== null && e.cuenta > 0 && (
                <span className="rounded-full bg-surface-2 px-2 text-xs font-bold text-text-secondary">{e.cuenta}</span>
              )}
              <span aria-hidden className="text-text-muted">
                ›
              </span>
            </button>
          ))}
        </HojaInferior>
      )}

      {hoja === "tecnicas" && (
        <HojaInferior
          titulo="Técnicas dominadas"
          detalle={`${perfil.tecnicas.length} / ${totalTecnicas}`}
          onCerrar={() => setHoja(null)}
        >
          {CATALOGO_TECNICAS.map((cat) => (
            <div key={cat.categoria} className="flex flex-col gap-1.5">
              <h3 className="text-sm font-semibold text-text-secondary">{cat.categoria}</h3>
              <div className="flex flex-wrap gap-2">
                {cat.tecnicas.map((t) => (
                  <button
                    key={t.clave}
                    type="button"
                    onClick={() => onClickTecnica(t.clave, t.etiqueta)}
                    className={`rounded-app px-3 py-1 text-sm ${
                      perfil.tecnicas.includes(t.clave)
                        ? "btn-hero"
                        : "border border-border text-text-secondary"
                    }`}
                  >
                    {t.etiqueta}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </HojaInferior>
      )}

      {hoja === "metas" && (
        <HojaInferior
          titulo="Distancias Alcanzadas"
          detalle={`${metasLogradas} / ${HITOS_DISTANCIA_KM.length}`}
          onCerrar={() => setHoja(null)}
        >
          <p className="text-sm text-text-secondary">
            Cada hito se desbloquea al completar esa distancia en una sola ruta — no se suman
            varias sesiones.
          </p>
          <div className="flex flex-wrap gap-2">
            {HITOS_DISTANCIA_KM.map((km) => {
              const desbloqueado = perfil.mejorDistanciaRuta >= km;
              const disponible = !desbloqueado && km === siguienteMeta;
              return (
                <div
                  key={km}
                  className={`flex items-center gap-1.5 rounded-app px-3 py-1 text-sm ${
                    desbloqueado
                      ? "btn-hero"
                      : disponible
                        ? "border-2 border-border-accent text-text-accent"
                        : "border border-border text-text-muted opacity-60"
                  }`}
                >
                  {desbloqueado ? (
                    <IconCheck size={14} />
                  ) : disponible ? (
                    <IconTarget size={14} />
                  ) : (
                    <IconLock size={14} />
                  )}
                  {km} km
                </div>
              );
            })}
          </div>
        </HojaInferior>
      )}

      {hoja === "reconocimientos" && (
        <HojaInferior
          titulo="Reconocimientos recibidos"
          detalle={`${perfil.reconocimientos.length}`}
          onCerrar={() => setHoja(null)}
        >
          {perfil.reconocimientos.length === 0 && (
            <p className="text-sm text-text-secondary">Todavía no tienes reconocimientos.</p>
          )}
          {perfil.reconocimientos.map((r) => (
            <div key={r.id} className="flex items-start gap-2">
              <Avatar fotoUrl={r.deFotoUrl} nombre={r.deNombre} tamano={32} />
              <p className="text-sm text-text-secondary">
                <span className="font-semibold text-text-primary">{r.deNombre}:</span> {r.texto}
                <span className="mt-0.5 block text-[10px] text-text-secondary/70">
                  {tiempoTranscurrido(r.createdAt)}
                </span>
              </p>
            </div>
          ))}
        </HojaInferior>
      )}

      {hoja === "historial" && (
        <HojaInferior
          titulo="Historial de recorridos"
          detalle={`${misRecorridos.length}`}
          onCerrar={() => setHoja(null)}
        >
          {misRecorridos.length === 0 && (
            <p className="text-sm text-text-secondary">Todavía no tienes recorridos.</p>
          )}
          {misRecorridos.length > 0 && (
            <>
              {/* El filtro queda fijo y solo se desplaza la lista. `shrink-0`
                  es necesario: al tener desplazamiento horizontal, la hoja lo
                  aplastaba cuando la lista era más alta que la pantalla. */}
              <div className="flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-1">
                <select
                  value={filtroFecha}
                  onChange={(e) => setFiltroFecha(e.target.value as FiltroFecha)}
                  className="shrink-0 rounded-app border border-border bg-surface-2 px-2 py-1 text-xs text-text-primary outline-none"
                >
                  {OPCIONES_FILTRO_FECHA.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.etiqueta}
                    </option>
                  ))}
                </select>
                {filtroFecha === "personalizado" && (
                  <>
                    <input
                      type="date"
                      value={fechaDesde}
                      onChange={(e) => setFechaDesde(e.target.value)}
                      className="w-[130px] shrink-0 rounded-app border border-border bg-surface-2 px-2 py-1 text-xs text-text-primary outline-none"
                    />
                    <span className="shrink-0 text-xs text-text-secondary">a</span>
                    <input
                      type="date"
                      value={fechaHasta}
                      onChange={(e) => setFechaHasta(e.target.value)}
                      className="w-[130px] shrink-0 rounded-app border border-border bg-surface-2 px-2 py-1 text-xs text-text-primary outline-none"
                    />
                  </>
                )}
              </div>

              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
                {recorridosFiltrados.length === 0 && (
                  <p className="text-sm text-text-secondary">
                    No hay recorridos que coincidan con el filtro.
                  </p>
                )}

                {(mostrarTodosRecorridos ? recorridosFiltrados : recorridosFiltrados.slice(0, 2)).map(
                  (r) => (
                    <div
                      key={r.id}
                      className="grid grid-cols-4 gap-1.5 rounded-app border border-border bg-surface-2 px-2 py-2 text-center"
                    >
                      <div>
                        <p className="text-sm text-text-primary">
                          {new Date(r.createdAt).toLocaleDateString("es-CL")}
                        </p>
                        <p className="text-[10px] text-text-muted">fecha</p>
                      </div>
                      <div>
                        <p className="text-sm text-text-primary">{r.distanciaKm.toFixed(2)} km</p>
                        <p className="text-[10px] text-text-muted">distancia</p>
                      </div>
                      <div>
                        <p className="text-sm text-text-primary">
                          {formatearDuracionCorta(Math.round(r.duracionSeg / 60))}
                        </p>
                        <p className="text-[10px] text-text-muted">tiempo</p>
                      </div>
                      <div>
                        <p
                          className={
                            r.tipo === "ruta" ? "text-sm text-text-accent" : "text-sm text-text-primary"
                          }
                        >
                          {r.tipo === "ruta" ? "Ruta" : "Libre"}
                          {!r.mapeado && " · SM"}
                        </p>
                        <p className="text-[10px] text-text-muted">tipo</p>
                      </div>
                    </div>
                  ),
                )}
                {recorridosFiltrados.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setMostrarTodosRecorridos((v) => !v)}
                    className="self-start text-xs text-text-accent underline"
                  >
                    {mostrarTodosRecorridos
                      ? "Ocultar"
                      : `Mostrar todos (${recorridosFiltrados.length})`}
                  </button>
                )}

                {filtroFecha !== "todos" && recorridosFiltrados.length > 0 && (
                  <div className="flex gap-2">
                    <div className="flex-1 rounded-app bg-surface-2 p-2 text-center">
                      <p className="text-sm font-semibold text-text-accent">
                        {recorridosFiltrados.reduce((s, r) => s + r.distanciaKm, 0).toFixed(2)} km
                      </p>
                      <p className="text-[10px] text-text-muted">total distancia</p>
                    </div>
                    <div className="flex-1 rounded-app bg-surface-2 p-2 text-center">
                      <p className="text-sm font-semibold text-text-accent">
                        {formatearDuracionCorta(
                          Math.round(recorridosFiltrados.reduce((s, r) => s + r.duracionSeg, 0) / 60),
                        )}
                      </p>
                      <p className="text-[10px] text-text-muted">total tiempo</p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </HojaInferior>
      )}

      {hojaFoto && (
        <HojaInferior titulo="Foto de perfil" onCerrar={() => setHojaFoto(false)}>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setHojaFoto(false);
                recorteFotoRef.current?.abrirCamara();
              }}
              className="flex items-center gap-3 rounded-app border border-border bg-surface-2 px-4 py-3 text-sm text-text-primary"
            >
              <IconCamera size={20} className="text-text-accent" />
              Tomar foto
            </button>
            <button
              type="button"
              onClick={() => {
                setHojaFoto(false);
                recorteFotoRef.current?.abrirGaleria();
              }}
              className="flex items-center gap-3 rounded-app border border-border bg-surface-2 px-4 py-3 text-sm text-text-primary"
            >
              <IconPhoto size={20} className="text-text-accent" />
              Elegir de la galería
            </button>
            {perfil.fotoUrl && (
              <button
                type="button"
                onClick={() => {
                  setHojaFoto(false);
                  quitarFoto();
                }}
                className="flex items-center gap-3 rounded-app border border-fill-warning/40 bg-surface-2 px-4 py-3 text-sm text-fill-warning"
              >
                <IconTrash size={20} />
                Quitar foto
              </button>
            )}
          </div>
        </HojaInferior>
      )}

      {confirmarTecnica?.paso === 1 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">{confirmarTecnica.etiqueta}</h2>
            <p className="text-sm text-text-secondary">¿Estás seguro de que dominas esta técnica?</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={confirmarPrimerPaso}
                className="btn-hero flex-1 rounded-app px-4 py-2 text-sm"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmarTecnica(null)}
                className="rounded-app border border-border px-4 py-2 text-sm text-text-secondary"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmarTecnica?.paso === 2 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">{confirmarTecnica.etiqueta}</h2>
            <p className="text-sm text-text-secondary">
              ¿Seguro? Recuerda que esta sección representa las técnicas que realmente dominas.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={confirmarSegundoPaso}
                className="btn-hero rounded-app px-4 py-2 text-sm"
              >
                Sí, la domino
              </button>
              <button
                type="button"
                onClick={() => setConfirmarTecnica(null)}
                className="rounded-app border border-border px-4 py-2 text-sm text-text-secondary"
              >
                No, me equivoqué
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarCalendario && (
        <CalendarioPanel
          propioId={sesion?.id}
          token={token}
          diaInicial={diaAgenda}
          onCerrar={() => {
            setMostrarCalendario(false);
            setDiaAgenda(null);
          }}
        />
      )}
    </div>
  );
}

// Hoja que sube desde abajo (se cierra tocando afuera o la X). Se usa para los
// temas del perfil que antes eran tarjetas siempre abiertas. El borde inferior
// deja aire para el menú de abajo y el botón redondo del Mapa.
function HojaInferior({
  titulo,
  detalle,
  onCerrar,
  children,
}: {
  titulo: string;
  detalle?: string;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" data-no-swipe onClick={onCerrar}>
      <div
        className="card mx-auto flex max-h-[80vh] w-full max-w-md flex-col gap-3 overflow-y-auto px-4 pb-24 pt-3"
        style={{ borderRadius: "22px 22px 0 0" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-text-accent">{titulo}</h2>
          <div className="flex items-center gap-3">
            {detalle && <span className="text-xs text-text-muted">{detalle}</span>}
            <button type="button" aria-label="Cerrar" onClick={onCerrar} className="text-text-secondary">
              <IconX size={18} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}