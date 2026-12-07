"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { preload } from "react-dom";
import { LectureCoran } from "@/components/coran/LectureCoran";
import { NavigationCoran } from "@/components/coran/NavigationCoran";
import { SuiteCoran } from "@/components/coran/SuiteCoran";
import { chiffresArabes } from "@/domain/coran";
import { LIBELLE_LECTURE } from "@/domain/lectures";
import type { PageCoran } from "@/services/coran";

/**
 * La lecture du Coran : navigation, cartouche, texte, suite et sources.
 * `base` : adresse de la page ; `choixLecture` : changer de lecture (Hafs / Warsh).
 */
export function PageCoranComplete({
  p,
  base,
  choixLecture,
  reciterInitial = null,
  compteId,
}: {
  p: PageCoran;
  base: string;
  choixLecture: boolean;
  reciterInitial?: { du: number; au: number } | null;
  compteId?: string;
}) {
  const lienSourate = (lecture: string, sourate: number) => `${base}?lecture=${lecture}&sourate=${sourate}`;
  const lienPage = (lecture: string, page: number) => `${base}?lecture=${lecture}&vue=page&page=${page}`;
  const ici = (lecture: string) =>
    p.vue === "page" ? lienPage(lecture, p.page) : lienSourate(lecture, p.sourate);
  const bloc = p.blocs[0]!;
  const precedent =
    p.vue === "page"
      ? p.page > 1
        ? lienPage(p.lecture, p.page - 1)
        : null
      : p.sourate > 1
        ? lienSourate(p.lecture, p.sourate - 1)
        : null;
  const suivant =
    p.vue === "page"
      ? p.page < 604
        ? lienPage(p.lecture, p.page + 1)
        : null
      : p.sourate < 114
        ? lienSourate(p.lecture, p.sourate + 1)
        : null;

  // La police du Mushaf part avec la page (en tête du HTML) : le texte s'affiche tout de suite dans la bonne police.
  preload(p.lecture === "warsh" ? "/polices/warsh.10.woff2" : "/polices/hafs.18.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });

  return (
    <>
      <main className="espace espace-coran">
        <div className="wird-lecteur-haut">
          <Link href="/" className="wird-retour" aria-label="Retour à l’accueil">
            <ChevronLeft size={24} aria-hidden="true" />
          </Link>
          <span>
            {p.vue === "page" ? `Page ${p.page} · Juz ${p.juz}` : `${bloc.sourate}. ${bloc.nomLatin}`}
          </span>
        </div>
        <NavigationCoran
          base={base}
          lecture={p.lecture}
          vue={p.vue}
          sourate={p.sourate}
          page={p.page}
          juz={p.juz}
          sourates={p.sourates}
          debutsJuz={p.debutsJuz}
          precedent={precedent}
          suivant={suivant}
        />

        {p.vue === "sourate" ? (
          <header className={`coran-cartouche coran-${p.lecture}`}>
            <p lang="ar" dir="rtl">
              سورة {bloc.nomAr}
            </p>
            <span>
              {bloc.sourate}. {bloc.nomLatin} · {bloc.nbVersets} versets · {LIBELLE_LECTURE[p.lecture]} ·{" "}
              <Link href={lienPage(p.lecture, p.page)}>page {p.page}</Link>
            </span>
          </header>
        ) : null}

        <LectureCoran
          key={`${p.lecture}-${p.vue}-${p.vue === "page" ? p.page : p.sourate}-${p.passage?.du ?? ""}-${p.passage?.au ?? ""}`}
          lecture={p.lecture}
          vue={p.vue}
          blocs={p.blocs}
          lignes={p.lignes}
          passageInitial={p.passage}
          correspondance={p.correspondance}
          recitations={p.recitations}
          bibliothequeDisponible={p.bibliothequeDisponible}
          titre={p.vue === "page" ? `Page ${p.page}` : `${bloc.sourate}. ${bloc.nomLatin}`}
          liensLecture={choixLecture ? { hafs: ici("hafs"), warsh: ici("warsh") } : null}
          base={base}
          reciterInitial={reciterInitial}
          compteId={compteId}
          pagePrecedente={p.vue === "page" ? precedent : null}
          pageSuivante={p.vue === "page" ? suivant : null}
          piedDePage={
            p.vue === "page" ? (
              <footer className="coran-pied">
                <span>Juz {p.juz}</span>
                <span className="coran-numero-page" lang="ar">
                  {chiffresArabes(p.page)}
                </span>
                <span>Page {p.page}</span>
              </footer>
            ) : null
          }
        />

        {p.vue === "sourate" && !p.passage ? (
          <SuiteCoran lecture={p.lecture} sourate={bloc.sourate} base={base} />
        ) : null}

        <p className="coran-source">
          Texte : Complexe du Roi Fahd (KFGQPC). Tajwid : texte Tanzil.net, règles cpfair/quran-tajweed (CC BY
          4.0). Versets proches : Waqar144/Quran_Mutashabihat_Data (CC0). Récitations : EveryAyah et
          mp3quran.net ; repères mot par mot : quran-surah-reciter-audio. Lignes des pages : Mushaf de Médine
          (Quran.com, via zonetecde/mushaf-layout). Traduction et explication : QuranEnc.com.
        </p>
      </main>
    </>
  );
}
