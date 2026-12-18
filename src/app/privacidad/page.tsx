import type { Metadata } from "next";
import { BotonVolver } from "@/components/Legal/BotonVolver";
import { ContenidoPrivacidad } from "@/components/Legal/ContenidoPrivacidad";

export const metadata: Metadata = {
  title: "Política de Privacidad — Legión Roller",
  description:
    "Política de privacidad de la app Legión Roller: qué datos recopilamos, para qué los usamos y cómo los protegemos.",
};

const ULTIMA_ACTUALIZACION = "18 de diciembre de 2026";

export default function PoliticaPrivacidadPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-10">
      <div className="flex flex-col gap-2">
        <BotonVolver />
        <h1 className="text-xl font-bold text-text-primary">Política de Privacidad</h1>
        <p className="text-xs text-text-muted">
          Legión Roller — Última actualización: {ULTIMA_ACTUALIZACION}
        </p>
      </div>

      <ContenidoPrivacidad />
    </div>
  );
}