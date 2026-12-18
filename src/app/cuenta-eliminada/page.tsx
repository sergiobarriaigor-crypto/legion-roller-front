import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Cuenta eliminada — Legión Roller",
  robots: { index: false },
};

// Pantalla final tras eliminar la cuenta: ya no hay sesión, por eso está fuera de la app.
export default function CuentaEliminadaPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-bold text-text-primary">Tu cuenta fue eliminada</h1>
      <p className="text-sm leading-relaxed text-text-secondary">
        Borramos tus datos personales y cerramos tu sesión. Gracias por haber sido parte de Legión Roller.
      </p>
      <Link href="/bienvenida" className="btn-hero rounded-app px-6 py-3 text-sm">
        Volver al inicio
      </Link>
    </div>
  );
}
