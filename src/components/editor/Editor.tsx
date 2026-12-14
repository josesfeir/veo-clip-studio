"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { ArrowLeft, Check, Clapperboard, Download, Sparkles, Trash2, Wand2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { RevivePanel } from "@/components/editor/RevivePanel";
import { Segmented, Toggle } from "@/components/editor/Segmented";
import { Timeline } from "@/components/editor/Timeline";
import { Button, Card, cn, ErrorNote, Field, Input, Progress, StatusBadge } from "@/components/ui";
import { exportWithFFmpeg } from "@/lib/client/ffmpeg";
import { api } from "@/lib/client/http";
import { filmstrip, probeVideo } from "@/lib/client/media";
import { exportWithRemotion } from "@/lib/client/render";
import { startRevive } from "@/lib/client/revive";
import { uploadToBlob } from "@/lib/client/upload";
import {
  ballAt,
  CROP_LABELS,
  CROP_MODES,
  defaultEdit,
  FPS,
  outputFrames,
  outputSize,
  MAX_ZOOM,
  setKeyframe,
  sourceTimeAt,
  zoomAt,
  TEMPLATE_LABELS,
  TEMPLATES,
  type EditState,
  type Template,
} from "@/lib/edit";
import type { ClipDTO } from "@/lib/types";
import { ClipComposition } from "@/remotion/ClipComposition";
import { videoBox } from "@/remotion/framing";

const SPEEDS = [0.5, 0.75, 1, 1.5];
const ACCENTS = ["#22d3ee", "#facc15", "#4ade80", "#f472b6", "#f97316", "#ffffff"];
type Tab = "frame" | "template" | "ai" | "export";
const TABS: { id: Tab; label: string }[] = [
  { id: "frame", label: "Encuadre" },
  { id: "template", label: "Plantilla" },
  { id: "ai", label: "IA" },
  { id: "export", label: "Exportar" },
];

type Cut = { start: number; end: number; reason: string };

export function Editor({ initial }: { initial: ClipDTO }) {
  const router = useRouter();
  const playerRef = useRef<PlayerRef>(null);
  const [clip, setClip] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [dims, setDims] = useState({
    duration: initial.durationSeconds ?? 0,
    width: initial.width ?? 1920,
    height: initial.height ?? 1080,
  });
  const [edit, setEdit] = useState<EditState>(initial.edit ?? defaultEdit(initial.durationSeconds ?? 10, initial.title));
  const [frames, setFrames] = useState<string[]>([]);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("frame");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");
  const [error, setError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [marking, setMarking] = useState(false);
  const [exporting, setExporting] = useState<{ kind: "remotion" | "ffmpeg"; progress: number; phase: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const firstRender = useRef(true);

  // Metadatos que falten (clips importados sin duración) y tira de fotogramas.
  useEffect(() => {
    let cancelled = false;
    if (!initial.durationSeconds || !initial.width) {
      probeVideo(initial.sourceUrl)
        .then((info) => {
          if (cancelled) return;
          setDims({ duration: info.duration, width: info.width, height: info.height });
          setEdit((e) => (e.trimEnd > info.duration || !initial.durationSeconds ? { ...e, trimEnd: info.duration } : e));
        })
        .catch(() => {});
    }
    filmstrip(initial.sourceUrl, 10)
      .then((f) => !cancelled && setFrames(f))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initial.sourceUrl, initial.durationSeconds, initial.width]);

  useEffect(() => () => frames.forEach((f) => URL.revokeObjectURL(f)), [frames]);

  // Guardado automático.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSaveState("dirty");
    const t = setTimeout(async () => {
      setSaveState("saving");
      try {
        const { clip: saved } = await api<{ clip: ClipDTO }>(`/api/clips/${clip.id}`, {
          method: "PATCH",
          json: { edit, title: title.trim() || clip.title },
        });
        setClip(saved);
        setSaveState("saved");
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo guardar");
        setSaveState("dirty");
      }
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, title]);

  // Cabezal: posición del Player traducida a tiempo del vídeo original.
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const onFrame = (e: { detail: { frame: number } }) => setPlayhead(sourceTimeAt(edit, e.detail.frame));
    player.addEventListener("frameupdate", onFrame);
    return () => player.removeEventListener("frameupdate", onFrame);
  }, [edit]);

  const update = useCallback((patch: Partial<EditState>) => setEdit((e) => ({ ...e, ...patch })), []);
  const durationInFrames = outputFrames(edit);
  const size = outputSize(edit);
  const landscape = size.width > size.height;
  const isRevive = edit.template === "revive";
  const inputProps = useMemo(
    () => ({ src: clip.sourceUrl, edit, sourceWidth: dims.width, sourceHeight: dims.height }),
    [clip.sourceUrl, edit, dims.width, dims.height],
  );
  const sourceTimeNow = () => sourceTimeAt(edit, playerRef.current?.getCurrentFrame() ?? 0);
  const aspect = dims.width > 0 && dims.height > 0 ? dims.width / dims.height : 16 / 9;
  const keyframes = edit.keyframes ?? [];
  const canMark = !isRevive;
  const markHere = playhead != null && keyframes.find((k) => Math.abs(k.t - playhead) < 1 / FPS / 2);
  const ballNow = marking && playhead != null ? ballAt(keyframes, playhead) : null;
  const boxNow = videoBox(edit, aspect, playhead ?? edit.trimStart, size.width, size.height);
  const zoomNow = zoomAt(edit, playhead ?? edit.trimStart);

  /** Clic sobre la vista previa: pasa del lienzo 9:16 al punto (0–1) del fotograma original y guarda la marca. */
  function markBall(e: ReactPointerEvent<HTMLDivElement>) {
    const player = playerRef.current;
    if (!player) return;
    player.pause();
    const rect = e.currentTarget.getBoundingClientRect();
    const t = sourceTimeNow();
    const box = videoBox(edit, aspect, t, size.width, size.height);
    const cx = ((e.clientX - rect.left) / rect.width) * size.width;
    const cy = ((e.clientY - rect.top) / rect.height) * size.height;
    const x = (cx - box.left) / box.width;
    const y = (cy - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    update({ keyframes: setKeyframe(edit.keyframes, { t, x, y, zoom: zoomAt(edit, t) }) });
  }

  /** Zoom: sin marcas es general; con marcas se guarda en la marca de este fotograma (la crea si no hay). */
  function setZoom(zoom: number) {
    if (!keyframes.length) return update({ zoom });
    playerRef.current?.pause();
    const t = sourceTimeNow();
    const ball = ballAt(keyframes, t, edit.zoom ?? 1)!;
    update({ keyframes: setKeyframe(keyframes, { t, x: ball.x, y: ball.y, zoom }) });
  }

  /** Lleva el Player al segundo `t` del original (solo si cae dentro del recorte). */
  function seekSource(t: number) {
    if (t < edit.trimStart || t > edit.trimEnd) return;
    playerRef.current?.pause();
    playerRef.current?.seekTo(Math.round(((t - edit.trimStart) / edit.playbackRate) * FPS));
  }

  async function chooseTemplate(template: Template) {
    const start = template === "revive" && !edit.revive ? await startRevive(clip) : null;
    update({ template, ...start });
  }

  async function runAi(action: "edit" | "cuts" | "copy") {
    setAiBusy(action);
    setAiNote(null);
    setError(null);
    try {
      if (action === "edit") {
        const r = await api<{ template: EditState["template"]; cropMode: EditState["cropMode"]; slowMotion: boolean; headline: string; subtitle: string; reasoning: string }>(
          "/api/ia",
          { method: "POST", json: { action, clipId: clip.id } },
        );
        update({
          template: r.template,
          cropMode: r.cropMode,
          playbackRate: r.slowMotion ? 0.5 : 1,
          headline: r.headline.slice(0, 80),
          subtitle: r.subtitle.slice(0, 120),
        });
        setAiNote(r.reasoning);
      } else if (action === "cuts") {
        const r = await api<{ cuts: Cut[] }>("/api/ia", { method: "POST", json: { action, clipId: clip.id } });
        setCuts(r.cuts);
        if (!r.cuts.length) setAiNote("La IA no propuso cortes válidos.");
      } else {
        const r = await api<{ headline: string; title: string; description: string }>("/api/ia", {
          method: "POST",
          json: { action, clipId: clip.id, platform: "tiktok" },
        });
        update({ headline: r.headline.slice(0, 80) });
        setAiNote(`Título sugerido: ${r.title}\n\n${r.description}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de IA");
    } finally {
      setAiBusy(null);
    }
  }

  async function runExport(kind: "remotion" | "ffmpeg") {
    setError(null);
    playerRef.current?.pause();
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting({ kind, progress: 0, phase: kind === "remotion" ? "Renderizando con Remotion" : "Cargando FFmpeg" });
    try {
      const blob =
        kind === "remotion"
          ? await exportWithRemotion(inputProps, (p) => setExporting({ kind, progress: p * 0.85, phase: "Renderizando con Remotion" }), controller.signal)
          : await exportWithFFmpeg(clip.sourceUrl, edit, (p) => setExporting({ kind, progress: p * 0.85, phase: "Codificando con FFmpeg" }));
      setExporting({ kind, progress: 0.85, phase: "Guardando en el servidor" });
      const processedUrl = await uploadToBlob(blob, `${clip.id}-${landscape ? "16x9" : "9x16"}.mp4`, (p) =>
        setExporting({ kind, progress: 0.85 + (p / 100) * 0.15, phase: "Guardando en el servidor" }),
      );
      const { clip: saved } = await api<{ clip: ClipDTO }>(`/api/clips/${clip.id}`, { method: "PATCH", json: { processedUrl, edit } });
      setClip(saved);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "La exportación falló");
    } finally {
      setExporting(null);
      abortRef.current = null;
    }
  }

  async function remove() {
    if (!confirm("¿Borrar este clip y sus archivos? No se puede deshacer.")) return;
    await api(`/api/clips/${clip.id}`, { method: "DELETE" });
    router.replace("/clips");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link href="/clips" aria-label="Volver" className="rounded-lg p-2 text-muted hover:bg-panel-2">
          <ArrowLeft className="size-5" />
        </Link>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} className="min-w-0 flex-1 font-semibold" aria-label="Título" />
        <span className="hidden shrink-0 text-xs text-muted sm:block">
          {saveState === "saved" ? "Guardado" : saveState === "saving" ? "Guardando…" : "Sin guardar"}
        </span>
        <StatusBadge status={clip.status} />
        <Button variant="ghost" aria-label="Borrar clip" onClick={remove} className="px-2">
          <Trash2 className="size-4" />
        </Button>
      </div>
      <ErrorNote message={error} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex justify-center bg-black p-2 md:p-4">
            <div className={cn("relative", landscape ? "w-full" : "h-[52dvh] md:h-[66vh]")} style={{ aspectRatio: `${size.width} / ${size.height}` }}>
              <Player
                ref={playerRef}
                component={ClipComposition}
                inputProps={inputProps}
                durationInFrames={durationInFrames}
                fps={FPS}
                compositionWidth={size.width}
                compositionHeight={size.height}
                style={{ width: "100%", height: "100%", borderRadius: 12, overflow: "hidden" }}
                controls
                loop
                clickToPlay
                acknowledgeRemotionLicense
              />
              {marking && canMark && (
                // Deja libre la franja de abajo para los controles del Player.
                <div
                  role="button"
                  aria-label="Marcar la pelota en este fotograma"
                  className="absolute inset-x-0 top-0 bottom-12 z-10 cursor-crosshair rounded-t-xl ring-2 ring-inset ring-accent"
                  onPointerDown={markBall}
                >
                  {ballNow && (
                    <div
                      className={cn(
                        "pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2",
                        markHere ? "border-accent bg-accent/40" : "border-white/80 border-dashed",
                      )}
                      style={{
                        left: `${((boxNow.left + ballNow.x * boxNow.width) / size.width) * 100}%`,
                        top: `${((boxNow.top + ballNow.y * boxNow.height) / size.height) * 100}%`,
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </Card>
          <Card>
            <Timeline
              duration={dims.duration || edit.trimEnd}
              start={edit.trimStart}
              end={edit.trimEnd}
              playhead={playhead}
              frames={frames}
              marks={keyframes.map((k) => k.t)}
              onSeekMark={seekSource}
              onChange={(trimStart, trimEnd) => update({ trimStart, trimEnd })}
              onMarkStart={() => {
                const t = sourceTimeNow();
                if (t < edit.trimEnd - 0.5) update({ trimStart: t });
              }}
              onMarkEnd={() => {
                const t = sourceTimeNow();
                if (t > edit.trimStart + 0.5) update({ trimEnd: t });
              }}
            />
          </Card>
        </div>

        <Card className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-bg p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "min-h-10 rounded-lg text-xs font-semibold transition sm:text-sm",
                  tab === t.id ? "bg-panel-2 text-white" : "text-muted hover:text-white",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "frame" && (
            <div className="flex flex-col gap-4">
              <Field label="Modo">
                <Segmented
                  label="Modo de encuadre"
                  value={edit.cropMode}
                  onChange={(cropMode) => update({ cropMode })}
                  options={CROP_MODES.map((m) => ({ value: m, label: CROP_LABELS[m] }))}
                />
              </Field>
              {edit.cropMode === "cover" && (
                <Field label={`Posición horizontal · ${Math.round(edit.cropX * 100)}%`} hint="Mueve el encuadre hacia donde está la jugada.">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={edit.cropX}
                    onChange={(e) => update({ cropX: Number(e.target.value) })}
                    className="h-10 w-full"
                    disabled={keyframes.length > 0}
                  />
                </Field>
              )}
              {canMark && (
                <Field
                  label={`Zoom · ${zoomNow.toFixed(1).replace(".", ",")}×`}
                  hint={
                    keyframes.length
                      ? "Se guarda en la marca de este fotograma: el zoom cambia suavemente entre marcas."
                      : "Acerca el vídeo. Con marcas de la pelota, cada marca puede tener su propio zoom."
                  }
                >
                  <input
                    type="range"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.05}
                    value={zoomNow}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="h-10 w-full"
                    aria-label="Zoom"
                  />
                </Field>
              )}
              {canMark && (
                <Field
                  label={`Pelota ·${keyframes.length} ${keyframes.length === 1 ? "marca" : "marcas"}`}
                  hint={
                    edit.cropMode === "cover"
                      ? "Pausa, haz clic en la pelota y avanza unos fotogramas. El encuadre la sigue entre marcas."
                      : "Las marcas se guardan, pero el encuadre solo sigue la pelota en «Recorte 9:16»."
                  }
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant={marking ? "primary" : undefined} onClick={() => setMarking((m) => !m)} className="col-span-2">
                      {marking ? "Terminar de marcar" : "Marcar la pelota"}
                    </Button>
                    <Button onClick={() => playerRef.current?.seekTo(Math.max(0, (playerRef.current?.getCurrentFrame() ?? 0) - 5))}>
                      −5 fotogramas
                    </Button>
                    <Button onClick={() => playerRef.current?.seekTo(Math.min(durationInFrames - 1, (playerRef.current?.getCurrentFrame() ?? 0) + 5))}>
                      +5 fotogramas
                    </Button>
                    <Button
                      disabled={!markHere}
                      onClick={() => markHere && update({ keyframes: keyframes.filter((k) => k !== markHere) })}
                    >
                      Borrar esta marca
                    </Button>
                    <Button
                      disabled={!keyframes.length}
                      onClick={() => confirm("¿Borrar todas las marcas de la pelota?") && update({ keyframes: [] })}
                    >
                      Borrar todas
                    </Button>
                  </div>
                </Field>
              )}
              <Field label="Velocidad">
                <Segmented
                  label="Velocidad"
                  value={edit.playbackRate}
                  onChange={(playbackRate) => update({ playbackRate })}
                  options={SPEEDS.map((s) => ({ value: s, label: s === 1 ? "Normal" : `${s}×` }))}
                />
              </Field>
              <Toggle label="Silenciar audio" checked={edit.muted} onChange={(muted) => update({ muted })} />
            </div>
          )}

          {tab === "template" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t}
                    onClick={() => chooseTemplate(t)}
                    className={cn(
                      "min-h-14 rounded-xl border px-3 text-sm font-semibold transition",
                      edit.template === t ? "border-accent bg-accent/15 text-accent" : "border-line bg-bg text-muted hover:text-white",
                    )}
                  >
                    {TEMPLATE_LABELS[t]}
                  </button>
                ))}
              </div>
              {isRevive && edit.revive && <RevivePanel edit={edit} revive={edit.revive} onChange={update} sourceTimeNow={sourceTimeNow} />}
              {!isRevive && (
                <>
                  <Field label="Titular">
                    <Input value={edit.headline} maxLength={80} onChange={(e) => update({ headline: e.target.value })} placeholder="Golazo de Martín" />
                  </Field>
                  <Field label="Subtítulo">
                    <Input value={edit.subtitle} maxLength={120} onChange={(e) => update({ subtitle: e.target.value })} placeholder="Minuto 78 · Jornada 12" />
                  </Field>
                  <Field label="Color">
                    <div className="flex flex-wrap items-center gap-2">
                      {ACCENTS.map((c) => (
                        <button
                          key={c}
                          aria-label={`Color ${c}`}
                          onClick={() => update({ accentColor: c })}
                          className={cn("size-9 rounded-full border-2", edit.accentColor === c ? "border-white" : "border-transparent")}
                          style={{ background: c }}
                        />
                      ))}
                      <input
                        type="color"
                        value={edit.accentColor}
                        onChange={(e) => update({ accentColor: e.target.value })}
                        className="size-9 cursor-pointer rounded-full border-0 bg-transparent"
                        aria-label="Color personalizado"
                      />
                    </div>
                  </Field>
                </>
              )}
            </div>
          )}

          {tab === "ai" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted">Claude propone a partir del título, el partido y la duración (no ve el vídeo).</p>
              <Button onClick={() => runAi("edit")} loading={aiBusy === "edit"}>
                <Wand2 className="size-4" /> Sugerir edición completa
              </Button>
              <Button onClick={() => runAi("cuts")} loading={aiBusy === "cuts"}>
                <Clapperboard className="size-4" /> Sugerir cortes
              </Button>
              <Button onClick={() => runAi("copy")} loading={aiBusy === "copy"}>
                <Sparkles className="size-4" /> Generar titular y texto
              </Button>
              {cuts.length > 0 && (
                <ul className="space-y-2">
                  {cuts.map((c, i) => (
                    <li key={i}>
                      <button
                        onClick={() => update({ trimStart: c.start, trimEnd: c.end })}
                        className="w-full rounded-xl border border-line bg-bg p-3 text-left text-sm hover:border-accent"
                      >
                        <span className="font-semibold tabular-nums">
                          {c.start.toFixed(1)} s – {c.end.toFixed(1)} s
                        </span>
                        <span className="mt-1 block text-muted">{c.reason}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {aiNote && <p className="whitespace-pre-line rounded-xl bg-bg p-3 text-sm text-muted">{aiNote}</p>}
            </div>
          )}

          {tab === "export" && (
            <div className="flex flex-col gap-3">
              <Button variant="primary" onClick={() => runExport("remotion")} disabled={!!exporting}>
                <Clapperboard className="size-4" /> Exportar con plantilla (Remotion)
              </Button>
              <p className="-mt-1 text-xs text-muted">Renderiza exactamente la vista previa en tu navegador (WebCodecs).</p>
              {!isRevive && (
                <>
                  <Button onClick={() => runExport("ffmpeg")} disabled={!!exporting}>
                    <Zap className="size-4" /> Exportación rápida (FFmpeg)
                  </Button>
                  <p className="-mt-1 text-xs text-muted">
                    Recorte, encuadre y velocidad con ffmpeg.wasm, sin textos de plantilla
                    {keyframes.length > 0 || (edit.zoom ?? 1) > 1 ? " ni zoom ni seguimiento de la pelota (usa Remotion)" : ""}.
                  </p>
                </>
              )}
              {exporting && (
                <div className="space-y-2">
                  <Progress value={exporting.progress} label={exporting.phase} />
                  {exporting.kind === "remotion" && (
                    <Button variant="ghost" onClick={() => abortRef.current?.abort()}>
                      Cancelar
                    </Button>
                  )}
                  <p className="text-xs text-muted">Mantén esta pestaña visible: en segundo plano el render es más lento.</p>
                </div>
              )}
              {clip.processedUrl && !exporting && (
                <div className="space-y-3 rounded-xl border border-line bg-bg p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                    <Check className="size-4" /> Exportado
                  </p>
                  <video src={clip.processedUrl} controls playsInline className="mx-auto max-h-80 rounded-lg" />
                  <div className="grid grid-cols-2 gap-2">
                    <a href={clip.processedUrl} download target="_blank" rel="noreferrer">
                      <Button className="w-full">
                        <Download className="size-4" /> Descargar
                      </Button>
                    </a>
                    <Link href="/review">
                      <Button variant="primary" className="w-full">
                        Revisar
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
