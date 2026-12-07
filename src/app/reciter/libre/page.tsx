import { Entete } from "@/components/Entete";
import { RecitationLibre } from "@/components/coran/RecitationLibre";
import { listerSourates } from "@/services/coran";

export const metadata = { title: "Réciter librement" };

/** Réciter sans choisir de sourate : l'appareil retrouve d'où l'on récite, d'après la voix (Hafs). */
export default function PageRecitationLibre() {
  const noms = Object.fromEntries(listerSourates("hafs").map((s) => [s.numero, s.nomLatin]));
  return (
    <>
      <Entete titre="Réciter librement" sousTitre="Récite, je retrouve le passage" retour="/reciter/" />
      <main className="espace espace-etroit">
        <RecitationLibre nomsSourates={noms} />
      </main>
    </>
  );
}
