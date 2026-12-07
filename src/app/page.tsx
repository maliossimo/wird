import { Entete } from "@/components/Entete";
import { Aujourdhui } from "@/components/suivi/Aujourdhui";

export default function PageAccueil() {
  return (
    <>
      <Entete titre="Wird" sousTitre="Ton Coran, chaque jour" />
      <main className="espace espace-etroit">
        <Aujourdhui />
      </main>
    </>
  );
}
