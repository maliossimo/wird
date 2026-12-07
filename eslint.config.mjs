import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

/*
 * Couches (CLAUDE.md) : app/components → services → repositories → lib.
 * Le domaine est pur et importable partout ; donnees ne contient que des données figées.
 * Chaque bloc donne la liste complète des imports interdits de sa couche.
 */
const SUPABASE = {
  group: ["@supabase/*"],
  message: "Supabase uniquement dans src/lib/supabase.ts et src/repositories.",
};
const DEPOTS = {
  group: ["@/repositories/*"],
  message: "L'interface passe par src/services, jamais par les dépôts.",
};
const INTERFACE = ["@/app/*", "@/components/*", "react", "react-dom", "next", "next/*"];

// Chaque motif devient un objet { group } : ESLint refuse un mélange de chaînes et d'objets.
const interdire = (motifs) => ({
  "no-restricted-imports": [
    "error",
    {
      patterns: motifs.map((m) =>
        typeof m === "string" ? { group: [m], message: `Import interdit dans cette couche : ${m}.` } : m,
      ),
    },
  ],
});

const config = [
  {
    ignores: [
      ".next/**",
      "out/**",
      "node_modules/**",
      "supabase/**",
      "android/**",
      "ios/**",
      "moteur/**",
      "next-env.d.ts",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript", "prettier"),
  { files: ["src/app/**", "src/components/**"], rules: interdire([SUPABASE, DEPOTS]) },
  { files: ["src/services/**"], rules: interdire([SUPABASE, ...INTERFACE]) },
  { files: ["src/repositories/**"], rules: interdire([...INTERFACE, "@/services/*"]) },
  {
    files: ["src/lib/**"],
    ignores: ["src/lib/supabase.ts"],
    rules: interdire([SUPABASE, ...INTERFACE, "@/services/*", "@/repositories/*"]),
  },
  { files: ["src/lib/supabase.ts"], rules: interdire([...INTERFACE, "@/services/*", "@/repositories/*"]) },
  {
    // Le domaine reste pur : ni framework, ni stockage, ni réseau.
    files: ["src/domain/**", "src/donnees/**"],
    rules: {
      ...interdire([SUPABASE, ...INTERFACE, "@/lib/*", "@/repositories/*", "@/services/*"]),
      "no-restricted-globals": [
        "error",
        "fetch",
        "localStorage",
        "sessionStorage",
        "indexedDB",
        "window",
        "document",
      ],
    },
  },
];

export default config;
