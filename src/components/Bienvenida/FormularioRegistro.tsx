"use client";

import { useMemo, useRef, useState } from "react";
import { apiPost, ApiError } from "@/lib/api";
import { ImageUploadCrop } from "@/components/ImageUploadCrop";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { MENSAJE_EDAD_MINIMA, cumpleEdadMinima } from "@/lib/edadMinima";
import { SelectorCiudad } from "./SelectorCiudad";
import { HojaLegal } from "@/components/Legal/HojaLegal";
import { ContenidoTerminos } from "@/components/Legal/ContenidoTerminos";
import { ContenidoPrivacidad } from "@/components/Legal/ContenidoPrivacidad";

interface Props {
  onVolver: () => void;
}

interface RegistroResponse {
  id: number;
  mensaje: string;
}

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function correoValido(v: string) {
  return REGEX_CORREO.test(v.trim());
}

function claveTieneLongitud(v: string) {
  return v.length >= 8;
}

function claveTieneMayuscula(v: string) {
  return /[A-Z]/.test(v);
}

// Arma la fecha desde las tres casillas. Devuelve null si falta algo, si la
// fecha no existe (31 de febrero) o si es futura.
function fechaDesdePartes(dia: string, mes: string, anio: string) {
  if (!dia || !mes || anio.length !== 4) return null;
  const d = Number(dia);
  const m = Number(mes);
  const a = Number(anio);
  if (a < 1900) return null;
  const f = new Date(a, m - 1, d);
  if (f.getFullYear() !== a || f.getMonth() !== m - 1 || f.getDate() !== d) return null;
  if (f.getTime() > Date.now()) return null;
  const dd = String(d).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  return { iso: `${a}-${mm}-${dd}`, texto: `${d} de ${MESES[m - 1]} de ${a}` };
}

function soloDigitos(v: string, max: number) {
  return v.replace(/\D/g, "").slice(0, max);
}

const CLASE_CAMPO =
  "w-full rounded-app border bg-surface-2 px-3 py-2.5 text-text-primary outline-none placeholder:text-text-muted";

function bordeCampo(ok: boolean) {
  return ok ? "border-fill-success/70" : "border-border";
}

function Titulo({ children, opcional }: { children: React.ReactNode; opcional?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-[13px] font-semibold text-text-primary">{children}</span>
      {opcional && <span className="text-[11px] text-text-secondary">(opcional)</span>}
    </div>
  );
}

function Regla({ cumple, texto }: { cumple: boolean; texto: string }) {
  return (
    <div className={`flex items-center gap-2 text-sm ${cumple ? "text-fill-success" : "text-text-primary"}`}>
      <span
        aria-hidden
        className={`flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full text-[11px] font-bold ${
          cumple ? "bg-fill-success text-page-bg" : "border-2 border-fill-warning"
        }`}
      >
        {cumple ? "✓" : ""}
      </span>
      {texto}
    </div>
  );
}

function Pasos({ paso }: { paso: 1 | 2 }) {
  return (
    <div className="flex justify-center gap-1.5" aria-hidden>
      <span className="h-1.5 w-12 rounded-full bg-fill-primary" />
      <span className={`h-1.5 w-12 rounded-full ${paso === 2 ? "bg-fill-primary" : "bg-surface-2"}`} />
    </div>
  );
}

export function FormularioRegistro({ onVolver }: Props) {
  const [paso, setPaso] = useState<1 | 2>(1);
  const [nombre, setNombre] = useState("");
  const noAutofillNombre = useNoAutofill();
  const [correo, setCorreo] = useState("");
  const [dia, setDia] = useState("");
  const [mes, setMes] = useState("");
  const [anio, setAnio] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [telefono, setTelefono] = useState("");
  const [clave, setClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");
  const [mostrarClave, setMostrarClave] = useState(false);
  const [fotoUrl, setFotoUrl] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [hojaLegal, setHojaLegal] = useState<"terminos" | "privacidad" | null>(null);

  const mesRef = useRef<HTMLInputElement>(null);
  const anioRef = useRef<HTMLInputElement>(null);
  const diaRef = useRef<HTMLInputElement>(null);

  const [tocado, setTocado] = useState<Record<string, boolean>>({});

  const [enviando, setEnviando] = useState(false);
  const [errorFinal, setErrorFinal] = useState("");
  const [enviado, setEnviado] = useState(false);

  function marcarTocado(campo: string) {
    setTocado((prev) => ({ ...prev, [campo]: true }));
  }

  const fecha = useMemo(() => fechaDesdePartes(dia, mes, anio), [dia, mes, anio]);
  const fechaVacia = !dia && !mes && !anio;
  // Verde (✓) solo si la fecha existe Y cumple la edad mínima.
  const fechaOk = !!fecha && cumpleEdadMinima(fecha.iso);

  const erroresCampos = useMemo(() => {
    let errorFecha = "";
    if (!fecha) {
      if (fechaVacia) errorFecha = "Ingresa tu fecha de nacimiento.";
      else if (!dia || !mes || anio.length !== 4)
        errorFecha = "Completa día, mes y año (el año con 4 números).";
      else errorFecha = "Esa fecha no existe o es futura. Revísala.";
    } else if (!cumpleEdadMinima(fecha.iso)) {
      errorFecha = MENSAJE_EDAD_MINIMA;
    }
    return {
      nombre: nombre.trim().length === 0 ? "Ingresa tu nombre o apodo." : "",
      correo: !correoValido(correo) ? "Correo con formato inválido." : "",
      fechaNacimiento: errorFecha,
      ciudad: !ciudad.trim() ? "Selecciona tu ciudad de la lista." : "",
      clave:
        !claveTieneLongitud(clave) || !claveTieneMayuscula(clave)
          ? "Mínimo 8 caracteres y al menos una mayúscula."
          : "",
      confirmarClave: confirmarClave !== clave ? "Las contraseñas no coinciden." : "",
      fotoUrl: !fotoUrl ? "Sube una foto de perfil." : "",
    };
  }, [nombre, correo, fecha, fechaVacia, dia, mes, anio, ciudad, clave, confirmarClave, fotoUrl]);

  const paso1Valido = !erroresCampos.fotoUrl && !erroresCampos.nombre && !erroresCampos.fechaNacimiento;
  const paso2Valido =
    !erroresCampos.correo &&
    !erroresCampos.ciudad &&
    !erroresCampos.clave &&
    !erroresCampos.confirmarClave &&
    acepta;

  // Lo que todavía falta en el paso 2, para decirlo junto al botón.
  const faltaPaso2: string[] = [];
  if (erroresCampos.correo) faltaPaso2.push("el correo");
  if (erroresCampos.ciudad) faltaPaso2.push("la ciudad");
  if (!claveTieneLongitud(clave)) faltaPaso2.push("8 caracteres en la contraseña");
  if (!claveTieneMayuscula(clave)) faltaPaso2.push("una mayúscula en la contraseña");
  if (erroresCampos.confirmarClave) faltaPaso2.push("repetir la contraseña");
  if (!acepta) faltaPaso2.push("aceptar los términos");

  function irAPaso2() {
    setTocado((prev) => ({ ...prev, nombre: true, fechaNacimiento: true, fotoUrl: true }));
    if (paso1Valido) setPaso(2);
  }

  async function enviarSolicitud(e: React.FormEvent) {
    e.preventDefault();
    if (paso === 1) {
      irAPaso2();
      return;
    }
    setTocado((prev) => ({
      ...prev,
      correo: true,
      ciudad: true,
      clave: true,
      confirmarClave: true,
    }));
    if (!paso1Valido || !paso2Valido || !fecha) return;

    setErrorFinal("");
    setEnviando(true);
    try {
      await apiPost<RegistroResponse>("/auth/registro", {
        nombre: nombre.trim(),
        correo: correo.trim(),
        fechaNacimiento: fecha.iso,
        ciudad: ciudad.trim(),
        telefono: telefono.trim() || undefined,
        fotoUrl,
        clave,
      });
      setEnviado(true);
    } catch (err) {
      setErrorFinal(err instanceof ApiError ? err.message : "No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <div
        className="card flex w-full flex-col items-center gap-4 p-6 text-center"
        style={{ border: "none" }}
      >
        <div
          aria-hidden
          className="flex h-14 w-14 items-center justify-center rounded-full bg-fill-success text-3xl font-bold text-page-bg"
        >
          ✓
        </div>
        <h2 className="text-xl font-extrabold text-text-primary">¡Solicitud enviada!</h2>
        <p className="text-sm text-text-secondary">
          Tu registro será{" "}
          <strong className="text-text-primary">revisado y procesado por el administrador</strong> de
          la Legión.
        </p>
        <p className="rounded-app border border-border bg-surface-2 px-3 py-2.5 text-[13px] leading-snug text-text-secondary">
          Aún no puedes ingresar. Vuelve a intentar más tarde: cuando te aprueben, entras con tu correo
          y tu contraseña.
        </p>
        <button type="button" onClick={onVolver} className="btn-hero w-full rounded-app px-4 py-2.5">
          Volver al inicio
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={enviarSolicitud}
      className="card flex w-full flex-col gap-3.5 p-5"
      style={{ border: "none" }}
    >
      <Pasos paso={paso} />
      <div>
        <h2 className="text-xl font-bold text-text-primary">
          {paso === 1 ? "Cuéntanos de ti" : "Contacto y contraseña"}
        </h2>
        <p className="text-[13px] text-text-secondary">
          {paso === 1 ? "Paso 1 de 2 · Tus datos" : "Paso 2 de 2 · Último paso"}
        </p>
      </div>

      {paso === 1 ? (
        <>
          <div className="flex flex-col items-center gap-2">
            <p className="self-start text-[13px] font-semibold text-text-primary">Foto de perfil</p>
            {fotoUrl ? (
              <div className="flex flex-col items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fotoUrl}
                  alt="Foto de perfil"
                  className="h-24 w-24 rounded-full border-2 border-fill-success object-cover"
                />
                <p className="text-xs font-bold text-fill-success">✓ Foto lista</p>
                <button
                  type="button"
                  onClick={() => setFotoUrl("")}
                  className="text-xs text-text-secondary underline"
                >
                  Cambiar foto
                </button>
              </div>
            ) : (
              <div className="w-full">
                <ImageUploadCrop
                  token={null}
                  ruta="/uploads/registro"
                  onSubido={(url) => {
                    setFotoUrl(url);
                    marcarTocado("fotoUrl");
                  }}
                  etiqueta="Agregar foto de perfil"
                  formaCircular
                  permitirCamara
                />
              </div>
            )}
            {tocado.fotoUrl && erroresCampos.fotoUrl && (
              <p className="self-start text-xs text-fill-warning">{erroresCampos.fotoUrl}</p>
            )}
          </div>

          <label className="flex flex-col gap-1">
            <Titulo>Nombre o apodo</Titulo>
            <input
              type="text"
              autoComplete="off"
              {...noAutofillNombre}
              placeholder="Cómo te llaman en la Legión"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onBlur={() => marcarTocado("nombre")}
              className={`${CLASE_CAMPO} ${bordeCampo(nombre.trim().length > 0)}`}
            />
            {tocado.nombre && erroresCampos.nombre && (
              <p className="text-xs text-fill-warning">{erroresCampos.nombre}</p>
            )}
          </label>

          <div className="flex flex-col gap-1">
            <Titulo>Fecha de nacimiento</Titulo>
            <div
              className="flex gap-2"
              onBlur={(e) => {
                // Solo cuenta como «tocado» al salir de las tres casillas, no al pasar de una a otra.
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  marcarTocado("fechaNacimiento");
                }
              }}
            >
              <div className="flex-1">
                <input
                  ref={diaRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label="Día de nacimiento"
                  placeholder="15"
                  value={dia}
                  onChange={(e) => {
                    const v = soloDigitos(e.target.value, 2);
                    setDia(v);
                    if (v.length === 2) mesRef.current?.focus();
                  }}
                  className={`${CLASE_CAMPO} text-center ${bordeCampo(fechaOk)}`}
                />
                <small className="mt-0.5 block text-center text-[11px] text-text-secondary">Día</small>
              </div>
              <div className="flex-1">
                <input
                  ref={mesRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label="Mes de nacimiento"
                  placeholder="03"
                  value={mes}
                  onChange={(e) => {
                    const v = soloDigitos(e.target.value, 2);
                    setMes(v);
                    if (v.length === 2) anioRef.current?.focus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !mes) diaRef.current?.focus();
                  }}
                  className={`${CLASE_CAMPO} text-center ${bordeCampo(fechaOk)}`}
                />
                <small className="mt-0.5 block text-center text-[11px] text-text-secondary">Mes</small>
              </div>
              <div className="flex-[1.6]">
                <input
                  ref={anioRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label="Año de nacimiento"
                  placeholder="1990"
                  value={anio}
                  onChange={(e) => setAnio(soloDigitos(e.target.value, 4))}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !anio) mesRef.current?.focus();
                  }}
                  className={`${CLASE_CAMPO} text-center ${bordeCampo(fechaOk)}`}
                />
                <small className="mt-0.5 block text-center text-[11px] text-text-secondary">Año</small>
              </div>
            </div>
            {fecha && fechaOk ? (
              <p className="text-[13px] font-semibold text-fill-success">✓ {fecha.texto}</p>
            ) : fecha ? (
              <p className="text-xs text-text-secondary">{fecha.texto}</p>
            ) : (
              <p className="text-xs text-text-secondary">Escribe los números. Ejemplo: 15 · 03 · 1990</p>
            )}
            {tocado.fechaNacimiento && erroresCampos.fechaNacimiento && (
              <p className="text-xs text-fill-warning">{erroresCampos.fechaNacimiento}</p>
            )}
          </div>

          <button type="button" onClick={irAPaso2} className="btn-hero rounded-app px-4 py-2.5">
            Siguiente
          </button>
          {!paso1Valido && tocado.fotoUrl && tocado.nombre && tocado.fechaNacimiento && (
            <p className="-mt-1.5 text-center text-xs text-text-secondary">
              Completa la foto, el nombre y la fecha para seguir.
            </p>
          )}
          <button
            type="button"
            className="text-xs text-text-secondary underline"
            onClick={onVolver}
          >
            Volver
          </button>
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <Titulo>Correo electrónico</Titulo>
            <input
              type="email"
              placeholder="tucorreo@ejemplo.com"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              onBlur={() => marcarTocado("correo")}
              className={`${CLASE_CAMPO} ${bordeCampo(correoValido(correo))}`}
            />
            {tocado.correo && erroresCampos.correo && (
              <p className="text-xs text-fill-warning">{erroresCampos.correo}</p>
            )}
          </label>

          <div className="flex flex-col gap-1">
            <Titulo>Ciudad</Titulo>
            <SelectorCiudad
              value={ciudad}
              onChange={setCiudad}
              onBlurCampo={() => marcarTocado("ciudad")}
            />
            {tocado.ciudad && erroresCampos.ciudad && (
              <p className="text-xs text-fill-warning">{erroresCampos.ciudad}</p>
            )}
          </div>

          <label className="flex flex-col gap-1">
            <Titulo opcional>Teléfono</Titulo>
            <input
              type="tel"
              autoComplete="off"
              placeholder="+56 9 1234 5678"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              className={`${CLASE_CAMPO} border-border`}
            />
          </label>

          <div className="flex flex-col gap-1">
            <Titulo>Crea tu contraseña</Titulo>
            <div className="relative">
              <input
                type={mostrarClave ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Contraseña"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                onBlur={() => marcarTocado("clave")}
                className={`${CLASE_CAMPO} pr-20 ${bordeCampo(!erroresCampos.clave)}`}
              />
              <button
                type="button"
                onClick={() => setMostrarClave((v) => !v)}
                className="absolute inset-y-0 right-3 text-xs text-text-secondary underline"
              >
                {mostrarClave ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            <div className="mt-1 flex flex-col gap-1.5 rounded-app border border-border bg-surface-2 px-3 py-2.5">
              <p className="text-xs font-semibold text-text-secondary">Tu contraseña debe tener:</p>
              <Regla cumple={claveTieneLongitud(clave)} texto="Al menos 8 caracteres" />
              <Regla
                cumple={claveTieneMayuscula(clave)}
                texto="Al menos una MAYÚSCULA (A–Z)"
              />
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <Titulo>Repite la contraseña</Titulo>
            <input
              type={mostrarClave ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Escríbela otra vez"
              value={confirmarClave}
              onChange={(e) => setConfirmarClave(e.target.value)}
              onBlur={() => marcarTocado("confirmarClave")}
              className={`${CLASE_CAMPO} ${bordeCampo(confirmarClave.length > 0 && confirmarClave === clave)}`}
            />
            {tocado.confirmarClave && erroresCampos.confirmarClave && (
              <p className="text-xs text-fill-warning">{erroresCampos.confirmarClave}</p>
            )}
            {confirmarClave.length > 0 && confirmarClave === clave && (
              <p className="text-xs text-fill-success">✓ Coinciden</p>
            )}
          </label>

          <div className="flex items-start gap-3 rounded-app border border-border bg-surface-2 px-3 py-3">
            <input
              id="acepta-terminos"
              type="checkbox"
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
              className="mt-0.5 h-5 w-5 flex-none accent-fill-primary"
            />
            <p className="text-[13px] leading-snug text-text-secondary">
              <label htmlFor="acepta-terminos" className="text-text-primary">
                He leído y acepto los{" "}
              </label>
              <button
                type="button"
                onClick={() => setHojaLegal("terminos")}
                className="text-text-accent underline"
              >
                Términos y normas de convivencia
              </button>{" "}
              y la{" "}
              <button
                type="button"
                onClick={() => setHojaLegal("privacidad")}
                className="text-text-accent underline"
              >
                Política de privacidad
              </button>
              .
            </p>
          </div>

          {errorFinal && <p className="text-xs text-fill-warning">{errorFinal}</p>}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPaso(1)}
              className="flex-1 rounded-app border border-border bg-surface-2 px-4 py-2.5 text-text-primary"
            >
              Atrás
            </button>
            <button
              type="submit"
              disabled={!paso2Valido || enviando}
              className="btn-hero flex-[2] rounded-app px-4 py-2.5 disabled:opacity-60"
            >
              {enviando ? "Enviando..." : "Enviar solicitud"}
            </button>
          </div>
          {!paso2Valido && faltaPaso2.length > 0 && (
            <p className="-mt-1.5 text-center text-xs text-text-secondary">
              Te falta: <span className="font-semibold text-fill-warning">{faltaPaso2.join(", ")}</span>
            </p>
          )}
        </>
      )}

      {hojaLegal === "terminos" && (
        <HojaLegal titulo="Términos y normas de convivencia" onCerrar={() => setHojaLegal(null)}>
          <ContenidoTerminos />
        </HojaLegal>
      )}
      {hojaLegal === "privacidad" && (
        <HojaLegal titulo="Política de privacidad" onCerrar={() => setHojaLegal(null)}>
          <ContenidoPrivacidad />
        </HojaLegal>
      )}
    </form>
  );
}
