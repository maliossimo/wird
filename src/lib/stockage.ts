/**
 * Stockage sur l'appareil (localStorage), sans jamais faire planter l'appli : navigation privée,
 * stockage plein ou refusé → la valeur de repli, et l'écriture est ignorée.
 */
export function lireJson(cle: string): unknown {
  try {
    const brut = localStorage.getItem(cle);
    return brut === null ? null : (JSON.parse(brut) as unknown);
  } catch {
    return null;
  }
}

export function ecrireJson(cle: string, valeur: unknown): boolean {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
    return true;
  } catch {
    return false;
  }
}

export function effacer(cle: string): void {
  try {
    localStorage.removeItem(cle);
  } catch {
    // rien à faire
  }
}

/** Prévient les autres onglets et composants qu'une clé a changé. */
export function signalerChangement(cle: string): void {
  try {
    window.dispatchEvent(new CustomEvent("wird-stockage", { detail: cle }));
  } catch {
    // hors navigateur
  }
}

/** Identifiant unique (navigateurs récents, applis), avec un repli pour les vieux WebView. */
export function nouvelId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    const h = (n: number) =>
      Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    return `${h(8)}-${h(4)}-4${h(3)}-${"89ab"[Math.floor(Math.random() * 4)]}${h(3)}-${h(12)}`;
  }
}
