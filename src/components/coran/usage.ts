"use client";

/**
 * Dans suivi-coran : compteur d'usage pour l'administration. Wird n'envoie rien : le temps passé sur le Coran
 * est compté sur l'appareil par le suivi quotidien (voir components/suivi/useChronoCoran). Gardé pour ne pas
 * toucher aux composants de lecture.
 */
export function noterUneFois(_quoi: "lecture" | "ecoute", _sourate: number): void {}
