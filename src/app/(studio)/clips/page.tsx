"use client";

import { Film, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ClipCard } from "@/components/ClipCard";
import { Button, cn, Empty, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { ClipDTO } from "@/lib/types";

const FILTERS = [
  { value: "", label: "Todos" },
  { value: "imported", label: "Por editar" },
  { value: "processed", label: "Exportados" },
  { value: "approved", label: "Aprobados" },
  { value: "published", label: "Publicados" },
  { value: "rejected", label: "Rechazados" },
];

export default function ClipsPage() {
  const [status, setStatus] = useState("");
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setClips(null);
    api<{ clips: ClipDTO[] }>(`/api/clips${status ? `?status=${status}` : ""}`)
      .then((r) => setClips(r.clips))
      .catch((e) => setError(e.message));
  }, [status]);

  return (
    <>
      <PageHeader
        title="Clips"
        subtitle="Toca un clip para abrirlo en el editor."
        actions={
          <Link href="/import">
            <Button variant="primary">
              <Upload className="size-4" /> Importar
            </Button>
          </Link>
        }
      />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatus(f.value)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              status === f.value ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-white",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <ErrorNote message={error} />
      {!clips && !error && <Spinner />}
      {clips?.length === 0 && <Empty icon={<Film className="size-8" />} title="No hay clips con este filtro" />}
      {clips && clips.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {clips.map((c) => (
            <ClipCard key={c.id} clip={c} />
          ))}
        </div>
      )}
    </>
  );
}
