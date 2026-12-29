"use client";

// Avisos de la campana que no son sociales: publicaciones nuevas, video 3D listo, actividades, rutas
// revisadas y, para el administrador, lo que espera su revisión. Todo sale de
// consultas que la app ya usaba; qué se vio se recuerda en este teléfono.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  IconAlertTriangle,
  IconBuildingStore,
  IconCalendarEvent,
  IconCalendarOff,
  IconClock,
  IconFlag,
  IconMovie,
  IconPhoto,
  IconRoute,
  IconShield,
  IconSpeakerphone,
  IconStar,
  IconUserPlus,
} from "@tabler/icons-react";
import { Avatar } from "@/components/Avatar";
import { apiGet, ApiError } from "@/lib/api";
import { estadoInicial, marcarVista, publicacionesNuevas, type PublicacionesVistas } from "@/lib/avisosPublicaciones";
import { listarMesCalendario, type ItemCalendario } from "@/lib/calendario";
import { estadoFlyoverPorId } from "@/lib/flyover";
import { ETIQUETA_TIPO, type Publicacion, type TipoPublicacion } from "@/lib/publicaciones";
import { colaModeracion } from "@/lib/reportes";
import { colaRutas, misPublicaciones, type EstadoRuta, type PublicacionMia } from "@/lib/rutasComunidad";
import { tiempoTranscurrido } from "@/lib/tiempo";
import { EVENTO_VIDEOS_PEDIDOS, olvidarVideoPedido, videosPedidos } from "@/lib/videosPedidos";

// MisRutasPanel usa Leaflet (necesita el navegador), igual que en BottomNav.
const MisRutasPanel = dynamic(
  () => import("@/components/Mapa/MisRutasPanel").then((m) => m.MisRutasPanel),
  { ssr: false },
);

const MINUTOS_POR_EMPEZAR = 120;

type Destino =
  | { tipo: "video"; videoId: number; recorridoId: number }
  | { tipo: "agenda"; clave: string; fecha: string }
  | { tipo: "ruta"; rutaId: number; estado: EstadoRuta }
  | { tipo: "publicacion"; publicacionId: number }
  | { tipo: "admin"; ver: "registro" | "impulsa" | "rutas" | "reportes" };

export interface Aviso {
  clave: string;
  Icono: typeof IconMovie;
  color: string;
  titulo: string;
  detalle: string;
  destino: Destino;
  // Cuántas cosas representa (para el número de la campana).
  cantidad: number;
  prioridad: number;
}

export const DORADO = "#e7c168";
export const ROJO = "#e5675a";
export const AZUL = "#4a9de0";
export const MORADO = "#9b7fd4";
export const VERDE = "#5fae4e";

// Orden de la lista «Para ti»: lo urgente primero (menor número, más arriba).
export const PRIORIDAD = {
  cancelada: 0,
  rodada: 1,
  porEmpezar: 2,
  invitacion: 3,
  mencion: 4,
  video: 5,
  ruta: 6,
  manana: 7,
  publicacion: 8,
  social: 9,
};

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const texto = localStorage.getItem(clave);
    return texto ? (JSON.parse(texto) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function escribir(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento el aviso puede repetirse; no afecta nada más.
  }
}

const claveVistos = (miembroId: number) => `legion-roller:avisos-vistos:${miembroId}`;
const claveRutas = (miembroId: number) => `legion-roller:rutas-vistas:${miembroId}`;
const clavePublicaciones = (miembroId: number) => `legion-roller:publicaciones-vistas:${miembroId}`;

function fechaLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "vie 18"; si es de otro mes se agrega, para que no se confunda.
export function diaCorto(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  const dia = `${["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][new Date(a, m - 1, d).getDay()]} ${d}`;
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return m - 1 === new Date().getMonth() ? dia : `${dia} ${meses[m - 1]}`;
}

function avisosDeAgenda(items: ItemCalendario[], vistos: string[]): Aviso[] {
  const ahora = new Date();
  const hoy = fechaLocal(ahora);
  const manana = fechaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1));
  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
  const avisos: Aviso[] = [];

  for (const it of items) {
    if (it.origen !== "actividad") continue;
    const agregar = (tipo: "cancelada" | "porEmpezar" | "manana", Icono: typeof IconMovie, color: string, titulo: string, detalle: string) => {
      const clave = `${tipo}:${it.id}:${it.fecha}`;
      if (vistos.includes(clave)) return;
      avisos.push({ clave, Icono, color, titulo, detalle, cantidad: 1, prioridad: PRIORIDAD[tipo], destino: { tipo: "agenda", clave, fecha: it.fecha } });
    };

    if (it.cancelada) {
      if (!it.esCreador && it.fecha >= hoy) {
        const motivo = it.motivoCancelacion ? ` · ${it.motivoCancelacion}` : "";
        agregar("cancelada", IconCalendarOff, ROJO, "Actividad cancelada", `${it.titulo} · ${diaCorto(it.fecha)}${motivo}`);
      }
      continue;
    }

    const hora = it.hora ? ` · ${it.hora}` : "";
    if (it.fecha === hoy && it.hora) {
      const [h, m] = it.hora.split(":").map(Number);
      const faltan = h * 60 + m - minutosAhora;
      if (faltan >= 0 && faltan <= MINUTOS_POR_EMPEZAR) {
        const lugar = it.puntoEncuentro ? ` · ${it.puntoEncuentro}` : "";
        agregar("porEmpezar", IconClock, AZUL, "Tu actividad está por empezar", `${it.titulo}${hora}${lugar}`);
      }
    } else if (it.fecha === manana) {
      agregar("manana", IconCalendarEvent, MORADO, "Actividad mañana", `${it.titulo}${hora}`);
    }
  }
  return avisos;
}

const TEXTO_RUTA: Partial<Record<EstadoRuta, [string, string, string]>> = {
  aprobada: ["Tu ruta fue aprobada", "ya está en el mapa", VERDE],
  correccion: ["Tu ruta necesita una corrección", "revisa Mis publicaciones", DORADO],
  rechazada: ["Tu ruta no fue aprobada", "revisa Mis publicaciones", ROJO],
  retirada: ["Tu ruta fue retirada", "ya no está en el mapa", ROJO],
};

function avisosDeRutas(rutas: PublicacionMia[], miembroId: number): Aviso[] {
  const guardado = leer<Record<string, EstadoRuta> | null>(claveRutas(miembroId), null);
  // La primera vez solo se toma nota de cómo están: lo antiguo no es novedad.
  if (!guardado) {
    escribir(claveRutas(miembroId), Object.fromEntries(rutas.map((r) => [r.id, r.estado])));
    return [];
  }
  // Si volvió a revisión, la próxima respuesta vuelve a ser novedad.
  const enRevision = rutas.filter((r) => r.estado === "pendiente" && guardado[r.id] !== "pendiente");
  if (enRevision.length > 0) {
    escribir(claveRutas(miembroId), { ...guardado, ...Object.fromEntries(enRevision.map((r) => [r.id, r.estado])) });
  }
  return rutas.flatMap((r) => {
    const texto = TEXTO_RUTA[r.estado];
    if (!texto || guardado[r.id] === r.estado) return [];
    const [titulo, sigue, color] = texto;
    return [
      {
        clave: `ruta:${r.id}:${r.estado}`,
        Icono: IconRoute,
        color,
        titulo,
        detalle: `«${r.nombre}» · ${sigue}`,
        cantidad: 1,
        prioridad: PRIORIDAD.ruta,
        destino: { tipo: "ruta" as const, rutaId: r.id, estado: r.estado },
      },
    ];
  });
}

// Mismos colores que el aviso que llega al celular (publicaciones.service.ts).
const MARCA_PUBLICACION: Record<TipoPublicacion, [typeof IconMovie, string]> = {
  comunicado: [IconSpeakerphone, DORADO],
  rodada: [IconRoute, VERDE],
  evento: [IconCalendarEvent, MORADO],
  resumen: [IconPhoto, DORADO],
  alerta: [IconAlertTriangle, ROJO],
  estado_rutas: [IconRoute, AZUL],
  anuncio: [IconStar, MORADO],
  consejo: [IconShield, AZUL],
};

function avisosDePublicaciones(lista: Publicacion[], miembroId: number): Aviso[] {
  let estado = leer<PublicacionesVistas | null>(clavePublicaciones(miembroId), null);
  if (!estado) {
    estado = estadoInicial(lista);
    escribir(clavePublicaciones(miembroId), estado);
  }
  return publicacionesNuevas(lista, estado).map((p) => {
    const tipo = p.tipo as TipoPublicacion;
    const [Icono, color] = MARCA_PUBLICACION[tipo] ?? [IconSpeakerphone, DORADO];
    const cuando = p.fecha ? `${diaCorto(p.fecha)}${p.hora ? ` · ${p.hora}` : ""}` : tiempoTranscurrido(p.createdAt);
    return {
      clave: `publicacion:${p.id}`,
      Icono,
      color,
      titulo: ETIQUETA_TIPO[tipo] ?? "Nueva publicación",
      detalle: `${p.titulo} · ${cuando}`,
      cantidad: 1,
      prioridad: PRIORIDAD.publicacion,
      destino: { tipo: "publicacion" as const, publicacionId: p.id },
    };
  });
}

async function avisosDeVideos(token: string): Promise<Aviso[]> {
  const avisos: Aviso[] = [];
  for (const id of videosPedidos()) {
    try {
      const video = await estadoFlyoverPorId(id, token);
      if (video.estado === "error") olvidarVideoPedido(id);
      if (video.estado !== "listo") continue;
      avisos.push({
        clave: `video:${id}`,
        Icono: IconMovie,
        color: DORADO,
        titulo: "Tu video 3D está listo",
        detalle: "Toca para verlo y compartirlo",
        cantidad: 1,
        prioridad: PRIORIDAD.video,
        destino: { tipo: "video", videoId: id, recorridoId: video.recorridoId },
      });
    } catch (e) {
      // Ya no existe o es de otra cuenta. Un corte de señal no borra nada.
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) olvidarVideoPedido(id);
    }
  }
  return avisos;
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

async function avisosDeAdmin(token: string): Promise<Aviso[]> {
  const cuantos = (pedido: Promise<number>) => pedido.catch(() => 0);
  const [registro, impulsa, rutas, reportes] = await Promise.all([
    cuantos(apiGet<unknown[]>("/auth/solicitudes", token).then((l) => l.length)),
    cuantos(apiGet<unknown[]>("/emprendedores/solicitudes", token).then((l) => l.length)),
    cuantos(colaRutas(token).then((c) => c.pendientes.length)),
    cuantos(colaModeracion(token).then((c) => c.denunciados.length)),
  ]);
  const avisos: Aviso[] = [];
  const agregar = (
    ver: "registro" | "impulsa" | "rutas" | "reportes",
    cantidad: number,
    Icono: typeof IconMovie,
    color: string,
    titulo: string,
    detalle: string,
  ) => {
    if (cantidad > 0) {
      avisos.push({ clave: `admin:${ver}`, Icono, color, titulo, detalle, cantidad, prioridad: 0, destino: { tipo: "admin", ver } });
    }
  };
  agregar("registro", registro, IconUserPlus, DORADO, `${plural(registro, "persona quiere", "personas quieren")} registrarse`, "Toca para aprobar o rechazar");
  agregar("impulsa", impulsa, IconBuildingStore, AZUL, `${plural(impulsa, "emprendimiento espera", "emprendimientos esperan")} revisión`, "Impulsa");
  agregar("rutas", rutas, IconRoute, VERDE, `${plural(rutas, "ruta", "rutas")} por revisar`, "Enviadas por integrantes");
  agregar("reportes", reportes, IconFlag, ROJO, plural(reportes, "reporte del mapa denunciado", "reportes del mapa denunciados"), "Toca para revisar");
  return avisos;
}

export function useAvisos(token: string | null, miembroId: number | null, esAdmin: boolean, activo: boolean) {
  const [videos, setVideos] = useState<Aviso[]>([]);
  const [agenda, setAgenda] = useState<Aviso[]>([]);
  const [rutas, setRutas] = useState<Aviso[]>([]);
  const [publicaciones, setPublicaciones] = useState<Aviso[]>([]);
  const [admin, setAdmin] = useState<Aviso[]>([]);
  const habilitado = !!token && miembroId !== null && activo;

  const revisarVideos = useCallback(() => {
    if (!token || !habilitado) return;
    avisosDeVideos(token).then(setVideos, () => {});
  }, [token, habilitado]);

  // Lo que falle (sin señal) conserva lo último que se vio.
  const revisarResto = useCallback(() => {
    if (!token || miembroId === null || !habilitado) return;
    const hoy = new Date();
    const siguiente = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
    Promise.all([
      listarMesCalendario(hoy.getFullYear(), hoy.getMonth() + 1, token),
      listarMesCalendario(siguiente.getFullYear(), siguiente.getMonth() + 1, token),
    ]).then(
      ([a, b]) => setAgenda(avisosDeAgenda([...a, ...b], leer<string[]>(claveVistos(miembroId), []))),
      () => {},
    );
    misPublicaciones(token).then((r) => setRutas(avisosDeRutas(r.rutas, miembroId)), () => {});
    apiGet<Publicacion[]>("/publicaciones", token).then(
      (l) => setPublicaciones(avisosDePublicaciones(l, miembroId)),
      () => {},
    );
    if (esAdmin) avisosDeAdmin(token).then(setAdmin, () => {});
  }, [token, miembroId, esAdmin, habilitado]);

  useEffect(() => {
    revisarVideos();
    revisarResto();
    const cadaVideo = setInterval(revisarVideos, 20000);
    const cadaResto = setInterval(revisarResto, 60000);
    window.addEventListener(EVENTO_VIDEOS_PEDIDOS, revisarVideos);
    return () => {
      clearInterval(cadaVideo);
      clearInterval(cadaResto);
      window.removeEventListener(EVENTO_VIDEOS_PEDIDOS, revisarVideos);
    };
  }, [revisarVideos, revisarResto]);

  // Al tocar un aviso personal se da por visto; los de administración se van
  // solos cuando se resuelven.
  function marcarVisto({ clave, destino }: Aviso) {
    if (miembroId === null) return;
    if (destino.tipo === "video") {
      setVideos((l) => l.filter((a) => a.clave !== clave));
      olvidarVideoPedido(destino.videoId);
    } else if (destino.tipo === "agenda") {
      setAgenda((l) => l.filter((a) => a.clave !== clave));
      const vistos = leer<string[]>(claveVistos(miembroId), []);
      escribir(claveVistos(miembroId), [...vistos, destino.clave].slice(-200));
    } else if (destino.tipo === "ruta") {
      setRutas((l) => l.filter((a) => a.clave !== clave));
      const guardado = leer<Record<string, EstadoRuta>>(claveRutas(miembroId), {});
      escribir(claveRutas(miembroId), { ...guardado, [destino.rutaId]: destino.estado });
    } else if (destino.tipo === "publicacion") {
      setPublicaciones((l) => l.filter((a) => a.clave !== clave));
      const estado = leer<PublicacionesVistas | null>(clavePublicaciones(miembroId), null);
      if (estado) escribir(clavePublicaciones(miembroId), marcarVista(estado, destino.publicacionId));
    }
  }

  const personales = habilitado ? [...videos, ...agenda, ...rutas, ...publicaciones] : [];
  const deAdmin = habilitado && esAdmin ? admin : [];
  return {
    personales,
    admin: deAdmin,
    total: [...personales, ...deAdmin].reduce((suma, a) => suma + a.cantidad, 0),
    marcarVisto,
    refrescar: () => {
      revisarVideos();
      revisarResto();
    },
  };
}

export type Avisos = ReturnType<typeof useAvisos>;

export interface FilaCampana {
  clave: string;
  prioridad: number;
  marca: ReactNode;
  titulo: string;
  detalle: string;
  onClick: () => void;
}

export function MarcaIcono({ Icono, color }: { Icono: typeof IconMovie; color: string }) {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
      style={{ color, backgroundColor: `${color}2b` }}
    >
      <Icono size={18} />
    </span>
  );
}

// Aviso de una persona: su foto, con una marca de color según lo que hizo.
export function MarcaPersona({
  fotoUrl,
  nombre,
  Icono,
  color,
}: {
  fotoUrl: string | null;
  nombre: string;
  Icono: typeof IconMovie;
  color: string;
}) {
  return (
    <span className="relative h-8 w-8 shrink-0">
      <Avatar fotoUrl={fotoUrl} nombre={nombre} tamano={32} />
      <span
        className="absolute -bottom-1 -right-1 flex h-[17px] w-[17px] items-center justify-center rounded-full text-[#0c121c] ring-2 ring-page-bg"
        style={{ backgroundColor: color }}
      >
        <Icono size={11} />
      </span>
    </span>
  );
}

function Fila({ fila }: { fila: FilaCampana }) {
  return (
    <button
      type="button"
      onClick={fila.onClick}
      className="flex w-full items-center gap-2.5 border-t border-border p-2 text-left text-text-primary first:border-t-0 hover:bg-bg-accent"
    >
      {fila.marca}
      <span className="min-w-0 flex-1 text-[13px] font-semibold leading-tight">
        {fila.titulo}
        <span className="mt-0.5 block text-[11px] font-normal text-text-secondary">{fila.detalle}</span>
      </span>
    </button>
  );
}

const ENCABEZADO = "px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-text-accent";

// Lo de administración va primero y aparte; el resto, ordenado por urgencia.
export function ListaAvisos({
  avisos,
  sociales,
  onElegir,
}: {
  avisos: Avisos;
  sociales: FilaCampana[];
  onElegir: (a: Aviso) => void;
}) {
  const comoFila = (a: Aviso): FilaCampana => ({
    clave: a.clave,
    prioridad: a.prioridad,
    marca: <MarcaIcono Icono={a.Icono} color={a.color} />,
    titulo: a.titulo,
    detalle: a.detalle,
    onClick: () => onElegir(a),
  });
  const personales = [...avisos.personales.map(comoFila), ...sociales].sort((a, b) => a.prioridad - b.prioridad);
  return (
    <>
      {avisos.admin.length > 0 && (
        <>
          <p className={ENCABEZADO}>Administración</p>
          <div>
            {avisos.admin.map((a) => (
              <Fila key={a.clave} fila={comoFila(a)} />
            ))}
          </div>
          {personales.length > 0 && <p className={ENCABEZADO}>Para ti</p>}
        </>
      )}
      <div>
        {personales.map((f) => (
          <Fila key={f.clave} fila={f} />
        ))}
      </div>
    </>
  );
}
// Abre el aviso elegido: la mayoría navega; el video y la ruta abren «Mis
// rutas» encima de la pantalla actual.
export function useAbrirAviso(token: string | null, avisos: Avisos) {
  const router = useRouter();
  const [ventana, setVentana] = useState<{ recorridoId: number | null } | null>(null);

  function abrir(aviso: Aviso) {
    const { destino } = aviso;
    avisos.marcarVisto(aviso);
    if (destino.tipo === "video") setVentana({ recorridoId: destino.recorridoId });
    else if (destino.tipo === "ruta") setVentana({ recorridoId: null });
    // `t` cambia en cada toque para que la pantalla vuelva a reaccionar.
    else if (destino.tipo === "agenda") router.push(`/perfil?calendario=1&dia=${destino.fecha}&t=${Date.now()}`);
    else if (destino.tipo === "publicacion") router.push(`/comunidad?publicacion=${destino.publicacionId}&t=${Date.now()}`);
    else router.push(`/admin?ver=${destino.ver}&t=${Date.now()}`);
  }

  const panel = ventana && (
    <MisRutasPanel
      token={token}
      compartirRecorridoId={ventana.recorridoId}
      tabCompartir={ventana.recorridoId === null ? undefined : "video3d"}
      vistaInicial={ventana.recorridoId === null ? "publicaciones" : "recorridos"}
      onClose={() => setVentana(null)}
    />
  );

  return { abrir, panel };
}
