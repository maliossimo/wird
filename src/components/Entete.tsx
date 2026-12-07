import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { LogoEtoile } from "./logo/LogoEtoile";

/** En-tête simple des écrans : logo ou retour, titre et sous-titre. */
export function Entete({ titre, sousTitre, retour }: { titre: string; sousTitre?: string; retour?: string }) {
  return (
    <header className="wird-entete">
      {retour ? (
        <Link href={retour} className="wird-retour" aria-label="Retour">
          <ChevronLeft size={24} aria-hidden="true" />
        </Link>
      ) : (
        <Link href="/" className="wird-logo" aria-label="Wird — accueil">
          <LogoEtoile />
        </Link>
      )}
      <div className="wird-entete-titres">
        <h1>{titre}</h1>
        {sousTitre ? <p>{sousTitre}</p> : null}
      </div>
    </header>
  );
}
