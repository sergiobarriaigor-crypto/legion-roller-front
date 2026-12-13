import {
  IconDots,
  IconHeartbeat,
  IconHome,
  IconMusic,
  IconRun,
  IconSchool,
  IconScissors,
  IconShoppingBag,
  IconTool,
  IconToolsKitchen2,
} from "@tabler/icons-react";

// Categorías fijas del directorio de Impulsa (la misma lista de claves existe
// en backend/src/emprendedores/categorias.ts). El texto libre que escribe la
// persona ("Pastelería", "Danza árabe") se guarda aparte en `rubro` y solo se
// muestra en la tarjeta; los filtros salen siempre de esta lista.
export const CATEGORIAS_EMPRENDEDOR = [
  { clave: "comida", nombre: "Comida y bebida", icono: IconToolsKitchen2 },
  { clave: "tienda", nombre: "Tienda y ropa", icono: IconShoppingBag },
  { clave: "deporte", nombre: "Deporte y patinaje", icono: IconRun },
  { clave: "baile-arte", nombre: "Baile y arte", icono: IconMusic },
  { clave: "salud", nombre: "Salud y bienestar", icono: IconHeartbeat },
  { clave: "belleza", nombre: "Belleza", icono: IconScissors },
  { clave: "servicios", nombre: "Servicios", icono: IconTool },
  { clave: "educacion", nombre: "Educación", icono: IconSchool },
  { clave: "hogar", nombre: "Hogar y construcción", icono: IconHome },
  { clave: "otros", nombre: "Otros", icono: IconDots },
] as const;

export type ClaveCategoria = (typeof CATEGORIAS_EMPRENDEDOR)[number]["clave"];

// Las fichas creadas antes de que existieran las categorías vienen sin una:
// se tratan como "otros" hasta que su dueño elija.
export function categoriaDe(clave: string | null | undefined) {
  return (
    CATEGORIAS_EMPRENDEDOR.find((c) => c.clave === clave) ??
    CATEGORIAS_EMPRENDEDOR[CATEGORIAS_EMPRENDEDOR.length - 1]
  );
}