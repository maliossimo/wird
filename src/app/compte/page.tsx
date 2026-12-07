import { Compte } from "@/components/Compte";
import { Entete } from "@/components/Entete";

export const metadata = { title: "Compte" };

export default function PageCompte() {
  return (
    <>
      <Entete titre="Compte" sousTitre="Facultatif : tout marche sans" />
      <main className="espace espace-etroit">
        <Compte />
      </main>
    </>
  );
}
