"use client";

import { couperEnLignes } from "@/domain/recital";

export interface DonneesCarte {
  /** Texte arabe du verset (déjà dans la lecture voulue). */
  arabe: string;
  /** Traduction française (sans renvois de note), ou null. */
  traduction: string | null;
  /** « Sourate Al-Baqara · verset 255 ». */
  titre: string;
  /** Nom arabe de la sourate. */
  nomArabe: string;
  lecture: "hafs" | "warsh";
  /** « Muhammad Hamidullah · Centre Tafsir… », ou null. */
  source: string | null;
}

const LARGEUR = 1080;
const MARGE = 90;

/** Coupe un texte courant en lignes d'au plus `max` pixels avec la police courante du contexte. */
function lignesDeTexte(ctx: CanvasRenderingContext2D, texte: string, max: number): string[] {
  const mots = texte.split(/\s+/).filter(Boolean);
  const largeurs = mots.map((m) => ctx.measureText(m).width);
  const espace = ctx.measureText(" ").width;
  return couperEnLignes(largeurs, max, espace).map((l) => l.map((i) => mots[i]).join(" "));
}

/**
 * Dessine la carte d'un verset (texte arabe, traduction, sourate) et la rend en image PNG.
 * La police du Coran est chargée avant le dessin, sinon le texte sortirait dans une police de secours.
 */
export async function carteVerset(d: DonneesCarte): Promise<Blob> {
  const police = d.lecture === "warsh" ? "KFGQPC Warsh" : "KFGQPC Hafs";
  await Promise.all([
    document.fonts.load(`64px "${police}"`, d.arabe),
    document.fonts.load('40px "KFGQPC Hafs"', d.nomArabe),
  ]).catch(() => undefined);

  const canevas = document.createElement("canvas");
  canevas.width = LARGEUR;
  const ctx = canevas.getContext("2d");
  if (!ctx) throw new Error("Image impossible à créer.");

  // Mesure d'abord (la hauteur dépend du texte), dessine ensuite.
  const utile = LARGEUR - 2 * MARGE;
  ctx.direction = "rtl";
  let taille = 72;
  let arabe: string[] = [];
  for (; taille >= 38; taille -= 4) {
    ctx.font = `${taille}px "${police}", serif`;
    arabe = lignesDeTexte(ctx, d.arabe, utile);
    if (arabe.length <= 9) break;
  }
  const interligneArabe = Math.round(taille * 1.85);
  ctx.direction = "ltr";
  ctx.font = '36px Georgia, "Times New Roman", serif';
  const traduction = d.traduction ? lignesDeTexte(ctx, d.traduction, utile) : [];
  const interligneTexte = 52;

  const hauteur =
    MARGE +
    150 +
    arabe.length * interligneArabe +
    (traduction.length ? 70 + traduction.length * interligneTexte : 0) +
    190;
  canevas.height = Math.max(hauteur, 760);

  const fond = ctx.createLinearGradient(0, 0, 0, canevas.height);
  fond.addColorStop(0, "#143a2e");
  fond.addColorStop(1, "#09120f");
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, LARGEUR, canevas.height);
  ctx.strokeStyle = "rgba(226, 190, 110, 0.55)";
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, LARGEUR - 72, canevas.height - 72);

  ctx.textAlign = "center";
  let y = MARGE + 50;
  ctx.fillStyle = "#e2be6e";
  ctx.direction = "rtl";
  ctx.font = '46px "KFGQPC Hafs", serif';
  ctx.fillText(`سورة ${d.nomArabe}`, LARGEUR / 2, y);

  ctx.fillStyle = "#f1ead6";
  ctx.font = `${taille}px "${police}", serif`;
  y += 100;
  for (const ligne of arabe) {
    ctx.fillText(ligne, LARGEUR / 2, y);
    y += interligneArabe;
  }

  ctx.direction = "ltr";
  if (traduction.length) {
    y += 10;
    ctx.fillStyle = "rgba(226, 190, 110, 0.6)";
    ctx.fillRect(LARGEUR / 2 - 60, y - 24, 120, 3);
    y += 36;
    ctx.fillStyle = "#d9d3c0";
    ctx.font = '36px Georgia, "Times New Roman", serif';
    for (const ligne of traduction) {
      ctx.fillText(ligne, LARGEUR / 2, y);
      y += interligneTexte;
    }
  }

  y = canevas.height - 130;
  ctx.fillStyle = "#e2be6e";
  ctx.font = '600 32px system-ui, "Segoe UI", sans-serif';
  ctx.fillText(d.titre, LARGEUR / 2, y);
  ctx.fillStyle = "rgba(241, 234, 214, 0.55)";
  ctx.font = '24px system-ui, "Segoe UI", sans-serif';
  if (d.source) ctx.fillText(`Traduction : ${d.source}`, LARGEUR / 2, y + 40);
  ctx.fillText("Suivi cours Coran", LARGEUR / 2, y + (d.source ? 76 : 40));

  return new Promise((resolve, reject) =>
    canevas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image impossible à créer."))), "image/png"),
  );
}

/** Partage la carte (feuille de partage du téléphone), ou la télécharge si le partage n'est pas possible. */
export async function partagerCarte(blob: Blob, nom: string): Promise<"partage" | "telecharge" | "annule"> {
  const fichier = new File([blob], `${nom}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: nom });
      return "partage";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "annule";
    }
  }
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(blob);
  lien.download = `${nom}.png`;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 10_000);
  return "telecharge";
}
