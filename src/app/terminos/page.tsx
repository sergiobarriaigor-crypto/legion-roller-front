import type { Metadata } from "next";
import { BotonVolver } from "@/components/Legal/BotonVolver";
import { ACTUALIZACION_TERMINOS, ContenidoTerminos } from "@/components/Legal/ContenidoTerminos";

export const metadata: Metadata = {
  title: "Términos y normas de convivencia — Legión Roller",
  description:
    "Términos de uso y normas de convivencia de la app Legión Roller: qué se puede y qué no publicar, moderación y seguridad al patinar.",
};

export default function TerminosPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-10">
      <div className="flex flex-col gap-2">
        <BotonVolver />
        <h1 className="text-xl font-bold text-text-primary">Términos y normas de convivencia</h1>
        <p className="text-xs text-text-muted">
          Legión Roller — Última actualización: {ACTUALIZACION_TERMINOS}
        </p>
      </div>

      <ContenidoTerminos />
    </div>
  );
}