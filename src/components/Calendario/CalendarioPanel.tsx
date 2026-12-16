"use client";

import { useEffect, useState } from "react";
import {
  IconCake,
  IconCalendarEvent,
  IconChevronLeft,
  IconChevronRight,
  IconDotsVertical,
  IconFlag,
  IconMapPin,
  IconPlus,
  IconRollerSkating,
  IconSparkles,
  IconTargetArrow,
  IconUsersGroup,
  IconX,
} from "@tabler/icons-react";
import {
  listarMesCalendario,
  misInvitacionesPendientes,
  responderInvitacion,
  cancelarActividad,
  eliminarActividad,
  ETIQUETA_CATEGORIA,
  COLOR_CATEGORIA,
  type ItemCalendario,
  type InvitacionPendiente,
} from "@/lib/calendario";
import { Avatar } from "@/components/Avatar";
import { VisorFotoMensaje } from "@/components/Chat/VisorFotoMensaje";
import { CANCIONES_HISTORIA } from "@/lib/musicaHistorias";
import { CrearActividadModal } from "./CrearActividadModal";
import { EditarActividadModal } from "./EditarActividadModal";

// El apoyo visual guarda solo el id del catálogo (ver ApoyoVisualActividad.tsx)
// -- acá se resuelve al archivo real para poder reproducirlo. Si la pista se
// retiró del catálogo después de crear la actividad, simplemente no suena
// (mismo criterio que musicaNombre en Historia, sin romper nada).
function archivoMusica(musicaId: string | null): string | null {
  if (!musicaId) return null;
  return CANCIONES_HISTORIA.find((c) => c.id === musicaId)?.archivo ?? null;
}

const NOMBRES_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const NOMBRES_DIA = ["D", "L", "M", "M", "J", "V", "S"];
const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const ICONO_CATEGORIA: Record<string, typeof IconFlag> = {
  patinada_libre: IconRollerSkating,
  rodada: IconRollerSkating,
  entrenamiento: IconTargetArrow,
  reunion: IconUsersGroup,
  evento: IconCalendarEvent,
  otros: IconSparkles,
  cumpleanos: IconCake,
  feriado: IconFlag,
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function hoyStr() {
  const h = new Date();
  return `${h.getFullYear()}-${pad(h.getMonth() + 1)}-${pad(h.getDate())}`;
}

function nombreDia(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()]} ${d}`;
}

export function CalendarioPanel({
  propioId,
  token,
  onCerrar,
  diaInicial = null,
}: {
  propioId: number | null | undefined;
  token: string | null;
  onCerrar: () => void;
  // "AAAA-MM-DD": abre ese mes con el panel del día a la vista.
  diaInicial?: string | null;
}) {
  const hoy = new Date();
  const [anio, setAnio] = useState(diaInicial ? Number(diaInicial.slice(0, 4)) : hoy.getFullYear());
  const [mes, setMes] = useState(diaInicial ? Number(diaInicial.slice(5, 7)) : hoy.getMonth() + 1);
  // Día cuyo panel está abierto; null = se ve solo el mes.
  const [diaAbierto, setDiaAbierto] = useState<string | null>(diaInicial);
  const [items, setItems] = useState<ItemCalendario[]>([]);
  const [pendientes, setPendientes] = useState<InvitacionPendiente[]>([]);
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [menuAbiertoId, setMenuAbiertoId] = useState<number | null>(null);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [cancelandoId, setCancelandoId] = useState<number | null>(null);
  const [motivoCancelar, setMotivoCancelar] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  function recargar() {
    if (!token) return;
    setCargando(true);
    Promise.all([listarMesCalendario(anio, mes, token), misInvitacionesPendientes(token)])
      .then(([itemsRes, pendientesRes]) => {
        setItems(itemsRes);
        setPendientes(pendientesRes);
      })
      .catch(() => {})
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anio, mes, token]);

  function cambiarMes(delta: number) {
    let m = mes + delta;
    let a = anio;
    if (m < 1) {
      m = 12;
      a -= 1;
    } else if (m > 12) {
      m = 1;
      a += 1;
    }
    cerrarDia();
    setMes(m);
    setAnio(a);
  }

  async function responder(actividadId: number, estado: "aceptada" | "rechazada") {
    if (!token) return;
    await responderInvitacion(actividadId, estado, token).catch(() => {});
    recargar();
  }

  async function confirmarCancelar() {
    if (!token || cancelandoId === null) return;
    setCancelando(true);
    try {
      await cancelarActividad(cancelandoId, motivoCancelar.trim() || undefined, token);
      setCancelandoId(null);
      setMotivoCancelar("");
      recargar();
    } finally {
      setCancelando(false);
    }
  }

  async function confirmarEliminar() {
    if (!token || eliminandoId === null) return;
    setEliminando(true);
    try {
      await eliminarActividad(eliminandoId, token);
      setEliminandoId(null);
      recargar();
    } finally {
      setEliminando(false);
    }
  }

  const primerDiaSemana = new Date(anio, mes - 1, 1).getDay();
  const diasEnMes = new Date(anio, mes, 0).getDate();
  const celdas: (string | null)[] = [
    ...Array(primerDiaSemana).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => `${anio}-${pad(mes)}-${pad(i + 1)}`),
  ];

  const itemsPorDia = new Map<string, ItemCalendario[]>();
  for (const item of items) {
    const lista = itemsPorDia.get(item.fecha) ?? [];
    lista.push(item);
    itemsPorDia.set(item.fecha, lista);
  }
  const itemsDelDia = diaAbierto ? (itemsPorDia.get(diaAbierto) ?? []) : [];
  // Fecha que propone «Agendar»: el día abierto; si no hay, hoy, o el primero
  // del mes cuando se está mirando otro.
  const mesVisible = `${anio}-${pad(mes)}`;
  const fechaParaAgendar =
    diaAbierto ?? (hoyStr().startsWith(mesVisible) ? hoyStr() : `${mesVisible}-01`);

  function cerrarDia() {
    setDiaAbierto(null);
    setMenuAbiertoId(null);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-page-bg" data-no-swipe>
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-text-accent">Agenda</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-text-secondary">
          <IconX size={22} />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
      <div className="flex h-full flex-col overflow-y-auto px-3 pb-1">
        {pendientes.length > 0 && (
          <div className="flex flex-col gap-2 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-accent">
              Invitaciones pendientes
            </p>
            {pendientes.map((inv) => (
              <div
                key={inv.id}
                className="rounded-app border-l-4 bg-surface-1 p-3"
                style={{ borderColor: COLOR_CATEGORIA[inv.categoria] }}
              >
                <div className="flex gap-3">
                  {inv.fotoUrl && (
                    <button
                      type="button"
                      onClick={() => setFotoAmpliada(inv.fotoUrl)}
                      aria-label="Ver foto en pantalla completa"
                      className="shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={inv.fotoUrl}
                        alt=""
                        className="h-14 w-14 rounded-app object-cover"
                      />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text-primary">{inv.titulo}</p>
                    <p className="text-xs text-text-secondary">
                      {ETIQUETA_CATEGORIA[inv.categoria]} · {inv.creadorNombre} te invitó ·{" "}
                      {inv.fecha}
                      {inv.hora ? ` · ${inv.hora}` : ""}
                    </p>
                  </div>
                </div>
                {archivoMusica(inv.musicaId) && (
                  <audio controls preload="none" className="mt-2 h-8 w-full" src={archivoMusica(inv.musicaId)!} />
                )}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => responder(inv.actividadId, "aceptada")}
                    className="btn-hero flex-1 rounded-app py-1.5 text-xs"
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    onClick={() => responder(inv.actividadId, "rechazada")}
                    className="flex-1 rounded-app border border-border py-1.5 text-xs text-text-secondary"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-4">
          <button type="button" onClick={() => cambiarMes(-1)} aria-label="Mes anterior" className="text-text-accent">
            <IconChevronLeft size={20} />
          </button>
          <p className="text-sm font-semibold text-text-primary">
            {NOMBRES_MES[mes - 1]} {anio}
          </p>
          <button type="button" onClick={() => cambiarMes(1)} aria-label="Mes siguiente" className="text-text-accent">
            <IconChevronRight size={20} />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1 pb-1 text-center text-[11px] text-text-secondary">
          {NOMBRES_DIA.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <div
          className="grid flex-1 grid-cols-7 gap-1"
          style={{ gridAutoRows: "minmax(68px, 1fr)" }}
        >
          {celdas.map((fecha, i) => {
            if (!fecha) return <div key={i} />;
            const diaItems = itemsPorDia.get(fecha) ?? [];
            const esHoy = fecha === hoyStr();
            // Caben dos íconos; con más, se muestra uno y cuántos faltan.
            const visibles = diaItems.length > 2 ? diaItems.slice(0, 1) : diaItems;
            return (
              <button
                key={fecha}
                type="button"
                onClick={() => setDiaAbierto(fecha)}
                aria-label={`${nombreDia(fecha)}${diaItems.length ? `, ${diaItems.length} en agenda` : ""}`}
                style={{ border: esHoy ? "1px solid var(--border-accent)" : "1px solid transparent" }}
                className={`flex flex-col items-center gap-1 overflow-hidden rounded-app pt-1.5 text-[13px] leading-none ${
                  fecha === diaAbierto ? "bg-bg-accent" : "bg-surface-1"
                } ${esHoy ? "font-bold text-text-accent" : "text-text-primary"}`}
              >
                {Number(fecha.slice(-2))}
                {visibles.map((it) => {
                  const Icono = ICONO_CATEGORIA[it.categoria] ?? IconSparkles;
                  const color = it.cancelada ? "#8a8177" : COLOR_CATEGORIA[it.categoria];
                  return (
                    <span
                      key={`${it.origen}-${it.id}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ color, backgroundColor: `${color}2b` }}
                    >
                      <Icono size={18} stroke={1.8} />
                    </span>
                  );
                })}
                {diaItems.length > visibles.length && (
                  <span className="text-[10px] text-text-secondary">+{diaItems.length - visibles.length}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {diaAbierto && (
        <div className="absolute inset-0 z-10 flex flex-col justify-end">
          <button
            type="button"
            onClick={cerrarDia}
            aria-label="Cerrar el día"
            className="min-h-16 flex-1 bg-black/40"
          />
          <div
            className="flex flex-col gap-2 overflow-y-auto rounded-t-3xl border-t border-border bg-surface-2 px-3 pb-3 pt-2"
            style={{ minHeight: "15rem", maxHeight: "75%" }}
          >
            <span className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-accent">
              {nombreDia(diaAbierto)}
            </p>
            {cargando && <p className="text-sm text-text-secondary">Cargando...</p>}
            {!cargando && itemsDelDia.length === 0 && (
              <p className="text-sm text-text-secondary">Sin actividades este día.</p>
            )}
            {!cargando &&
              itemsDelDia.map((it, indice) =>
            it.origen === "cumpleanos" ? (
              <div
                key={`cumple-${it.id}`}
                className="flex items-center gap-3 rounded-app p-3"
                style={{ backgroundColor: "rgba(224,127,168,0.14)", border: "1px solid #e07fa8" }}
              >
                <Avatar fotoUrl={it.fotoUrl} nombre={it.titulo} tamano={40} />
                <div>
                  <p className="flex items-center gap-1 text-sm font-medium text-text-primary">
                    <IconCake size={16} style={{ color: "#e07fa8" }} />
                    {it.titulo}
                  </p>
                  <p className="text-xs text-text-secondary">¡Feliz cumpleaños! 🎉</p>
                </div>
              </div>
            ) : (
              <div
                key={`${it.origen}-${it.id}`}
                className="relative flex gap-3 rounded-app bg-surface-1 p-3"
                style={{ opacity: it.cancelada ? 0.6 : 1 }}
              >
                <span className="w-10 shrink-0 text-xs font-bold text-text-primary">
                  {it.hora ?? ""}
                </span>
                <span
                  className="w-1 shrink-0 self-stretch rounded-full"
                  style={{
                    backgroundColor: it.cancelada ? "#8a8177" : COLOR_CATEGORIA[it.categoria],
                  }}
                />
                <div className="min-w-0 flex-1">
                  {it.origen === "actividad" && it.esCreador && (
                    <div className="absolute right-2 top-2">
                      <button
                        type="button"
                        onClick={() => setMenuAbiertoId(menuAbiertoId === it.id ? null : it.id)}
                        aria-label="Más opciones"
                        className="flex h-6 w-6 items-center justify-center text-text-secondary"
                      >
                        <IconDotsVertical size={16} />
                      </button>
                      {menuAbiertoId === it.id && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenuAbiertoId(null)} />
                          {/* En la última tarjeta se abre hacia arriba: abajo no hay lugar. */}
                          <div
                            className={`absolute right-0 z-50 flex w-36 flex-col overflow-hidden rounded-app border border-border bg-surface-2 ${
                              indice > 0 && indice === itemsDelDia.length - 1 ? "bottom-0" : "top-7"
                            }`}
                          >
                            {!it.cancelada && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMenuAbiertoId(null);
                                    setEditandoId(it.id);
                                  }}
                                  className="px-3 py-2 text-left text-xs text-text-primary active:bg-surface-1"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMenuAbiertoId(null);
                                    setCancelandoId(it.id);
                                  }}
                                  className="px-3 py-2 text-left text-xs text-fill-warning active:bg-surface-1"
                                >
                                  Cancelar actividad
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setMenuAbiertoId(null);
                                setEliminandoId(it.id);
                              }}
                              className="px-3 py-2 text-left text-xs text-red-500 active:bg-surface-1"
                            >
                              Eliminar
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {it.fotoUrl && (
                    <button
                      type="button"
                      onClick={() => setFotoAmpliada(it.fotoUrl)}
                      aria-label="Ver foto en pantalla completa"
                      className="mb-2 block w-full"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={it.fotoUrl}
                        alt=""
                        className="h-32 w-full rounded-app object-cover"
                      />
                    </button>
                  )}
                  {archivoMusica(it.musicaId) && (
                    <audio controls preload="none" className="mb-2 h-8 w-full" src={archivoMusica(it.musicaId)!} />
                  )}
                  <p
                    className={`pr-6 text-sm font-medium text-text-primary ${it.cancelada ? "line-through" : ""}`}
                  >
                    {it.titulo}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {ETIQUETA_CATEGORIA[it.categoria]}
                    {it.cancelada ? " · Cancelada" : ""}
                  </p>
                  {it.cancelada && it.motivoCancelacion && (
                    <p className="mt-1 text-xs text-text-secondary">
                      Motivo: {it.motivoCancelacion}
                    </p>
                  )}
                  {it.descripcion && (
                    <p className="mt-1 whitespace-pre-wrap text-xs text-text-secondary">
                      {it.descripcion}
                    </p>
                  )}
                  {it.puntoEncuentro && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-text-secondary">
                      <IconMapPin size={13} />
                      {it.puntoEncuentro}
                    </p>
                  )}
                </div>
              </div>
            ),
              )}
          </div>
        </div>
      )}
      </div>

      <div
        className="px-4 pt-2"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={() => setMostrarCrear(true)}
          className="btn-hero flex w-full items-center justify-center gap-2 rounded-app py-3 text-sm font-semibold"
        >
          <IconPlus size={18} />
          Agendar
        </button>
      </div>

      {mostrarCrear && (
        <CrearActividadModal
          propioId={propioId}
          token={token}
          fechaInicial={fechaParaAgendar}
          onCreada={() => {
            setMostrarCrear(false);
            recargar();
          }}
          onCerrar={() => setMostrarCrear(false)}
        />
      )}

      {editandoId !== null && (
        <EditarActividadModal
          actividadId={editandoId}
          propioId={propioId}
          token={token}
          onGuardada={() => {
            setEditandoId(null);
            recargar();
          }}
          onCerrar={() => setEditandoId(null)}
        />
      )}

      {fotoAmpliada && (
        <VisorFotoMensaje url={fotoAmpliada} onCerrar={() => setFotoAmpliada(null)} />
      )}

      {cancelandoId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">Cancelar actividad</h2>
            <p className="text-xs text-text-secondary">
              Los invitados recibirán un aviso de que se canceló. Podés contarles el motivo
              (opcional).
            </p>
            <textarea
              placeholder="Motivo (opcional)"
              value={motivoCancelar}
              maxLength={200}
              rows={2}
              onChange={(e) => setMotivoCancelar(e.target.value)}
              className="resize-none rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
            />
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={cancelando}
                onClick={confirmarCancelar}
                className="rounded-app bg-fill-warning px-4 py-2 text-sm text-on-primary disabled:opacity-50"
              >
                {cancelando ? "Cancelando..." : "Sí, cancelar"}
              </button>
              <button
                type="button"
                disabled={cancelando}
                onClick={() => {
                  setCancelandoId(null);
                  setMotivoCancelar("");
                }}
                className="text-xs text-text-secondary underline"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminandoId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">Eliminar actividad</h2>
            <p className="text-xs text-text-secondary">
              ¿Seguro que quieres eliminar esta actividad? Esta acción no se puede deshacer.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={eliminando}
                onClick={confirmarEliminar}
                className="rounded-app bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {eliminando ? "Eliminando..." : "Sí, eliminar"}
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={() => setEliminandoId(null)}
                className="text-xs text-text-secondary underline"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
