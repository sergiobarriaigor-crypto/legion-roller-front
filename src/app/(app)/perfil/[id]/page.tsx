"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  IconCheck,
  IconChevronLeft,
  IconLock,
  IconMessageCircle,
  IconPhoto,
  IconPlayerPlay,
  IconSparkles,
  IconTarget,
  IconX,
} from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { apiGet, ApiError } from "@/lib/api";
import { salaIndividual } from "@/lib/chat";
import type { Post } from "@/lib/posts";
import { tiempoTranscurrido } from "@/lib/tiempo";
import { urlConPrimerCuadro } from "@/lib/videoMiniatura";
import { miniaturaVideo } from "@/lib/carrusel";
import {
  CATALOGO_TECNICAS,
  HITOS_DISTANCIA_KM,
  formatearDuracionCorta,
  lineaBajoNombre,
  perfilPublico,
  type PerfilPublico,
} from "@/lib/perfil";
import { GaleriaPerfil } from "@/components/Perfil/GaleriaPerfil";
import { FotoPerfilHistorias } from "@/components/Perfil/FotoPerfilHistorias";
import { TarjetaPerfil } from "@/components/Perfil/TarjetaPerfil";
import { MenuContenido } from "@/components/Convivencia/MenuContenido";

// Vista de solo lectura del perfil de OTRO miembro — se abre desde el chat, el
// mapa, las publicaciones y las historias. Usa el mismo diseño que "Mi perfil"
// (perfil/page.tsx), sin lo que solo tiene sentido para uno mismo: editar
// estado, reconocimientos, historial y cerrar sesión. Suma «Enviar mensaje».
export default function PerfilPublicoPage() {
  const params = useParams<{ id: string }>();
  const miembroId = Number(params.id);
  const router = useRouter();
  // La flecha para volver solo aparece cuando se llega desde un lugar al que se
  // puede regresar exactamente: la conversación del chat (`?desde=chat`), una
  // publicación o una historia (`?volver=<ruta interna>`). Desde el mapa no hay botón.
  const parametros = useSearchParams();
  const desdeChat = parametros.get("desde") === "chat";
  const volverParam = parametros.get("volver");
  // Solo rutas internas de la app (nunca "//otro-sitio" ni una dirección externa).
  const rutaVolver =
    volverParam && volverParam.startsWith("/") && !volverParam.startsWith("//") ? volverParam : null;
  const { sesion } = useSession();
  const token = sesion?.token ?? null;

  const [perfil, setPerfil] = useState<PerfilPublico | null>(null);
  const [error, setError] = useState("");
  const [hoja, setHoja] = useState<"tecnicas" | "metas" | null>(null);
  const [pestana, setPestana] = useState<"fotos" | "publicaciones">("fotos");
  const [posts, setPosts] = useState<Post[]>([]);
  const [mostrarTodas, setMostrarTodas] = useState(false);

  useEffect(() => {
    if (sesion?.id === miembroId) {
      router.replace("/perfil");
      return;
    }
    async function cargar() {
      try {
        const datos = await perfilPublico(miembroId, token);
        setPerfil(datos);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "No se pudo cargar el perfil.");
      }
      try {
        setPosts(await apiGet<Post[]>(`/posts?autorId=${miembroId}`, token));
      } catch {
        // Sin las publicaciones el perfil se muestra igual.
      }
    }
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [miembroId, token]);

  // Chat: vuelve a la conversación de la que se vino (si no hay historial, a la
  // lista de chats). Publicación o historia: reemplaza esta pantalla por la misma
  // publicación o historia, sin dejar el perfil en el historial.
  function volver() {
    if (rutaVolver) {
      router.replace(rutaVolver);
    } else if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/chat");
    }
  }

  if (error) {
    return <p className="text-sm text-fill-warning">{error}</p>;
  }
  if (!perfil) {
    return <p className="text-sm text-text-secondary">Cargando...</p>;
  }

  const totalTecnicas = CATALOGO_TECNICAS.reduce((n, c) => n + c.tecnicas.length, 0);
  const metasLogradas = HITOS_DISTANCIA_KM.filter((km) => perfil.mejorDistanciaRuta >= km).length;
  const siguienteMeta = HITOS_DISTANCIA_KM.find((km) => perfil.mejorDistanciaRuta < km);
  const claseDestacado =
    "flex h-[54px] w-[54px] items-center justify-center rounded-full border-2 border-border-accent bg-bg-accent text-text-accent";

  return (
    <div className="flex flex-col gap-3">
      {(desdeChat || rutaVolver) && (
        <button
          type="button"
          onClick={volver}
          aria-label={rutaVolver ? "Volver" : "Volver a la conversación"}
          className="-ml-1 flex h-9 w-9 items-center justify-center self-start text-text-secondary"
        >
          <IconChevronLeft size={22} />
        </button>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <FotoPerfilHistorias
            token={token}
            miembroId={miembroId}
            fotoUrl={perfil.fotoUrl}
            nombre={perfil.nombre}
            tamano={76}
          />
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

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-text-primary">{perfil.nombre}</h1>
            <p className="text-sm text-text-secondary">{lineaBajoNombre(perfil)}</p>
          </div>
          {/* A un administrador no se le denuncia ni bloquea desde aquí (para eso están los moderadores). */}
          {perfil.rol !== "admin" && (
            <MenuContenido
              tipo="perfil"
              contenidoId={miembroId}
              autorId={miembroId}
              autorNombre={perfil.nombre}
              onBloqueado={volver}
            />
          )}
        </div>

        {perfil.presentacion && (
          <p className="whitespace-pre-line break-words text-sm text-text-primary">{perfil.presentacion}</p>
        )}

        {sesion?.id && (
          <button
            type="button"
            onClick={() => router.push(`/chat/${salaIndividual(sesion.id!, miembroId)}?desde=perfil`)}
            className="btn-hero flex w-full items-center justify-center gap-2 rounded-app py-2.5 text-sm"
          >
            <IconMessageCircle size={18} aria-hidden="true" />
            Enviar mensaje
          </button>
        )}

        <TarjetaPerfil musica={perfil.musica} enlaces={perfil.enlaces} />

        {perfil.estado && (
          <div className="rounded-full border border-border bg-surface-2 px-4 py-2">
            <p className="truncate text-sm text-text-secondary">&quot;{perfil.estado.texto}&quot;</p>
          </div>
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
          <p className="text-sm text-text-primary">Completó todas las metas de distancia.</p>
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
      </div>

      <div className="-mx-4 flex border-b border-border">
        {(["fotos", "publicaciones"] as const).map((valor) => (
          <button
            key={valor}
            type="button"
            onClick={() => setPestana(valor)}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm ${
              pestana === valor ? "border-b-2 border-border-accent font-semibold text-text-accent" : "text-text-muted"
            }`}
          >
            {valor === "fotos" ? (
              <>
                <IconPhoto size={16} /> Fotos
              </>
            ) : (
              <>
                <IconPlayerPlay size={16} /> Publicaciones · {posts.length}
              </>
            )}
          </button>
        ))}
      </div>

      {/* mb-16: el botón redondo del Mapa se superpone sobre el último elemento
          (mismo criterio que en "Mi perfil"). */}
      <div className={pestana === "fotos" ? "-mx-4 mb-16" : "hidden"}>
        <GaleriaPerfil miembroId={perfil.id} esPropio={false} token={token} />
      </div>

      <div className={pestana === "publicaciones" ? "mb-16 flex flex-col gap-2" : "hidden"}>
        {posts.length === 0 && <p className="text-sm text-text-secondary">Todavía no tiene publicaciones.</p>}
        {(mostrarTodas ? posts : posts.slice(0, 2)).map((p) => (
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
              <img src={p.fotos[0]} alt={p.titulo} className="h-16 w-16 shrink-0 rounded-app object-cover" />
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
        {posts.length > 2 && (
          <button
            type="button"
            onClick={() => setMostrarTodas((v) => !v)}
            className="self-start text-xs text-text-accent underline"
          >
            {mostrarTodas ? "Ocultar" : `Mostrar todas (${posts.length})`}
          </button>
        )}
      </div>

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
                  <span
                    key={t.clave}
                    className={`rounded-app px-3 py-1 text-sm ${
                      perfil.tecnicas.includes(t.clave)
                        ? "btn-hero"
                        : "border border-border text-text-secondary"
                    }`}
                  >
                    {t.etiqueta}
                  </span>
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
    </div>
  );
}

// Hoja que sube desde abajo (se cierra tocando afuera o la X). Misma hoja que
// usa "Mi perfil"; el borde inferior deja aire para el menú de abajo y el
// botón redondo del Mapa.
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
