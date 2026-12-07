/** Anneau de progression (0 à 1), avec son contenu au centre. */
export function Anneau({
  progression,
  taille = 168,
  children,
  libelle,
}: {
  progression: number;
  taille?: number;
  children?: React.ReactNode;
  libelle: string;
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progression));
  return (
    <div className="wird-anneau" style={{ width: taille, height: taille }} role="img" aria-label={libelle}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="wird-anneau-fond" />
        {p > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={r}
            className={`wird-anneau-valeur${p >= 1 ? " fait" : ""}`}
            strokeDasharray={`${c * p} ${c}`}
            transform="rotate(-90 50 50)"
          />
        ) : null}
      </svg>
      <div className="wird-anneau-centre">{children}</div>
    </div>
  );
}
