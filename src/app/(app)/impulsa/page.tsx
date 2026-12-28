"use client";
// force-rebuild: v46 (retry, build v45 no propago en Vercel)

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { elegirVariasDeGaleriaNativa } from "@/lib/camaraNativa";
import { prepararFotoParaSubir } from "@/lib/comprimirImagen";
import {
  IconBuildingStore,
  IconChevronLeft,
  IconCrop,
  IconHeart,
  IconMapPin,
  IconPhoto,
  IconPlus,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { useSession } from "@/context/SessionContext";
import { apiGet, apiPost, apiDelete, apiUpload, ApiError } from "@/lib/api";
import type { Emprendedor } from "@/lib/emprendedores";
import { listarMisReaccionesEmprendedores } from "@/lib/emprendedores";
import { CATEGORIAS_EMPRENDEDOR, categoriaDe } from "@/lib/categoriasEmprendedor";
import { NOMBRE_DELIVERY, ciudadDe, comunasDeRegion, distanciaKm, nombreRegion, valorRegionDe } from "@/lib/ciudadesEmprendedor";
import { REGIONES_CHILE } from "@/lib/comunasChile";
import { obtenerPosicionActual } from "@/lib/geolocacionNativa";
import { salaIndividual } from "@/lib/chat";
import { Avatar } from "@/components/Avatar";
import { VisorEmprendedores } from "@/components/Impulsa/VisorEmprendedores";
import { AjustarEncuadreFoto } from "@/components/AjustarEncuadreFoto";
import { Toast } from "@/components/Toast";
import { SelectorCompartirEmprendedor } from "@/components/Impulsa/SelectorCompartirEmprendedor";
import { generarTarjetaCompartirEmprendedor } from "@/lib/tarjetaEmprendedor";
import { BarraFormatoTexto } from "@/components/BarraFormatoTexto";
import { useNoAutofill } from "@/lib/useNoAutofill";
import { useRecordado } from "@/lib/memoriaPantalla";
import { compartirConLink } from "@/lib/compartir";

// "directorio" = cuadrícula "Todos" (de ahí se abre cada negocio a pantalla
// completa); "afiche" = la pantalla propia para crear/editar mi afiche.
type SubTab = "directorio" | "afiche";

const MAX_FOTOS_EMPRENDEDOR = 4;

const FICHA_VACIA = {
  nombreNegocio: "",
  categoria: "",
  ciudad: "",
  rubro: "",
  descripcion: "",
  contacto: "",
  ubicacion: "",
  instagram: "",
  facebook: "",
  tiktok: "",
};

// Comparte la ficha con el selector nativo del sistema, agregando siempre el
// link de vuelta a la ficha — mismo patrón que compartirPost() en
// post/page.tsx: en vez de compartir la foto pelada se arma una vista previa
// (imagen + nombre del negocio + descripción + logo) con
// generarTarjetaCompartirEmprendedor.
async function compartirEmprendedor(e: Emprendedor) {
  const link = `${window.location.origin}/impulsa?emprendedor=${e.id}`;
  try {
    if (e.fotos.length === 0) {
      await compartirConLink(e.nombreNegocio, e.descripcion, link);
      return;
    }

    const blobTarjeta = await generarTarjetaCompartirEmprendedor({
      imagenUrl: e.fotos[0],
      nombreNegocio: e.nombreNegocio,
      descripcion: e.descripcion,
    });
    const archivo = new File([blobTarjeta], "emprendedor-legion-roller.jpg", { type: blobTarjeta.type });
    await compartirConLink(e.nombreNegocio, e.descripcion, link, archivo);
  } catch {
    // el usuario canceló el panel de compartir, la vista previa no se pudo
    // generar, o el navegador rechazó el share
  }
}

export default function ImpulsaPage() {
  const { sesion } = useSession();
  const token = sesion?.token ?? null;
  const puedeInteractuar = sesion?.rol === "usuario" || sesion?.rol === "admin";
  const router = useRouter();
  const searchParams = useSearchParams();
  const ultimoDeepLinkRef = useRef<string | null>(null);

  const [subTab, setSubTab] = useState<SubTab>("directorio");
  const [directorio, setDirectorio] = useRecordado<Emprendedor[]>("impulsa", token, []);
  const [misReacciones, setMisReacciones] = useRecordado<number[]>("impulsa-reacciones", token, []);
  const [miFicha, setMiFicha] = useState<Emprendedor | null>(null);
  const [form, setForm] = useState(FICHA_VACIA);
  const noAutofillNombreNegocio = useNoAutofill();
  const noAutofillRubro = useNoAutofill();
  const noAutofillDescripcion = useNoAutofill();
  const noAutofillContacto = useNoAutofill();
  const noAutofillUbicacion = useNoAutofill();
  const noAutofillInstagram = useNoAutofill();
  const noAutofillFacebook = useNoAutofill();
  const noAutofillTiktok = useNoAutofill();
  const noAutofillAnuncio = useNoAutofill();
  const [fotos, setFotos] = useState<string[]>([]);
  const [subiendoFotos, setSubiendoFotos] = useState(false);
  const [encuadrando, setEncuadrando] = useState<{ index: number; url: string } | null>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);
  const descripcionRef = useRef<HTMLTextAreaElement>(null);
  const [nuevoAnuncio, setNuevoAnuncio] = useState("");
  const [busqueda, setBusqueda] = useState("");
  // Vista previa de "Mi afiche": foto que se está viendo (se desliza o se toca).
  const previaRef = useRef<HTMLDivElement>(null);
  const [fotoPrevia, setFotoPrevia] = useState(0);
  const [categoriaSel, setCategoriaSel] = useState("");
  // Ubicación elegida en la hoja de filtros: región ("delivery" o código) y, dentro de ella, comuna.
  const [regionSel, setRegionSel] = useState("");
  const [ciudadSel, setCiudadSel] = useState("");
  // Región elegida en el formulario de Mi afiche (la comuna queda en form.ciudad).
  const [regionForm, setRegionForm] = useState("");
  // "Cerca de mí": ordena por distancia al centro de cada ciudad.
  const [cercaDeMi, setCercaDeMi] = useState(false);
  const [posicion, setPosicion] = useState<{ lat: number; lon: number } | null>(null);
  const [buscandoUbicacion, setBuscandoUbicacion] = useState(false);
  const [avisoUbicacion, setAvisoUbicacion] = useState("");
  const [hojaAbierta, setHojaAbierta] = useState(false);
  // Negocio abierto a pantalla completa (por id) y, si viene de una
  // notificación, las reseñas que deben abrirse junto con él.
  const [visorId, setVisorId] = useState<number | null>(null);
  const [resenasIniciales, setResenasIniciales] = useState<{
    emprendedorId: number;
    resenaDestacadaId?: number;
  } | null>(null);
  const [emprendedorACompartir, setEmprendedorACompartir] = useState<Emprendedor | null>(null);
  const [emprendedorAEliminar, setEmprendedorAEliminar] = useState<Emprendedor | null>(null);
  const [eliminandoFicha, setEliminandoFicha] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mostrarGuardado, setMostrarGuardado] = useState(false);

  async function cargarDirectorio() {
    try {
      // Los dos pedidos salen juntos, para no sumar la espera de cada uno.
      const pedidoMias = token ? listarMisReaccionesEmprendedores(token) : null;
      // Si falla, el error se muestra al esperarlo más abajo.
      pedidoMias?.catch(() => {});
      const lista = await apiGet<Emprendedor[]>("/emprendedores", null);
      setDirectorio(lista);
      if (pedidoMias) setMisReacciones(await pedidoMias);
      return lista;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el directorio.");
      return null;
    }
  }

  async function cargarMiFicha() {
    if (!token) return;
    try {
      const ficha = await apiGet<Emprendedor | null>("/emprendedores/mi-ficha", token);
      setMiFicha(ficha);
      if (ficha) {
        setForm({
          nombreNegocio: ficha.nombreNegocio,
          categoria: ficha.categoria ?? "",
          ciudad: ficha.ciudad ?? "",
          rubro: ficha.rubro,
          descripcion: ficha.descripcion,
          contacto: ficha.contacto ?? "",
          ubicacion: ficha.ubicacion ?? "",
          instagram: ficha.instagram ?? "",
          facebook: ficha.facebook ?? "",
          tiktok: ficha.tiktok ?? "",
        });
        setRegionForm(valorRegionDe(ficha.ciudad));
        setFotos(ficha.fotos ?? []);
      }
    } catch {
      // ignorar
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarDirectorio();
    cargarMiFicha();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // La caja de Descripción crece con el contenido en vez de esconderlo
  // detrás de un scroll poco visible — corre al escribir, al cargar una
  // ficha existente para editar, y también al volver a la sub-pestaña
  // "Mi afiche" (el textarea recién se monta ahí, así que sin `subTab` en
  // las dependencias el resize no se aplicaba al volver de Directorio).
  useEffect(() => {
    const el = descripcionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [form.descripcion, subTab]);

  // Deep-link desde la notificación de "te comentaron/respondieron una
  // reseña" (ver AppHeader.tsx) o desde un link compartido: abre ese negocio a
  // pantalla completa y, si viene una reseña puntual, también su hilo (mismo
  // patrón que post/page.tsx).
  async function cargarYManejarDeepLink() {
    const emprendedorIdParam = searchParams.get("emprendedor");
    if (!emprendedorIdParam) return;
    const resenaIdParam = searchParams.get("resena");
    const clave = `${emprendedorIdParam}:${resenaIdParam ?? ""}:${searchParams.get("t") ?? ""}`;
    if (ultimoDeepLinkRef.current === clave) return;
    ultimoDeepLinkRef.current = clave;

    setSubTab("directorio");
    const lista = await cargarDirectorio();
    if (!lista) return;

    const emprendedorId = Number(emprendedorIdParam);
    const ficha = lista.find((f) => f.id === emprendedorId);
    if (ficha) {
      setBusqueda("");
      setCategoriaSel("");
      setRegionSel("");
      setCiudadSel("");
      setCercaDeMi(false);
      setResenasIniciales(
        resenaIdParam ? { emprendedorId: ficha.id, resenaDestacadaId: Number(resenaIdParam) } : null,
      );
      setVisorId(ficha.id);
    }
    router.replace("/impulsa", { scroll: false });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarYManejarDeepLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function guardarFicha(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !form.nombreNegocio || !form.categoria || !form.ciudad || !form.rubro || !form.descripcion || !form.instagram) return;
    setEnviando(true);
    setError("");
    try {
      await apiPost(
        "/emprendedores/mi-ficha",
        {
          ...form,
          contacto: form.contacto || undefined,
          ubicacion: form.ubicacion || undefined,
          facebook: form.facebook || undefined,
          tiktok: form.tiktok || undefined,
          fotos: fotos.length > 0 ? fotos : undefined,
        },
        token,
      );
      cargarMiFicha();
      cargarDirectorio();
      setMostrarGuardado(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar tu afiche.");
    } finally {
      setEnviando(false);
    }
  }

  // Confirmación previa (mismo patrón que eliminar un post/una ruta) — se usa
  // tanto desde el botón "Eliminar" de la tarjeta en el Directorio (solo
  // visible para el dueño) como desde "Eliminar mi afiche" en la pestaña Mi
  // ficha, reusando el mismo endpoint (siempre opera sobre la ficha del
  // propio usuario autenticado, nunca sobre la de otro).
  async function confirmarEliminarFicha() {
    if (!token) return;
    setEliminandoFicha(true);
    try {
      await apiDelete("/emprendedores/mi-ficha", token);
      setMiFicha(null);
      setForm(FICHA_VACIA);
      setEmprendedorAEliminar(null);
      cargarDirectorio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar tu afiche.");
    } finally {
      setEliminandoFicha(false);
    }
  }

  // Mismo criterio que post/page.tsx: en la app nativa,
  // elegirFotosNativo() usa Camera.chooseFromGallery con `limit` = cupos
  // restantes (bloquea la selección en pantalla en Android 13+/iOS); en el
  // navegador se mantiene el <input multiple>, que no puede limitar ahí
  // (por eso el recorte + aviso de procesarFotosElegidas sigue como
  // respaldo en los dos casos).
  async function procesarFotosElegidas(elegidos: File[]) {
    if (elegidos.length === 0 || !token) return;
    setError("");

    const espacioDisponible = MAX_FOTOS_EMPRENDEDOR - fotos.length;
    const archivos = elegidos.slice(0, espacioDisponible);
    if (elegidos.length > espacioDisponible) {
      setError(`Solo se admiten ${MAX_FOTOS_EMPRENDEDOR} fotos por afiche; se tomaron las primeras ${espacioDisponible}.`);
    }

    setSubiendoFotos(true);
    try {
      const subidas = await Promise.all(
        archivos.map(async (archivo) => {
          const lista = await prepararFotoParaSubir(archivo);
          return apiUpload<{ url: string }>("/uploads", lista.blob, token, lista.nombre);
        }),
      );
      setFotos((prev) => [...prev, ...subidas.map((s) => s.url)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron subir las fotos.");
    } finally {
      setSubiendoFotos(false);
      if (fotoInputRef.current) fotoInputRef.current.value = "";
    }
  }

  async function onFotosElegidas(e: React.ChangeEvent<HTMLInputElement>) {
    await procesarFotosElegidas(Array.from(e.target.files ?? []));
  }

  async function elegirFotosNativo() {
    const espacioDisponible = MAX_FOTOS_EMPRENDEDOR - fotos.length;
    if (espacioDisponible <= 0) return;
    await procesarFotosElegidas(await elegirVariasDeGaleriaNativa(espacioDisponible));
  }

  async function agregarAnuncio() {
    if (!token || !miFicha || !nuevoAnuncio.trim()) return;
    try {
      await apiPost(`/emprendedores/${miFicha.id}/anuncios`, { texto: nuevoAnuncio }, token);
      setNuevoAnuncio("");
      cargarMiFicha();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo agregar el anuncio.");
    }
  }

  async function eliminarAnuncio(anuncioId: number) {
    if (!token || !miFicha) return;
    try {
      await apiDelete(`/emprendedores/${miFicha.id}/anuncios/${anuncioId}`, token);
      cargarMiFicha();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar el anuncio.");
    }
  }

  // Al tocar "Contáctame" se manda de una vez un mensaje predeterminado que
  // identifica que la consulta es por la ficha del negocio (no un DM genérico),
  // para que el dueño sepa de inmediato por qué le están escribiendo.
  async function contactarEmprendedor(e: Emprendedor) {
    if (!token || sesion?.id == null) return;
    const sala = salaIndividual(sesion.id, e.miembroId);
    try {
      await apiPost(
        `/chat/mensajes/${sala}`,
        { texto: `Hola! Vi tu afiche de ${e.nombreNegocio} en Impulsa y quería consultarte.` },
        token,
      );
    } catch {
      // si falla el envío del mensaje predeterminado, igual se abre el chat
    } finally {
      router.push(`/chat/${sala}`);
    }
  }

  async function reaccionar(id: number) {
    if (!token) return;
    try {
      await apiPost(`/emprendedores/${id}/reaccion`, {}, token);
      cargarDirectorio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo reaccionar.");
    }
  }

  async function alternarCercaDeMi() {
    if (cercaDeMi) {
      setCercaDeMi(false);
      return;
    }
    setAvisoUbicacion("");
    if (posicion) {
      setCercaDeMi(true);
      return;
    }
    setBuscandoUbicacion(true);
    try {
      const p = await obtenerPosicionActual({ timeout: 10000 });
      setPosicion({ lat: p.lat, lon: p.lon });
      setCercaDeMi(true);
    } catch {
      setAvisoUbicacion("No pudimos obtener tu ubicación. Revisa que el permiso de ubicación esté activado.");
    } finally {
      setBuscandoUbicacion(false);
    }
  }

  // Cuadrícula: buscador de texto + hoja de filtros (categoría, ubicación, cerca de mí).
  const textoBusqueda = busqueda.trim().toLowerCase();
  // La región del filtro es "delivery" o el código de región.
  function enRegion(e: Emprendedor, region: string) {
    if (!region) return true;
    if (region === "delivery") return e.ciudad === "delivery";
    return ciudadDe(e.ciudad)?.region === Number(region);
  }
  function coincide(e: Emprendedor, categoria: string, region: string, ciudad: string) {
    if (categoria && categoriaDe(e.categoria).clave !== categoria) return false;
    if (!enRegion(e, region)) return false;
    if (ciudad && e.ciudad !== ciudad) return false;
    if (!textoBusqueda) return true;
    const c = ciudadDe(e.ciudad);
    return [
      e.nombreNegocio,
      e.rubro,
      e.nombreDuenio,
      categoriaDe(e.categoria).nombre,
      c?.nombre ?? "",
      c?.region != null ? nombreRegion(c.region) : "",
    ].some((t) => t.toLowerCase().includes(textoBusqueda));
  }
  // Distancia al centro de la comuna del negocio (null si no tiene centro).
  function distanciaDe(e: Emprendedor): number | null {
    if (!cercaDeMi || !posicion) return null;
    const c = ciudadDe(e.ciudad);
    if (!c || c.lat == null || c.lon == null) return null;
    return distanciaKm(posicion, { lat: c.lat, lon: c.lon });
  }
  const filtradas = directorio.filter((e) => coincide(e, categoriaSel, regionSel, ciudadSel));
  const listaVisible = cercaDeMi
    ? [...filtradas].sort((a, b) => (distanciaDe(a) ?? Infinity) - (distanciaDe(b) ?? Infinity))
    : filtradas;
  // En la hoja, cada opción cuenta los negocios que quedarían respetando los
  // otros filtros; las que quedarían vacías no se ofrecen (salvo la elegida).
  const categoriasOfrecidas = CATEGORIAS_EMPRENDEDOR.map((c) => ({
    ...c,
    cuenta: directorio.filter(
      (e) => coincide(e, "", regionSel, ciudadSel) && categoriaDe(e.categoria).clave === c.clave,
    ).length,
  })).filter((c) => c.cuenta > 0 || c.clave === categoriaSel);
  const regionesOfrecidas = [
    ...REGIONES_CHILE.map((r) => ({ clave: String(r.cod), nombre: r.nombre })),
    { clave: "delivery", nombre: NOMBRE_DELIVERY },
  ]
    .map((r) => ({
      ...r,
      cuenta: directorio.filter((e) => coincide(e, categoriaSel, "", "") && enRegion(e, r.clave)).length,
    }))
    .filter((r) => r.cuenta > 0 || r.clave === regionSel);
  const comunasOfrecidas =
    regionSel && regionSel !== "delivery"
      ? comunasDeRegion(Number(regionSel))
          .map((c) => ({
            ...c,
            cuenta: directorio.filter((e) => coincide(e, categoriaSel, regionSel, "") && e.ciudad === c.clave).length,
          }))
          .filter((c) => c.cuenta > 0 || c.clave === ciudadSel)
      : [];
  const hayUbicacion = regionSel !== "" || ciudadSel !== "";
  const textoUbicacion = ciudadSel
    ? (ciudadDe(ciudadSel)?.nombre ?? ciudadSel)
    : regionSel === "delivery"
      ? NOMBRE_DELIVERY
      : `Región ${nombreRegion(Number(regionSel))}`;
  const filtrosActivos = (categoriaSel ? 1 : 0) + (hayUbicacion ? 1 : 0) + (cercaDeMi ? 1 : 0);
  function limpiarFiltros() {
    setCategoriaSel("");
    setRegionSel("");
    setCiudadSel("");
    setCercaDeMi(false);
    setAvisoUbicacion("");
  }
  const visorIndice = visorId != null ? listaVisible.findIndex((e) => e.id === visorId) : -1;

  return (
    // pb-12: el botón redondo del Mapa sobresale de la barra inferior y tapaba el final de la pantalla.
    <div className="flex flex-col gap-3 pb-12">
      {subTab === "directorio" && (
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-text-primary">Impulsa</h1>
          {sesion?.rol !== "visitante" &&
            (miFicha ? (
              <button
                type="button"
                onClick={() => setSubTab("afiche")}
                className="flex items-center gap-2 rounded-full border border-border-accent/40 bg-surface-1 py-1 pl-1 pr-3 text-xs text-text-accent"
              >
                <Avatar
                  fotoUrl={miFicha.fotos[0] ?? null}
                  nombre={miFicha.nombreNegocio}
                  tamano={28}
                  anillo="dorado"
                />
                Mi afiche
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSubTab("afiche")}
                className="flex items-center gap-1.5 rounded-full border border-border-accent/40 bg-surface-1 px-3 py-2 text-xs text-text-accent"
              >
                <IconPlus size={14} />
                Crear mi afiche
              </button>
            ))}
        </div>
      )}

      {error && <p className="text-xs text-fill-warning">{error}</p>}

      {subTab === "directorio" && (
        <div className="flex flex-col gap-3">
          {directorio.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Todavía no hay emprendedores aprobados en el directorio.
            </p>
          ) : (
            <>
              <div className="flex gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-2 rounded-app border border-border bg-surface-1 px-3 py-2 text-text-muted">
                  <IconSearch size={16} className="shrink-0" />
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder="Buscar por nombre"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setHojaAbierta(true)}
                  aria-label={filtrosActivos > 0 ? `Filtros (${filtrosActivos} activos)` : "Filtros"}
                  className="relative flex h-[42px] w-11 shrink-0 items-center justify-center rounded-app bg-fill-primary text-on-primary"
                >
                  <IconSearch size={20} />
                  {filtrosActivos > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-page-bg bg-white text-[10px] font-extrabold text-on-primary">
                      {filtrosActivos}
                    </span>
                  )}
                </button>
              </div>

              {filtrosActivos > 0 && (
                <div data-no-swipe className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {[
                    categoriaSel
                      ? { clave: "cat", texto: categoriaDe(categoriaSel).nombre, quitar: () => setCategoriaSel("") }
                      : null,
                    hayUbicacion
                      ? {
                          clave: "ciu",
                          texto: textoUbicacion,
                          quitar: () => {
                            setRegionSel("");
                            setCiudadSel("");
                          },
                        }
                      : null,
                    cercaDeMi ? { clave: "cerca", texto: "Cerca de mí", quitar: () => setCercaDeMi(false) } : null,
                  ]
                    .filter((f) => f !== null)
                    .map((f) => (
                      <button
                        key={f.clave}
                        type="button"
                        onClick={f.quitar}
                        aria-label={`Quitar filtro ${f.texto}`}
                        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-fill-primary bg-fill-primary/10 py-1 pl-3 pr-2 text-xs text-text-accent"
                      >
                        {f.texto}
                        <IconX size={13} className="text-text-muted" />
                      </button>
                    ))}
                </div>
              )}
              {listaVisible.length === 0 ? (
                <p className="text-sm text-text-secondary">No hay negocios que coincidan.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {listaVisible.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => {
                        setResenasIniciales(null);
                        setVisorId(e.id);
                      }}
                      className="relative h-44 overflow-hidden rounded-2xl border border-border bg-surface-2 text-left"
                    >
                      {e.fotos.length > 0 ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={e.fotos[0]}
                          alt={e.nombreNegocio}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-surface-2 to-page-bg">
                          <IconBuildingStore size={44} className="text-text-accent/30" />
                        </span>
                      )}
                      <span
                        className="absolute inset-0"
                        style={{
                          background: "linear-gradient(to top, rgba(5,9,15,0.92), rgba(5,9,15,0) 60%)",
                        }}
                      />
                      {e.anuncios.length > 0 && (
                        <span className="absolute left-2 top-2 rounded-full bg-fill-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                          📣 Promo
                        </span>
                      )}
                      <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white">
                        <IconHeart size={10} />
                        {e.reaccionesCount}
                      </span>
                      {e.fotos.length > 1 && (
                        <span className="absolute right-2 top-8 flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white">
                          <IconPhoto size={10} />
                          {e.fotos.length} fotos
                        </span>
                      )}
                      <span className="absolute inset-x-2.5 bottom-2 flex flex-col">
                        <span className="text-xs font-bold leading-tight text-white">{e.nombreNegocio}</span>
                        <span className="line-clamp-2 text-[10px] leading-tight text-white/70">
                          {[e.rubro, ciudadDe(e.ciudad)?.nombre, distanciaDe(e) != null ? (distanciaDe(e)! < 1 ? "<1 km" : `~${Math.round(distanciaDe(e)!)} km`) : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {hojaAbierta && (
                <div data-no-swipe className="fixed inset-0 z-[60]">
                  <button
                    type="button"
                    aria-label="Cerrar filtros"
                    onClick={() => setHojaAbierta(false)}
                    className="absolute inset-0 bg-black/60"
                  />
                  <div
                    role="dialog"
                    aria-label="Filtrar negocios"
                    className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl border-t border-border bg-surface-1"
                  >
                    <div className="flex items-center justify-between px-4 pb-1 pt-4">
                      <h2 className="text-base font-bold text-text-primary">Filtrar</h2>
                      <button
                        type="button"
                        onClick={() => setHojaAbierta(false)}
                        aria-label="Cerrar"
                        className="flex h-8 w-8 items-center justify-center text-text-muted"
                      >
                        <IconX size={20} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 pb-3">
                      <p className="pb-2 pt-2 text-[11px] font-bold uppercase tracking-wider text-text-accent">Categoría</p>
                      <div className="grid grid-cols-2 gap-2">
                        {categoriasOfrecidas.map((c) => {
                          const Icono = c.icono;
                          const activa = categoriaSel === c.clave;
                          return (
                            <button
                              key={c.clave}
                              type="button"
                              onClick={() => setCategoriaSel(activa ? "" : c.clave)}
                              aria-pressed={activa}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs ${
                                activa
                                  ? "border-fill-primary bg-fill-primary/15 font-bold text-text-primary"
                                  : "border-border bg-surface-2 text-text-primary"
                              }`}
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-fill-primary/15 text-text-accent">
                                <Icono size={16} />
                              </span>
                              <span className="min-w-0 flex-1 leading-tight">{c.nombre}</span>
                              <span className="text-[10px] font-normal text-text-muted">{c.cuenta}</span>
                            </button>
                          );
                        })}
                      </div>

                      <p className="pb-2 pt-4 text-[11px] font-bold uppercase tracking-wider text-text-accent">Región</p>
                      <div className="flex flex-wrap gap-1.5">
                        {regionesOfrecidas.map((r) => {
                          const activa = regionSel === r.clave;
                          return (
                            <button
                              key={r.clave}
                              type="button"
                              onClick={() => {
                                setRegionSel(activa ? "" : r.clave);
                                setCiudadSel("");
                              }}
                              aria-pressed={activa}
                              className={`rounded-full border px-3 py-1 text-xs ${
                                activa
                                  ? "border-fill-primary bg-fill-primary font-bold text-on-primary"
                                  : "border-border bg-surface-2 text-text-secondary"
                              }`}
                            >
                              {r.nombre} · {r.cuenta}
                            </button>
                          );
                        })}
                      </div>

                      {comunasOfrecidas.length > 0 && (
                        <>
                          <p className="pb-2 pt-4 text-[11px] font-bold uppercase tracking-wider text-text-accent">Comuna</p>
                          <div className="flex flex-wrap gap-1.5">
                            {comunasOfrecidas.map((c) => {
                              const activa = ciudadSel === c.clave;
                              return (
                                <button
                                  key={c.clave}
                                  type="button"
                                  onClick={() => setCiudadSel(activa ? "" : c.clave)}
                                  aria-pressed={activa}
                                  className={`rounded-full border px-3 py-1 text-xs ${
                                    activa
                                      ? "border-fill-primary bg-fill-primary font-bold text-on-primary"
                                      : "border-border bg-surface-2 text-text-secondary"
                                  }`}
                                >
                                  {c.nombre} · {c.cuenta}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={alternarCercaDeMi}
                        disabled={buscandoUbicacion}
                        aria-pressed={cercaDeMi}
                        className="mt-4 flex w-full items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-left disabled:opacity-60"
                      >
                        <span className="flex items-center gap-2">
                          <IconMapPin size={18} className="text-text-accent" />
                          <span>
                            <span className="block text-sm text-text-primary">Cerca de mí</span>
                            <span className="block text-[11px] text-text-muted">
                              {buscandoUbicacion
                                ? "Buscando tu ubicación…"
                                : "Ordena de más cerca a más lejos (según la ciudad)"}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`relative h-[22px] w-[38px] shrink-0 rounded-full ${
                            cercaDeMi ? "bg-fill-primary" : "bg-border"
                          }`}
                        >
                          <span
                            className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${
                              cercaDeMi ? "right-[3px]" : "left-[3px]"
                            }`}
                          />
                        </span>
                      </button>
                      {avisoUbicacion && <p className="pt-2 text-xs text-fill-warning">{avisoUbicacion}</p>}
                    </div>

                    <div className="flex gap-2 border-t border-border px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
                      <button
                        type="button"
                        onClick={limpiarFiltros}
                        disabled={filtrosActivos === 0}
                        className="shrink-0 rounded-xl border border-border px-4 py-2.5 text-sm text-text-secondary disabled:opacity-40"
                      >
                        Limpiar
                      </button>
                      <button
                        type="button"
                        onClick={() => setHojaAbierta(false)}
                        className="flex-1 rounded-xl bg-fill-primary py-2.5 text-sm font-bold text-on-primary"
                      >
                        {listaVisible.length === 1 ? "Ver 1 negocio" : `Ver ${listaVisible.length} negocios`}
                      </button>
                    </div>
                  </div>
                </div>
              )}            </>
          )}
        </div>
      )}
      {subTab === "afiche" && sesion?.rol !== "visitante" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab("directorio")}
              aria-label="Volver a Impulsa"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-1 text-text-secondary"
            >
              <IconChevronLeft size={20} />
            </button>
            <h1 className="text-xl font-bold text-text-primary">Mi afiche</h1>
          </div>

          {miFicha && (
            <p
              className={`text-xs ${miFicha.aprobado ? "text-fill-success" : "text-fill-warning"}`}
            >
              {miFicha.aprobado
                ? "Tu afiche está aprobado y visible en el directorio."
                : "Tu afiche está pendiente de aprobación de un admin."}
            </p>
          )}

          {(form.nombreNegocio || fotos.length > 0) && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-text-accent">
                Así te ven los demás
              </p>
              <div className="relative h-56 overflow-hidden rounded-2xl border border-border bg-surface-2">
                {fotos.length > 0 ? (
                  <div
                    ref={previaRef}
                    data-no-swipe
                    onScroll={() => {
                      const el = previaRef.current;
                      if (el && el.clientWidth > 0) setFotoPrevia(Math.round(el.scrollLeft / el.clientWidth));
                    }}
                    onClick={(ev) => {
                      const el = previaRef.current;
                      if (!el || fotos.length < 2) return;
                      const caja = el.getBoundingClientRect();
                      const x = (ev.clientX - caja.left) / caja.width;
                      const actual = Math.round(el.scrollLeft / el.clientWidth);
                      const destino = x < 0.35 ? actual - 1 : x > 0.65 ? actual + 1 : actual;
                      if (destino === actual || destino < 0 || destino >= fotos.length) return;
                      el.scrollTo({ left: destino * el.clientWidth, behavior: "smooth" });
                    }}
                    className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {fotos.map((url, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={url}
                        src={url}
                        alt={`Foto ${i + 1}`}
                        className="h-full w-full shrink-0 snap-center object-cover"
                      />
                    ))}
                  </div>
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-surface-2 to-page-bg">
                    <IconBuildingStore size={64} className="text-text-accent/30" />
                  </span>
                )}
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to bottom, rgba(5,9,15,0.45) 0%, rgba(5,9,15,0) 30%, rgba(5,9,15,0.92) 88%)",
                  }}
                />
                {fotos.length > 1 && (
                  <span className="pointer-events-none absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[11px] text-white">
                    <IconPhoto size={13} />
                    {Math.min(fotoPrevia, fotos.length - 1) + 1} / {fotos.length}
                  </span>
                )}
                {miFicha && miFicha.anuncios.length > 0 && (
                  <span className="pointer-events-none absolute left-2.5 top-2.5 max-w-[70%] rounded-2xl bg-fill-primary px-2.5 py-1 text-[11px] font-bold text-on-primary">
                    📣 {miFicha.anuncios[0].texto}
                  </span>
                )}
                <span className="pointer-events-none absolute inset-x-3 bottom-2.5 flex flex-col">
                  <span className="text-base font-bold leading-tight text-white">
                    {form.nombreNegocio || "Nombre del negocio"}
                  </span>
                  <span className="text-[11px] text-white/70">
                    {[form.rubro, sesion?.nombre, form.ubicacion].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-text-muted">
                {fotos.length > 1
                  ? "La primera foto es la portada. Desliza o toca los lados de la foto para ver todas."
                  : "La primera foto es la portada."}
              </p>
            </div>
          )}

          <form onSubmit={guardarFicha} className="card -mx-4 flex flex-col gap-2 px-3 py-4">
            <h2 className="text-sm font-semibold text-text-primary">
              {miFicha ? "Editar mi afiche" : "Crear mi afiche de emprendedor"}
            </h2>
            <input
              type="text"
              autoComplete="off"
              {...noAutofillNombreNegocio}
              placeholder="Nombre del negocio"
              value={form.nombreNegocio}
              onChange={(e) => setForm({ ...form, nombreNegocio: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <select
              required
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              className={`rounded-app border border-border bg-surface-2 px-3 py-2 outline-none ${
                form.categoria ? "text-text-primary" : "text-text-muted"
              }`}
            >
              <option value="" disabled>
                Categoría
              </option>
              {CATEGORIAS_EMPRENDEDOR.map((c) => (
                <option key={c.clave} value={c.clave}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <select
              required
              value={regionForm}
              onChange={(e) => {
                const v = e.target.value;
                setRegionForm(v);
                setForm({ ...form, ciudad: v === "delivery" ? "delivery" : "" });
              }}
              className={`rounded-app border border-border bg-surface-2 px-3 py-2 outline-none ${
                regionForm ? "text-text-primary" : "text-text-muted"
              }`}
            >
              <option value="" disabled>
                Región
              </option>
              {REGIONES_CHILE.map((r) => (
                <option key={r.cod} value={String(r.cod)}>
                  {r.nombre}
                </option>
              ))}
              <option value="delivery">{NOMBRE_DELIVERY} (sin comuna)</option>
            </select>
            {regionForm !== "" && regionForm !== "delivery" && (
              <select
                required
                value={form.ciudad}
                onChange={(e) => setForm({ ...form, ciudad: e.target.value })}
                className={`rounded-app border border-border bg-surface-2 px-3 py-2 outline-none ${
                  form.ciudad ? "text-text-primary" : "text-text-muted"
                }`}
              >
                <option value="" disabled>
                  Comuna
                </option>
                {comunasDeRegion(Number(regionForm)).map((c) => (
                  <option key={c.clave} value={c.clave}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              autoComplete="off"
              {...noAutofillRubro}
              placeholder="Tu especialidad (ej: Pastelería, Danza árabe)"
              value={form.rubro}
              onChange={(e) => setForm({ ...form, rubro: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <BarraFormatoTexto
              textareaRef={descripcionRef}
              valor={form.descripcion}
              onCambiar={(nuevo) => setForm({ ...form, descripcion: nuevo })}
            />
            <textarea
              ref={descripcionRef}
              autoComplete="off"
              {...noAutofillDescripcion}
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              rows={3}
              className="resize-none overflow-hidden rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <input
              type="text"
              autoComplete="off"
              {...noAutofillContacto}
              placeholder="Contacto (teléfono, whatsapp, etc) (opcional)"
              value={form.contacto}
              onChange={(e) => setForm({ ...form, contacto: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <input
              type="text"
              autoComplete="off"
              {...noAutofillUbicacion}
              placeholder="Dirección o sector (opcional)"
              value={form.ubicacion}
              onChange={(e) => setForm({ ...form, ubicacion: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <input
              type="text"
              autoComplete="off"
              {...noAutofillInstagram}
              placeholder="Instagram"
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <input
              type="text"
              autoComplete="off"
              {...noAutofillFacebook}
              placeholder="Facebook (opcional)"
              value={form.facebook}
              onChange={(e) => setForm({ ...form, facebook: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            <input
              type="text"
              autoComplete="off"
              {...noAutofillTiktok}
              placeholder="TikTok (opcional)"
              value={form.tiktok}
              onChange={(e) => setForm({ ...form, tiktok: e.target.value })}
              className="rounded-app border border-border bg-surface-2 px-3 py-2 text-text-primary outline-none"
            />
            {fotos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {fotos.map((url, i) => (
                  <div key={url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Foto del negocio" className="h-16 w-16 rounded-app object-cover" />
                    <button
                      type="button"
                      onClick={() => setFotos(fotos.filter((_, idx) => idx !== i))}
                      className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-page-bg text-xs text-fill-warning"
                    >
                      ✕
                    </button>
                    <button
                      type="button"
                      onClick={() => setEncuadrando({ index: i, url })}
                      aria-label="Ajustar encuadre"
                      className="absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-page-bg text-text-secondary"
                    >
                      <IconCrop size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {fotos.length < MAX_FOTOS_EMPRENDEDOR && (
              <>
                <input
                  ref={fotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={onFotosElegidas}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={subiendoFotos}
                  onClick={() => (Capacitor.isNativePlatform() ? elegirFotosNativo() : fotoInputRef.current?.click())}
                  className="rounded-app border border-border px-4 py-2 text-sm text-text-secondary disabled:opacity-60"
                >
                  {subiendoFotos
                    ? "Subiendo..."
                    : fotos.length === 0
                      ? `Agregar fotos (hasta ${MAX_FOTOS_EMPRENDEDOR}, opcional)`
                      : "Agregar más fotos"}
                </button>
              </>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="btn-hero rounded-app px-4 py-2 text-sm disabled:opacity-60"
            >
              {enviando ? "Guardando..." : miFicha ? "Guardar cambios" : "Enviar solicitud"}
            </button>
            {miFicha && (
              <button
                type="button"
                onClick={() => setEmprendedorAEliminar(miFicha)}
                className="text-xs text-fill-warning underline"
              >
                Eliminar mi afiche
              </button>
            )}
          </form>

          {miFicha && (
            <div className="card -mx-4 flex flex-col gap-2 px-3 py-4">
              <h2 className="text-sm font-semibold text-text-primary">Mis anuncios</h2>
              {miFicha.anuncios.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-app border-l-2 border-border-accent bg-bg-accent px-3 py-2"
                >
                  <p className="text-sm font-medium text-amber-text">📣 {a.texto}</p>
                  <button
                    type="button"
                    onClick={() => eliminarAnuncio(a.id)}
                    className="shrink-0 text-xs text-fill-warning underline"
                  >
                    Eliminar
                  </button>
                </div>
              ))}
              {miFicha.anuncios.length < 2 ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    autoComplete="off"
                    {...noAutofillAnuncio}
                    placeholder="Nuevo anuncio o promo corta"
                    value={nuevoAnuncio}
                    onChange={(e) => setNuevoAnuncio(e.target.value)}
                    className="flex-1 rounded-app border border-border bg-surface-2 px-3 py-2 text-sm text-text-primary outline-none"
                  />
                  <button
                    type="button"
                    onClick={agregarAnuncio}
                    className="rounded-app bg-fill-primary px-4 py-2 text-sm text-on-primary"
                  >
                    Agregar
                  </button>
                </div>
              ) : (
                <p className="text-xs text-text-muted">Máximo 2 anuncios.</p>
              )}
            </div>
          )}
        </div>
      )}

      {mostrarGuardado && (
        <Toast mensaje="Cambios guardados" onDismiss={() => setMostrarGuardado(false)} />
      )}

      {encuadrando && (
        <AjustarEncuadreFoto
          url={encuadrando.url}
          token={token}
          onAjustado={(nuevaUrl) => {
            setFotos((prev) => prev.map((u, idx) => (idx === encuadrando.index ? nuevaUrl : u)));
            setEncuadrando(null);
          }}
          onCerrar={() => setEncuadrando(null)}
        />
      )}

      {visorIndice >= 0 && (
        <VisorEmprendedores
          lista={listaVisible}
          indiceInicial={visorIndice}
          miId={sesion?.id}
          puedeInteractuar={puedeInteractuar}
          misReacciones={misReacciones}
          token={token}
          resenasIniciales={resenasIniciales}
          onReaccionar={reaccionar}
          onContactar={contactarEmprendedor}
          onCompartir={compartirEmprendedor}
          onCompartirAUsuario={setEmprendedorACompartir}
          onEditar={() => {
            setVisorId(null);
            setSubTab("afiche");
          }}
          onResenasCerradas={cargarDirectorio}
          onCerrar={() => {
            setVisorId(null);
            setResenasIniciales(null);
          }}
        />
      )}

      {emprendedorACompartir && (
        <SelectorCompartirEmprendedor
          emprendedor={emprendedorACompartir}
          propioId={sesion?.id}
          token={token}
          onCerrar={() => setEmprendedorACompartir(null)}
        />
      )}

      {emprendedorAEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="card flex w-full max-w-xs flex-col gap-3 p-5">
            <h2 className="text-sm font-semibold text-text-accent">Eliminar afiche</h2>
            <p className="text-xs text-text-secondary">
              ¿Seguro que quieres eliminar tu afiche de emprendedor? Esta acción no se puede deshacer.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={eliminandoFicha}
                onClick={confirmarEliminarFicha}
                className="rounded-app bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {eliminandoFicha ? "Eliminando..." : "Sí, eliminar"}
              </button>
              <button
                type="button"
                disabled={eliminandoFicha}
                onClick={() => setEmprendedorAEliminar(null)}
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
