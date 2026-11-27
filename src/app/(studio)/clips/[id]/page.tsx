"use client";

import dynamic from "next/dynamic";
import { use, useEffect, useState } from "react";
import { ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { ClipDTO } from "@/lib/types";

// Remotion Player, WebCodecs y ffmpeg.wasm solo existen en el navegador.
const Editor = dynamic(() => import("@/components/editor/Editor").then((m) => m.Editor), {
  ssr: false,
  loading: () => <Spinner />,
});

export default function ClipEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [clip, setClip] = useState<ClipDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ clip: ClipDTO }>(`/api/clips/${id}`)
      .then((r) => setClip(r.clip))
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <ErrorNote message={error} />;
  if (!clip) return <Spinner />;
  return <Editor initial={clip} />;
}
