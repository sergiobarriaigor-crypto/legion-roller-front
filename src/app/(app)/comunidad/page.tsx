"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { apiGet, apiPost, ApiError } from "@/lib/api";
import {
  ETIQUETA_TIPO,
  misAsistenciasEvento,
  confirmarAsistenciaEvento,
  misReaccionesPublicaciones,
  reaccionarPublicacion,
  type Publicacion,
} from "@/lib/publicaciones";
import { CarruselFotos } from "@/components/CarruselFotos";
import { renderizarTextoFormateado } from "@/lib/textoFormateado";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { obtenerPosicionActual } from "@/lib/geolocacionNativa";
import { useRecordado } from "@/lib/memoriaPantalla";

// Componente propio (no un input inline dentro del .map de publicaciones)
// para que cada casilla tenga su propia instancia de useNoAutofill — un hook
// no puede llamarse dentro de un .map directamente.
function CampoCodigoAsistencia({
  valor,
  onCambiar,
}: {
  valor: string;
  onCambiar: (valor: string) => void;
}) {
  const noAutofill = useNoAutofill();
  return (
    <input
      type="text"
      autoComplete="off"
      {...noAutofill}
      placeholder="Código de asistencia"
      value={valor}
      onChange={(e) => onCambiar(e.target.value)}
      className="flex-1 rounded-app border border-border bg-surface-2 px-2 py-1 text-xs text-text-primary outline-none"
    />
  );
}

function textoVencimiento(p: Publicacion): string | null {
  if (!p.duracionHoras) return null;
  const expiraEn = new Date(p.createdAt).getTime() + p.duracionHoras * 60 * 60 * 1000;
  // Mismas frases que en Post. «Hoy» y «mañana» van por día del calendario.
  const ahora = new Date();
  const manana = new Date(ahora);
  manana.setDate(manana.getDate() + 1);
  const dia = new Date(expiraEn).toDateString();
  if (expiraEn <= ahora.getTime() || dia === ahora.toDateString()) return "Vence hoy";
  if (dia === manana.toDateString()) return "Vence mañana";
  return `Vence en ${Math.ceil((expiraEn - ahora.getTime()) / (24 * 60 * 60 * 1000))} días`;
}

export default function ComunidadPage() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const searchParams = useSearchParams();
  const irAPublicacionRef = useRef<number | null>(null);
  const puedeInteractuar = sesion?.rol === "usuario" || sesion?.rol === "admin";
  const [publicaciones, setPublicaciones, yaVista] = useRecordado<Publicacion[]>(
    "comunidad",
    token,
    [],
  );
  const [misRespuestas, setMisRespuestas] = useRecordado<Record<number, string>>(
    "comunidad-rsvps",
    token,
    {},
  );
  const [misAsistencias, setMisAsistencias] = useRecordado<Record<number, boolean>>(
    "comunidad-asistencias",
    token,
    {},
  );
  const [misReacciones, setMisReacciones] = useRecordado<number[]>(
    "comunidad-reacciones",
    token,
    [],
  );
  const [codigosIngresados, setCodigosIngresados] = useState<Record<number, string>>({});
  const [confirmandoAsistencia, setConfirmandoAsistencia] = useState<number | null>(null);
  const [cargando, setCargando] = useState(!yaVista);
  const [error, setError] = useState("");

  async function cargar() {
    try {
      // Los cuatro pedidos salen juntos, para no sumar la espera de cada uno.
      const pedidoLista = apiGet<Publicacion[]>("/publicaciones", token);
      const pedidosPropios = token
        ? ([
            apiGet<Record<number, string>>("/publicaciones/mis-rsvps", token),
            misAsistenciasEvento(token),
            misReaccionesPublicaciones(token),
          ] as const)
        : null;
      // Si uno falla, el error se muestra al esperarlo más abajo.
      pedidosPropios?.forEach((pedido) => pedido.catch(() => {}));

      setPublicaciones(await pedidoLista);

      if (pedidosPropios) {
        setMisRespuestas(await pedidosPropios[0]);
        setMisAsistencias(await pedidosPropios[1]);
        setMisReacciones(await pedidosPropios[2]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar la Comunidad.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function irAPublicacionPendiente() {
    const id = irAPublicacionRef.current;
    if (id === null) return;
    const el = document.getElementById(`publicacion-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    irAPublicacionRef.current = null;
  }

  // Se llegó tocando un aviso (ver AbrirAviso.tsx): trae lo nuevo y baja hasta
  // la publicación anunciada. Sin número, queda al inicio, donde está la más
  // reciente.
  useEffect(() => {
    const id = Number(searchParams.get("publicacion"));
    if (!id && !searchParams.get("t")) return;
    irAPublicacionRef.current = id || null;
    if (!id) window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Cuando la publicación pendiente ya está dibujada, baja hasta ella.
  useEffect(() => {
    irAPublicacionPendiente();
  }, [publicaciones, cargando]);

  async function reaccionar(publicacionId: number) {
    if (!token) return;
    try {
      const resultado = await reaccionarPublicacion(publicacionId, token);
      setMisReacciones((prev) =>
        resultado.miReaccion
          ? [...prev, publicacionId]
          : prev.filter((id) => id !== publicacionId),
      );
      setPublicaciones((prev) =>
        prev.map((p) =>
          p.id === publicacionId
            ? { ...p, reaccionesCount: resultado.reaccionesCount }
            : p,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar tu reacción.");
    }
  }

  async function responderRsvp(publicacionId: number, estado: string) {
    if (!token) return;
    try {
      await apiPost(`/publicaciones/${publicacionId}/rsvp`, { estado }, token);
      setMisRespuestas((prev) => ({ ...prev, [publicacionId]: estado }));
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar tu respuesta.");
    }
  }

  async function confirmarAsistencia(
    publicacionId: number,
    body: { lat?: number; lon?: number; codigo?: string },
  ) {
    if (!token) return;
    setError("");
    setConfirmandoAsistencia(publicacionId);
    try {
      await confirmarAsistenciaEvento(publicacionId, body, token);
      setMisAsistencias((prev) => ({ ...prev, [publicacionId]: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo confirmar tu asistencia.");
    } finally {
      setConfirmandoAsistencia(null);
    }
  }

  async function confirmarAsistenciaGps(publicacionId: number) {
    setConfirmandoAsistencia(publicacionId);
    try {
      const posicion = await obtenerPosicionActual({ enableHighAccuracy: true });
      confirmarAsistencia(publicacionId, { lat: posicion.lat, lon: posicion.lon });
    } catch {
      setError("No se pudo obtener tu ubicación.");
      setConfirmandoAsistencia(null);
    }
  }

  if (cargando) {
    return <p className="text-sm text-text-secondary">Cargando...</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="card -mx-4 bg-bg-accent px-3 py-4">
        <p className="text-xs font-semibold text-amber-text">NO TE PIERDAS</p>
        <p className="text-sm text-text-primary">Las últimas noticias de la comunidad</p>
      </div>

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      {publicaciones.length === 0 && (
        <p className="text-sm text-text-secondary">Todavía no hay publicaciones.</p>
      )}

      {publicaciones.map((p) => {
        const vencimiento = textoVencimiento(p);
        const miRespuesta = misRespuestas[p.id];
        const esAlerta = p.tipo === "alerta";
        const yaReaccione = misReacciones.includes(p.id);

        return (
          <div
            key={p.id}
            id={`publicacion-${p.id}`}
            className={`card -mx-4 flex scroll-mt-4 flex-col gap-2 px-3 py-4 ${esAlerta ? "border-fill-warning" : ""}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-accent">
                {ETIQUETA_TIPO[p.tipo as keyof typeof ETIQUETA_TIPO] ?? p.tipo}
              </span>
              {vencimiento && (
                <span className="text-xs text-fill-warning">{vencimiento}</span>
              )}
            </div>

            <h2 className="text-sm font-semibold text-text-primary">{p.titulo}</h2>
            <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">
              {renderizarTextoFormateado(p.texto, { enlaces: true })}
            </p>

            <CarruselFotos fotos={p.fotos} alt={p.titulo} />

            {(p.fecha || p.hora || p.puntoEncuentro) && (
              <p className="text-xs text-text-muted">
                {[p.fecha, p.hora, p.puntoEncuentro].filter(Boolean).join(" · ")}
              </p>
            )}

            {puedeInteractuar ? (
              <button
                type="button"
                onClick={() => reaccionar(p.id)}
                className="flex w-fit items-center gap-1.5"
              >
                {yaReaccione ? (
                  <IconHeartFilled size={18} className="text-text-accent transition" />
                ) : (
                  <IconHeart size={18} className="text-text-accent transition" />
                )}
                <span className="text-xs text-text-secondary">{p.reaccionesCount}</span>
              </button>
            ) : (
              <span className="flex w-fit items-center gap-1.5">
                <IconHeart size={18} className="text-text-accent" />
                <span className="text-xs text-text-secondary">{p.reaccionesCount}</span>
              </span>
            )}

            {p.rsvp && (
              <div className="flex flex-col gap-2 border-t border-border pt-2">
                {sesion?.rol === "visitante" || !token ? (
                  <p className="text-xs text-text-muted">
                    Inicia sesión para confirmar tu asistencia.
                  </p>
                ) : (
                  <div className="flex gap-2">
                    {(["yes", "maybe", "no"] as const).map((estado) => (
                      <button
                        key={estado}
                        type="button"
                        onClick={() => responderRsvp(p.id, estado)}
                        className={`flex-1 rounded-app px-2 py-1 text-xs ${
                          miRespuesta === estado
                            ? "btn-hero"
                            : "border border-border text-text-secondary"
                        }`}
                      >
                        {estado === "yes" ? "Voy" : estado === "maybe" ? "Tal vez" : "No voy"}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-text-muted">
                  {p.rsvpCounts.yes} van · {p.rsvpCounts.maybe} tal vez · {p.rsvpCounts.no} no van
                </p>

                {p.tipo === "evento" &&
                  p.tipoAsistenciaEvento &&
                  token &&
                  (miRespuesta === "yes" || miRespuesta === "maybe") && (
                    <div className="border-t border-border pt-2">
                      {misAsistencias[p.id] ? (
                        <p className="text-xs text-fill-success">✓ Asistencia confirmada</p>
                      ) : p.tipoAsistenciaEvento === "cierre_manual" ? (
                        <p className="text-xs text-text-muted">
                          Un organizador confirmará tu asistencia en el lugar.
                        </p>
                      ) : p.tipoAsistenciaEvento === "autoconfirmacion" ? (
                        <button
                          type="button"
                          onClick={() => confirmarAsistencia(p.id, {})}
                          disabled={confirmandoAsistencia === p.id}
                          className="btn-hero rounded-app px-3 py-1.5 text-xs disabled:opacity-60"
                        >
                          {confirmandoAsistencia === p.id ? "Confirmando..." : "Confirmar mi asistencia"}
                        </button>
                      ) : p.tipoAsistenciaEvento === "gps_puntual" ? (
                        <button
                          type="button"
                          onClick={() => confirmarAsistenciaGps(p.id)}
                          disabled={confirmandoAsistencia === p.id}
                          className="btn-hero rounded-app px-3 py-1.5 text-xs disabled:opacity-60"
                        >
                          {confirmandoAsistencia === p.id ? "Marcando..." : "Marcar llegada"}
                        </button>
                      ) : (
                        <div className="flex gap-2">
                          <CampoCodigoAsistencia
                            valor={codigosIngresados[p.id] ?? ""}
                            onCambiar={(valor) =>
                              setCodigosIngresados((prev) => ({ ...prev, [p.id]: valor }))
                            }
                          />
                          <button
                            type="button"
                            onClick={() =>
                              confirmarAsistencia(p.id, { codigo: codigosIngresados[p.id] })
                            }
                            disabled={confirmandoAsistencia === p.id}
                            className="btn-hero rounded-app px-3 py-1.5 text-xs disabled:opacity-60"
                          >
                            Confirmar
                          </button>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
