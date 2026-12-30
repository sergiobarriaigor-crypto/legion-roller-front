"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronLeft, IconEye, IconEyeOff, IconShieldLock, IconTrash, IconX } from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { eliminarMiCuenta } from "@/lib/cuenta";
import { mensajeDeError } from "@/lib/convivencia";
import { cerrarSesion } from "@/lib/session";

const SE_BORRA_SIEMPRE = [
  "Tu nombre, foto, correo, teléfono, ciudad y fecha de nacimiento.",
  "Tu apodo, presentación, redes y canción favorita.",
  "Tu ubicación en vivo, tus recorridos grabados y tus alertas SOS.",
  "Los avisos del teléfono y tu solicitud de registro.",
  "Tu negocio de Impulsa, tu galería y tu agenda.",
];

// Perfil › ⓘ › Eliminar mi cuenta. Elimina la cuenta al tiro, con la contraseña
// como confirmación, y deja elegir qué pasa con lo que la persona publicó.
export default function EliminarMiCuentaPage() {
  const router = useRouter();
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const [borrarContenido, setBorrarContenido] = useState(false);
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  function volver() {
    if (window.history.length > 1) router.back();
    else router.push("/perfil");
  }

  async function eliminar() {
    if (!token || enviando) return;
    setEnviando(true);
    setError("");
    try {
      await eliminarMiCuenta(clave, borrarContenido, token);
      // Cierra la sesión y recarga todo: así no queda nada abierto (chat en vivo,
      // avisos) con una cuenta que ya no existe.
      cerrarSesion();
      window.location.replace("/cuenta-eliminada");
    } catch (e) {
      setConfirmando(false);
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  const cabecera = (
    <>
      <button
        type="button"
        onClick={volver}
        aria-label="Volver"
        className="-ml-1 flex h-9 w-9 items-center justify-center self-start text-text-secondary"
      >
        <IconChevronLeft size={22} />
      </button>
      <h1 className="text-lg font-bold text-text-primary">Eliminar mi cuenta</h1>
    </>
  );

  if (sesion?.rol === "admin") {
    return (
      <div className="flex flex-col gap-3 pb-20">
        {cabecera}
        <div className="card flex flex-col gap-2 p-4">
          <div className="flex items-center gap-2 text-text-accent">
            <IconShieldLock size={20} />
            <h2 className="text-sm font-semibold">Cuenta de administración</h2>
          </div>
          <p className="text-sm text-text-secondary">
            Esta cuenta administra la app, por eso no se puede eliminar desde aquí. Si quieres dejar de ser
            administrador, escribe al correo de contacto que aparece en la página de eliminación de cuenta.
          </p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-3 pb-20">
        {cabecera}
        <p className="text-sm text-text-secondary">Estás como visitante: no tienes una cuenta que eliminar.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-20">
      {cabecera}

      <div className="card flex flex-col gap-2 p-4">
        <h2 className="text-sm font-semibold text-text-accent">Se borra siempre</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {SE_BORRA_SIEMPRE.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <label className="card flex cursor-pointer items-start gap-3 p-4">
        <input
          type="checkbox"
          checked={borrarContenido}
          onChange={(e) => setBorrarContenido(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-fill-accent,#f5a623)]"
        />
        <span className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-text-primary">
            Borrar también mis publicaciones, comentarios, historias y mensajes
          </span>
          <span className="text-xs text-text-muted">
            Sin marcar, quedan como «Usuario eliminado», sin tu nombre ni tu foto.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="clave-eliminar" className="text-sm font-semibold text-text-primary">
          Escribe tu contraseña para confirmar
        </label>
        <div className="flex items-center gap-2 rounded-app border border-border bg-surface-2 px-3">
          <input
            id="clave-eliminar"
            type={verClave ? "text" : "password"}
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            autoComplete="current-password"
            className="min-w-0 flex-1 bg-transparent py-3 text-sm text-text-primary outline-none"
          />
          <button
            type="button"
            onClick={() => setVerClave((v) => !v)}
            aria-label={verClave ? "Ocultar contraseña" : "Ver contraseña"}
            className="shrink-0 text-text-secondary"
          >
            {verClave ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      <button
        type="button"
        onClick={() => {
          setError("");
          setConfirmando(true);
        }}
        disabled={!clave.trim() || enviando}
        className="flex items-center justify-center gap-2 rounded-app bg-red-800 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
      >
        <IconTrash size={18} />
        Eliminar mi cuenta
      </button>
      <p className="text-center text-xs text-text-muted">Esto no se puede deshacer.</p>

      {confirmando && (
        <div className="fixed inset-0 z-50" data-no-swipe>
          <div className="absolute inset-0 bg-black/75" onClick={() => !enviando && setConfirmando(false)} aria-hidden />
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92%] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface-2 p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-text-primary">¿Eliminar tu cuenta para siempre?</h2>
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                disabled={enviando}
                aria-label="Cerrar"
                className="shrink-0 text-text-secondary"
              >
                <IconX size={20} />
              </button>
            </div>
            <p className="text-sm text-text-secondary">
              Se borrarán tus datos personales, tu ubicación y tus recorridos
              {borrarContenido ? ", y también tus publicaciones, comentarios, historias y mensajes" : ""}.
            </p>
            <p className="text-sm text-text-secondary">
              Se cerrará tu sesión y no podrás recuperar nada. Si quieres volver, tendrás que registrarte como una
              cuenta nueva.
            </p>
            <button
              type="button"
              onClick={eliminar}
              disabled={enviando}
              className="rounded-app bg-red-800 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {enviando ? "Eliminando..." : "Sí, eliminar mi cuenta"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              disabled={enviando}
              className="rounded-app border border-border px-4 py-3 text-sm font-semibold text-text-primary disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
