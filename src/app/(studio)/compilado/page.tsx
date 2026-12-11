"use client";

import dynamic from "next/dynamic";
import { PageHeader, Spinner } from "@/components/ui";

// Remotion Player y WebCodecs solo existen en el navegador.
const CompilationBuilder = dynamic(() => import("@/components/editor/CompilationBuilder").then((m) => m.CompilationBuilder), {
  ssr: false,
  loading: () => <Spinner />,
});

export default function CompilationPage() {
  return (
    <>
      <PageHeader title="Compilado" subtitle="Las mejores jugadas de cada jugador en un solo vídeo, con el estilo Revive Fútbol." />
      <CompilationBuilder />
    </>
  );
}
