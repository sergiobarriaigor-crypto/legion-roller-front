"use client";

import { useCallback, useState, type SetStateAction } from "react";

// Lo último que se vio en cada pantalla, para mostrarlo al instante al volver a
// ella mientras se pide de nuevo al servidor. Vive solo en memoria: no se guarda
// en el teléfono y se pierde al cerrar la app. La clave lleva el token, así que
// otra cuenta nunca ve lo de la anterior.
const memoria = new Map<string, unknown>();

// Como useState, pero recuerda el valor entre visitas. El tercer dato dice si ya
// había algo recordado al entrar (para no mostrar "Cargando...").
export function useRecordado<T>(nombre: string, token: string | null, inicial: T) {
  const clave = `${nombre}|${token ?? ""}`;
  const [habia] = useState(() => memoria.has(clave));
  const [valor, setValor] = useState<T>(() =>
    memoria.has(clave) ? (memoria.get(clave) as T) : inicial,
  );

  const cambiar = useCallback(
    (nuevo: SetStateAction<T>) => {
      setValor((anterior) => {
        const siguiente =
          typeof nuevo === "function" ? (nuevo as (previo: T) => T)(anterior) : nuevo;
        memoria.set(clave, siguiente);
        return siguiente;
      });
    },
    [clave],
  );

  return [valor, cambiar, habia] as const;
}
