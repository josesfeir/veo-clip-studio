"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { ArrowDown, ArrowUp, Check, Clapperboard, ListVideo, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, cn, Empty, ErrorNote, Progress, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";
import { formatTime, probeVideo } from "@/lib/client/media";
import { exportCompilation } from "@/lib/client/render";
import { groupByPlayer } from "@/lib/client/revive";
import { uploadToBlob } from "@/lib/client/upload";
import { defaultEdit, FPS, outputFrames, outputSize, reviveTimeline } from "@/lib/edit";
import type { ClipDTO } from "@/lib/types";
import { ReviveComposition, type RevivePlay } from "@/remotion/ReviveComposition";

/** Une en un solo vídeo las jugadas de un jugador editadas con Revive Fútbol. */
export function CompilationBuilder() {
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [exporting, setExporting] = useState<{ progress: number; phase: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const playerRef = useRef<PlayerRef>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api<{ clips: ClipDTO[] }>("/api/clips")
      .then((r) => setClips(r.clips))
      .catch((e) => setError(e.message));
    return () => abortRef.current?.abort();
  }, []);

  const groups = useMemo(() => groupByPlayer(clips ?? []), [clips]);
  const group = groups.find((g) => g.key === groupKey) ?? groups[0];

  useEffect(() => {
    setOrder(group?.clips.map((c) => c.id) ?? []);
    setExcluded([]);
    setDone(null);
  }, [group]);

  const ordered = order.flatMap((id) => group?.clips.find((c) => c.id === id) ?? []);
  const included = ordered.filter((c) => !excluded.includes(c.id));
  const playsKey = included.map((c) => c.id).join();
  const plays = useMemo(
    () =>
      included.flatMap((c): RevivePlay[] =>
        c.edit ? [{ src: c.sourceUrl, edit: c.edit, sourceWidth: c.width ?? 1920, sourceHeight: c.height ?? 1080 }] : [],
      ),
    [playsKey, group], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const inputProps = useMemo(() => ({ plays, cards: true }), [plays]);

  function move(index: number, delta: number) {
    setOrder((ids) => {
      const next = [...ids];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  }

  async function runExport() {
    const r = plays[0]?.edit.revive;
    if (!r) return;
    setError(null);
    setDone(null);
    playerRef.current?.pause();
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting({ progress: 0, phase: "Renderizando el compilado" });
    try {
      const blob = await exportCompilation(plays, (p) => setExporting({ progress: p * 0.85, phase: "Renderizando el compilado" }), controller.signal);
      const local = URL.createObjectURL(blob);
      const info = await probeVideo(local).finally(() => URL.revokeObjectURL(local));
      const name = [r.playerName, `#${r.playerNumber}`, r.team].filter(Boolean).join(" ");
      const title = `${name} - Mejores jugadas`;
      const url = await uploadToBlob(blob, `${name}-compilado.mp4`, (p) =>
        setExporting({ progress: 0.85 + (p / 100) * 0.15, phase: "Guardando en el servidor" }),
      );
      const thumbnailUrl = info.thumbnail ? await uploadToBlob(info.thumbnail, "thumb.jpg").catch(() => undefined) : undefined;
      const { clip } = await api<{ clip: ClipDTO }>("/api/clips", {
        method: "POST",
        json: {
          title,
          sourceUrl: url,
          thumbnailUrl,
          durationSeconds: info.duration,
          width: info.width,
          height: info.height,
          matchId: included[0]?.matchId ?? undefined,
        },
      });
      // Ya está montado: entra directo a revisión, sin otra plantilla encima.
      await api(`/api/clips/${clip.id}`, {
        method: "PATCH",
        json: { processedUrl: url, edit: { ...defaultEdit(info.duration), template: "none", cropMode: "fit" } },
      });
      setDone(url);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "La exportación falló");
    } finally {
      setExporting(null);
      abortRef.current = null;
    }
  }

  if (!clips) return error ? <ErrorNote message={error} /> : <Spinner />;
  if (!group) {
    return (
      <Empty icon={<ListVideo className="size-8" />} title="Todavía no hay jugadas para compilar">
        Abre un clip, elige la plantilla <b>Revive Fútbol</b> y pon el número del jugador. Aquí aparecerán agrupados por número.
      </Empty>
    );
  }

  const size = plays[0] ? outputSize(plays[0].edit) : { width: 1920, height: 1080 };
  const portrait = size.height > size.width;
  const { frames } = reviveTimeline(
    plays.map((p) => p.edit),
    true,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {groups.map((g) => (
          <button
            key={g.key}
            disabled={!!exporting}
            onClick={() => setGroupKey(g.key)}
            aria-pressed={g.key === group.key}
            className={cn(
              "min-h-10 rounded-full border px-4 text-sm font-semibold transition disabled:opacity-50",
              g.key === group.key ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-white",
            )}
          >
            {g.label} ({g.clips.length})
          </button>
        ))}
      </div>
      <ErrorNote message={error} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="flex items-center justify-center self-start bg-black p-2 md:p-4">
          {plays.length > 0 ? (
            <div className={portrait ? "h-[60dvh]" : "w-full"} style={{ aspectRatio: `${size.width} / ${size.height}` }}>
              <Player
                key={group.key}
                ref={playerRef}
                component={ReviveComposition}
                inputProps={inputProps}
                durationInFrames={frames}
                initialFrame={FPS * 2} // en el 0 la carátula aún está fundiendo desde negro
                fps={FPS}
                compositionWidth={size.width}
                compositionHeight={size.height}
                style={{ width: "100%", height: "100%", borderRadius: 12, overflow: "hidden" }}
                controls
                clickToPlay
                acknowledgeRemotionLicense
              />
            </div>
          ) : (
            <p className="py-16 text-sm text-muted">Marca al menos una jugada.</p>
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            {plays.length} {plays.length === 1 ? "jugada" : "jugadas"} · {formatTime(frames / FPS)} con carátula y cierre
          </p>
          <ul className="flex flex-col gap-2">
            {ordered.map((c, i) => {
              const r = c.edit?.revive;
              const on = !excluded.includes(c.id);
              return (
                <li key={c.id} className={cn("flex items-center gap-2 rounded-xl border border-line bg-bg p-2", !on && "opacity-50")}>
                  <input
                    type="checkbox"
                    aria-label={`Incluir ${c.title}`}
                    className="size-5 shrink-0 accent-[var(--color-accent)]"
                    checked={on}
                    disabled={!!exporting}
                    onChange={() => setExcluded((ids) => (on ? [...ids, c.id] : ids.filter((id) => id !== c.id)))}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r?.play || "Jugada"}
                      {r?.minute && ` · ${r.minute}'`}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {c.edit && formatTime(outputFrames({ ...c.edit, revive: r && { ...r, cards: false } }) / FPS)}
                      {r?.replay && " con repetición"} · {c.title}
                    </p>
                  </div>
                  <Button variant="ghost" className="px-2" aria-label="Subir" disabled={i === 0 || !!exporting} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button variant="ghost" className="px-2" aria-label="Bajar" disabled={i === ordered.length - 1 || !!exporting} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Button>
                  <Link href={`/clips/${c.id}`} aria-label={`Editar ${c.title}`} className="rounded-lg p-2 text-muted hover:bg-panel-2">
                    <Pencil className="size-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">La carátula, los colores y el formato salen de la primera jugada.</p>
          <Button variant="primary" onClick={runExport} disabled={!!exporting || plays.length === 0}>
            <Clapperboard className="size-4" /> Exportar compilado
          </Button>
          {exporting && (
            <div className="space-y-2">
              <Progress value={exporting.progress} label={exporting.phase} />
              <Button variant="ghost" onClick={() => abortRef.current?.abort()}>
                Cancelar
              </Button>
              <p className="text-xs text-muted">Mantén esta pestaña visible: en segundo plano el render es más lento.</p>
            </div>
          )}
          {done && (
            <div className="space-y-3 rounded-xl border border-line bg-bg p-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <Check className="size-4" /> Compilado listo para revisar
              </p>
              <video src={done} controls playsInline className="max-h-80 w-full rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <a href={done} download target="_blank" rel="noreferrer">
                  <Button className="w-full">Descargar</Button>
                </a>
                <Link href="/review">
                  <Button variant="primary" className="w-full">
                    Revisar
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
