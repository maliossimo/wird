import { Entete } from "@/components/Entete";

export const metadata = { title: "Confidentialité" };

/** Politique de confidentialité (exigée par Google Play et l'App Store). */
export default function PageConfidentialite() {
  return (
    <>
      <Entete titre="Confidentialité" retour="/compte/" />
      <main className="espace espace-etroit wird-texte">
        <p>
          Wird s’utilise <b>sans compte</b>. Ton suivi (temps de lecture, récitations, objectifs) est gardé
          sur ton appareil.
        </p>
        <h2>Micro</h2>
        <p>
          Le micro ne sert qu’aux modes « Réciter ». Pour « Réciter librement » et le suivi mot à mot, ta voix
          est analysée <b>sur ton appareil</b> et n’est envoyée nulle part. Pour vérifier le tajwid d’un
          passage, les morceaux de récitation sont envoyés à notre moteur d’analyse, analysés en mémoire puis
          oubliés : aucun enregistrement n’est gardé, ni par nous ni par un tiers.
        </p>
        <h2>Compte (facultatif)</h2>
        <p>
          Si tu crées un compte, nous gardons ton adresse e-mail et ton suivi (dates, passages récités,
          scores, mots à revoir, temps passé, objectifs) pour les retrouver sur tes autres appareils, chez
          notre hébergeur Supabase (Union européenne). Jamais d’enregistrement de ta voix. Tu peux supprimer
          ton compte à tout moment depuis l’écran « Compte » : tout est alors effacé.
        </p>
        <h2>Services tiers</h2>
        <p>
          Les récitations à écouter sont lues directement depuis EveryAyah et mp3quran.net ; la traduction et
          l’explication depuis QuranEnc.com. Ces sites voient donc ton adresse IP quand tu les utilises.
          Aucune publicité, aucun traceur, aucune revente de données.
        </p>
      </main>
    </>
  );
}
