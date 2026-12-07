import { Suspense } from "react";
import { LecteurCoran } from "@/components/coran/LecteurCoran";

export const metadata = { title: "Lire" };

export default function PageLire() {
  return (
    <Suspense fallback={null}>
      <LecteurCoran />
    </Suspense>
  );
}
