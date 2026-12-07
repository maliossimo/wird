"use client";

import type { Lecture } from "@/domain/lectures";
import { lireLecture } from "@/domain/lectures";

/** Lecture préférée (Hafs ou Warsh), gardée sur l'appareil. */
const CLE = "wird:lecture";

export function lecturePreferee(): Lecture {
  try {
    return lireLecture(localStorage.getItem(CLE));
  } catch {
    return "hafs";
  }
}

export function choisirLecture(l: Lecture): void {
  try {
    localStorage.setItem(CLE, l);
  } catch {
    // sans stockage : vaut pour cette visite
  }
}
