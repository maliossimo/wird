import { AudioWaveform, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Entete } from "@/components/Entete";
import { ARevoir } from "@/components/suivi/ARevoir";
import { ChoixPassage } from "@/components/suivi/ChoixPassage";
import { moteurDisponible } from "@/lib/env";

export const metadata = { title: "Réciter" };

export default function PageReciter() {
  return (
    <>
      <Entete titre="Réciter" sousTitre="De mémoire, suivi mot à mot" />
      <main className="espace espace-etroit wird-pile">
        <Link href="/reciter/libre/" className="wird-carte wird-carte-lien">
          <AudioWaveform size={28} aria-hidden="true" />
          <span>
            <b>Réciter librement</b>
            <small>Commence où tu veux : l’appli retrouve le passage à ta voix, sans rien envoyer.</small>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        {moteurDisponible() ? <ChoixPassage /> : null}
        {moteurDisponible() ? null : (
          <p className="wird-note">
            La vérification du tajwid n’est pas activée sur cette version : « Réciter librement » retrouve le
            passage et l’ouvre à la lecture.
          </p>
        )}
        <ARevoir />
      </main>
    </>
  );
}
