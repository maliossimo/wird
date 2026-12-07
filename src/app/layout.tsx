import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Onglets } from "@/components/Onglets";
import { ChronoCoran } from "@/components/suivi/ChronoCoran";
import { Demarrage } from "@/components/Demarrage";
import "./coran.css";
import "./wird.css";

// Polices intégrées (paquets Fontsource) : rien n'est demandé à Google, tout marche hors ligne.
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-texte",
  display: "swap",
});
const amiri = localFont({
  src: "../../node_modules/@fontsource/amiri/files/amiri-arabic-700-normal.woff2",
  weight: "700",
  variable: "--font-arabe",
  display: "swap",
});
const fraunces = localFont({
  src: "../../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-titre",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Wird — Coran au quotidien", template: "%s · Wird" },
  description:
    "Lire le Coran avec le tajwid en couleurs, réciter et être suivi mot à mot, retrouver les versets proches, et tenir son wird chaque jour.",
  applicationName: "Wird",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Wird", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F4EE" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1613" },
  ],
  colorScheme: "light dark",
};

export default function RacineLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${inter.variable} ${amiri.variable} ${fraunces.variable}`}
      suppressHydrationWarning
    >
      <body>
        {children}
        <Onglets />
        <ChronoCoran />
        <Demarrage />
      </body>
    </html>
  );
}
