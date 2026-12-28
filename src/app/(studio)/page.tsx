"use client";

import { ArrowRight, CheckCircle2, Film, Scissors, Send, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ClipCard } from "@/components/ClipCard";
import { Card, Empty, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { ClipDTO } from "@/lib/types";

const STEPS = [
  { href: "/import", icon: Upload, title: "1. Importa", text: "Sube archivos o trae clips desde Veo (Playwright)." },
  { href: "/clips", icon: Scissors, title: "2. Edita", text: "Recorta y encuadra en 9:16 con Remotion y FFmpeg." },
  { href: "/review", icon: CheckCircle2, title: "3. Revisa", text: "Aprueba o rechaza cada exportación." },
  { href: "/publish", icon: Send, title: "4. Publica", text: "Directo a TikTok, Instagram, Facebook y YouTube." },
];

export default function Dashboard() {
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ clips: ClipDTO[] }>("/api/clips")
      .then((r) => setClips(r.clips))
      .catch((e) => setError(e.message));
  }, []);

  const count = (s: string) => clips?.filter((c) => c.status === s).length ?? 0;
  const stats = [
    { label: "Por editar", value: count("imported") },
    { label: "Por revisar", value: count("processed") },
    { label: "Listos", value: count("approved") },
    { label: "Publicados", value: count("published") },
  ];

  return (
    <>
      <PageHeader title="Inicio" subtitle="Del partido en Veo a tus redes, en cuatro pasos." />
      <ErrorNote message={error} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{s.label}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{clips ? s.value : "–"}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="hover-lift rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/50">
            <Icon className="size-5 text-accent" />
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Clips recientes</h2>
        <Link href="/clips" className="flex items-center gap-1 text-sm text-accent">
          Ver todos <ArrowRight className="size-4" />
        </Link>
      </div>
      {!clips && !error && <Spinner />}
      {clips && clips.length === 0 && (
        <Empty icon={<Film className="size-8" />} title="Todavía no hay clips">
          <Link href="/import" className="text-accent">
            Importa el primero
          </Link>
        </Empty>
      )}
      {clips && clips.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {clips.slice(0, 10).map((c) => (
            <ClipCard key={c.id} clip={c} />
          ))}
        </div>
      )}
    </>
  );
}
