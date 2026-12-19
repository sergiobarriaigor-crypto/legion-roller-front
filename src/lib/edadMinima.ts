// Edad mínima para usar Legión Roller: la misma que se declaró en Google Play,
// la que dicen la política de privacidad y los términos, y la que exige el
// servidor al registrarse (backend/src/auth/edad-minima.ts). Si cambia, hay que
// cambiarla en los cuatro lados.
export const EDAD_MINIMA = 16;

export const MENSAJE_EDAD_MINIMA = `Debes tener al menos ${EDAD_MINIMA} años para usar Legión Roller.`;

// `iso` es "AAAA-MM-DD". Cumple si ya cumplió la edad mínima (el mismo día del
// cumpleaños ya cuenta). Se compara como texto para no depender de zonas
// horarias; "hoy" es la fecha de Chile, igual que en el servidor.
export function cumpleEdadMinima(iso: string, ahora: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const hoy = ahora.toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  const limite = `${Number(hoy.slice(0, 4)) - EDAD_MINIMA}${hoy.slice(4)}`;
  return iso <= limite;
}
