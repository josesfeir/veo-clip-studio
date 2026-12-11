"use client";

import { Check, CheckCircle2, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Card, cn, Empty, ErrorNote, PageHeader, Spinner, Textarea } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { ClipDTO } from "@/lib/types";

function ReviewItem({ clip, onDone }: { clip: ClipDTO; onDone: (id: string) => void }) {
  const [notes, setNotes] = useState(clip.reviewNotes ?? "");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [landscape, setLandscape] = useState(false);

  async function review(action: "approve" | "reject") {
    setBusy(action);
    setError(null);
    try {
      await api(`/api/clips/${clip.id}/review`, { method: "POST", json: { action, notes: notes || undefined } });
      onDone(clip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-4 sm:flex-row">
      <video
        src={clip.processedUrl ?? undefined}
        poster={clip.thumbnailUrl ?? undefined}
        controls
        playsInline
        preload="metadata"
        className={cn(
          "mx-auto w-full rounded-xl bg-black object-contain sm:mx-0",
          landscape ? "aspect-video sm:w-72" : "aspect-[9/16] max-w-[260px] sm:w-48",
        )}
        onLoadedMetadata={(e) => setLandscape(e.currentTarget.videoWidth > e.currentTarget.videoHeight)}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <p className="font-semibold">{clip.title}</p>
          <p className="text-xs text-muted">Exportado el {new Date(clip.updatedAt).toLocaleString("es")}</p>
        </div>
        <Textarea placeholder="Notas de revisión (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <ErrorNote message={error} />
        <div className="mt-auto grid grid-cols-3 gap-2">
          <Link href={`/clips/${clip.id}`}>
            <Button className="w-full">
              <Pencil className="size-4" /> <span className="hidden sm:inline">Editar</span>
            </Button>
          </Link>
          <Button variant="danger" onClick={() => review("reject")} loading={busy === "reject"} disabled={!!busy}>
            <X className="size-4" /> Rechazar
          </Button>
          <Button variant="primary" onClick={() => review("approve")} loading={busy === "approve"} disabled={!!busy}>
            <Check className="size-4" /> Aprobar
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function ReviewPage() {
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ clips: ClipDTO[] }>("/api/clips?status=processed")
      .then((r) => setClips(r.clips))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <PageHeader title="Revisar" subtitle="Ningún clip se publica sin tu aprobación." />
      <ErrorNote message={error} />
      {!clips && !error && <Spinner />}
      {clips?.length === 0 && (
        <Empty icon={<CheckCircle2 className="size-8" />} title="Nada pendiente de revisión">
          Exporta un clip en el editor y aparecerá aquí.
        </Empty>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {clips?.map((c) => (
          <ReviewItem key={c.id} clip={c} onDone={(id) => setClips((cs) => cs?.filter((x) => x.id !== id) ?? null)} />
        ))}
      </div>
    </>
  );
}
