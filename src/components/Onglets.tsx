"use client";

import { BarChart3, BookOpen, Home, Mic, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ONGLETS = [
  { href: "/", libelle: "Aujourd’hui", Icone: Home },
  { href: "/lire/", libelle: "Lire", Icone: BookOpen },
  { href: "/reciter/", libelle: "Réciter", Icone: Mic },
  { href: "/suivi/", libelle: "Suivi", Icone: BarChart3 },
  { href: "/compte/", libelle: "Compte", Icone: UserRound },
] as const;

/** Barre d'onglets du bas (masquée pendant la lecture : le lecteur a ses propres commandes). */
export function Onglets() {
  const chemin = usePathname() ?? "/";
  const normal = chemin.endsWith("/") ? chemin : `${chemin}/`;
  if (normal.startsWith("/lire/") || normal.startsWith("/confidentialite/")) return null;
  return (
    <nav className="wird-onglets" aria-label="Navigation principale">
      {ONGLETS.map(({ href, libelle, Icone }) => {
        const actif = href === "/" ? normal === "/" : normal.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={actif ? "page" : undefined} className="wird-onglet">
            <Icone size={22} aria-hidden="true" />
            <span>{libelle}</span>
          </Link>
        );
      })}
    </nav>
  );
}
