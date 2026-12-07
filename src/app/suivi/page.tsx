import { Entete } from "@/components/Entete";
import { ARevoir } from "@/components/suivi/ARevoir";
import { Historique } from "@/components/suivi/Historique";
import { Objectifs } from "@/components/suivi/Objectifs";

export const metadata = { title: "Suivi" };

export default function PageSuivi() {
  return (
    <>
      <Entete titre="Mon suivi" sousTitre="Objectifs et régularité" />
      <main className="espace espace-etroit wird-pile">
        <Objectifs />
        <ARevoir />
        <Historique />
      </main>
    </>
  );
}
