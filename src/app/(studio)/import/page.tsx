"use client";

import { CheckCircle2, Globe, LinkIcon, Search, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button, Card, cn, ErrorNote, Field, Input, PageHeader, Progress, Select } from "@/components/ui";
import { api } from "@/lib/client/http";
import { probeVideo } from "@/lib/client/media";
import { uploadToBlob } from "@/lib/client/upload";
import { formatBytes, MAX_VIDEO_BYTES, TOO_BIG_MESSAGE } from "@/lib/limits";
import type { ClipDTO, MatchDTO } from "@/lib/types";

type Job = {
  key: string;
  name: string;
  progress: number;
  state: "uploading" | "done" | "error";
  step?: string;
  error?: string;
  clipId?: string;
};

/** Registra un clip ya subido al Blob: lee metadatos y sube la miniatura. */
async function registerClip(opts: {
  videoUrl: string;
  probeSrc: string;
  title: string;
  matchId?: string;
  source: "upload" | "veo";
}) {
  const info = await probeVideo(opts.probeSrc).catch(() => null);
  const thumbnailUrl = info?.thumbnail ? await uploadToBlob(info.thumbnail, "thumb.jpg").catch(() => undefined) : undefined;
  const { clip } = await api<{ clip: ClipDTO }>("/api/clips", {
    method: "POST",
    json: {
      title: opts.title,
      sourceUrl: opts.videoUrl,
      thumbnailUrl,
      durationSeconds: info?.duration || undefined,
      width: info?.width || undefined,
      height: info?.height || undefined,
      matchId: opts.matchId || undefined,
      source: opts.source,
    },
  });
  return clip;
}

function MatchPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [matches, setMatches] = useState<MatchDTO[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [competition, setCompetition] = useState("");

  useEffect(() => {
    api<{ matches: MatchDTO[] }>("/api/matches").then((r) => setMatches(r.matches)).catch(() => {});
  }, []);

  async function create() {
    if (!name.trim()) return;
    const { match } = await api<{ match: MatchDTO }>("/api/matches", {
      method: "POST",
      json: { name: name.trim(), competition: competition.trim() || undefined },
    });
    setMatches((m) => [match, ...m]);
    onChange(match.id);
    setCreating(false);
    setName("");
    setCompetition("");
  }

  return (
    <Card>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Partido (opcional)" hint="Ayuda a la IA a escribir mejores textos.">
          <Select value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Sin partido</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.competition ? ` · ${m.competition}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Button onClick={() => setCreating((v) => !v)}>{creating ? "Cancelar" : "Nuevo partido"}</Button>
      </div>
      {creating && (
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Nombre">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="CD Local - Atlético Visitante" />
          </Field>
          <Field label="Competición">
            <Input value={competition} onChange={(e) => setCompetition(e.target.value)} placeholder="Liga Juvenil" />
          </Field>
          <Button variant="primary" onClick={create}>
            Crear
          </Button>
        </div>
      )}
    </Card>
  );
}

function JobList({ jobs }: { jobs: Job[] }) {
  if (!jobs.length) return null;
  return (
    <ul className="mt-4 space-y-3">
      {jobs.map((j) => (
        <li key={j.key} className="rounded-xl border border-line bg-bg p-3">
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-medium">{j.name}</span>
            {j.state === "done" && j.clipId && (
              <Link href={`/clips/${j.clipId}`} className="flex shrink-0 items-center gap-1 text-emerald-300">
                <CheckCircle2 className="size-4" /> Editar
              </Link>
            )}
            {j.state === "error" && <XCircle className="size-4 shrink-0 text-red-300" />}
          </div>
          {j.state === "error" ? <p className="text-xs text-red-300">{j.error}</p> : <Progress value={j.progress} />}
        </li>
      ))}
    </ul>
  );
}

function UploadTab({ matchId }: { matchId: string }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const patch = (key: string, p: Partial<Job>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  async function handleFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("video/")) continue;
      const key = `${file.name}-${Date.now()}-${Math.random()}`;
      if (file.size > MAX_VIDEO_BYTES) {
        setJobs((js) => [{ key, name: `${file.name} (${formatBytes(file.size)})`, progress: 0, state: "error", error: TOO_BIG_MESSAGE }, ...js]);
        continue;
      }
      setJobs((js) => [{ key, name: file.name, progress: 0, state: "uploading" }, ...js]);
      const localUrl = URL.createObjectURL(file);
      try {
        const videoUrl = await uploadToBlob(file, file.name, (p) => patch(key, { progress: (p / 100) * 0.9 }));
        const clip = await registerClip({
          videoUrl,
          probeSrc: localUrl,
          title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "),
          matchId,
          source: "upload",
        });
        patch(key, { progress: 1, state: "done", clipId: clip.id });
      } catch (e) {
        patch(key, { state: "error", error: e instanceof Error ? e.message : "Error" });
      } finally {
        URL.revokeObjectURL(localUrl);
      }
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }

  return (
    <Card>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition",
          dragging ? "border-accent bg-accent/10" : "border-line hover:border-accent/60",
        )}
      >
        <Upload className="size-8 text-accent" />
        <span className="font-semibold">Arrastra vídeos o toca para elegirlos</span>
        <span className="text-sm text-muted">MP4, MOV o WebM · hasta {formatBytes(MAX_VIDEO_BYTES)} por vídeo · se suben directo a Vercel Blob</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        multiple
        hidden
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
      />
      <JobList jobs={jobs} />
    </Card>
  );
}

type VeoVideo = { url: string; title: string | null; size?: number | null };

function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * Miniatura de un MP4 de Veo: el navegador solo descarga los metadatos y el
 * primer fotograma (#t=1). Al pasar el ratón se reproduce sin sonido.
 */
function VeoPreview({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex aspect-video w-full shrink-0 items-center justify-center rounded-lg border border-line bg-bg text-xs text-muted sm:w-40">
        Sin vista previa
      </div>
    );
  }

  return (
    <div
      className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-line bg-black sm:w-40"
      onMouseEnter={() => ref.current?.play().catch(() => {})}
      onMouseLeave={() => ref.current?.pause()}
    >
      <video
        ref={ref}
        src={`${url}#t=1`}
        preload="metadata"
        muted
        playsInline
        loop
        className="size-full object-cover"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onError={() => setFailed(true)}
      />
      {duration !== null && Number.isFinite(duration) && (
        <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
          {formatDuration(duration)}
        </span>
      )}
    </div>
  );
}

function VeoTab({ matchId }: { matchId: string }) {
  const [session, setSession] = useState<{ email: string | null; valid: boolean } | null | undefined>(undefined);
  const [url, setUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<{ pageTitle: string | null; loggedOut: boolean; videos: VeoVideo[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => {
    api<{ session: { email: string | null; valid: boolean } | null }>("/api/veo/session")
      .then((r) => setSession(r.session))
      .catch(() => setSession(null));
  }, []);

  async function scan() {
    setError(null);
    setResult(null);
    setScanning(true);
    try {
      setResult(await api("/api/veo/scan", { method: "POST", json: { url } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setScanning(false);
    }
  }

  async function importVideo(video: VeoVideo, index: number) {
    const key = video.url;
    const name = video.title ? `${video.title} (${index + 1})` : `Clip de Veo ${index + 1}`;
    setJobs((js) => [
      { key, name, progress: 0.1, state: "uploading", step: "Copiando el vídeo desde Veo… (puede tardar un par de minutos)" },
      ...js.filter((j) => j.key !== key),
    ]);
    const patch = (p: Partial<Job>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));
    try {
      const { url: videoUrl } = await api<{ url: string }>("/api/veo/import", { method: "POST", json: { videoUrl: video.url } });
      patch({ progress: 0.8, step: "Leyendo duración y miniatura…" });
      const clip = await registerClip({ videoUrl, probeSrc: videoUrl, title: name, matchId, source: "veo" });
      patch({ progress: 1, state: "done", step: undefined, clipId: clip.id });
    } catch (e) {
      console.error("Importar desde Veo falló", e);
      patch({ state: "error", step: undefined, error: e instanceof Error ? e.message : "Error" });
    }
  }

  const jobFor = (url: string) => jobs.find((j) => j.key === url);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start gap-3">
          <Globe className="mt-0.5 size-5 shrink-0 text-accent" />
          <div className="text-sm">
            <p className="font-semibold">Importar desde Veo</p>
            <p className="mt-1 text-muted">
              Pega el enlace de un partido o highlight de veo.co. Un navegador Chromium (Playwright) abre la página y detecta
              los MP4 que carga. Los enlaces compartidos públicos no necesitan cuenta; para tus partidos privados, conecta Veo en{" "}
              <Link href="/settings" className="text-accent">
                Ajustes
              </Link>
              .
            </p>
            <p className="mt-2 text-xs text-muted">
              Cuenta de Veo:{" "}
              {session === undefined ? "…" : session ? `conectada (${session.email ?? "sin email"})` : "no conectada"}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <LinkIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              className="pl-9"
              type="url"
              inputMode="url"
              placeholder="https://app.veo.co/matches/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <Button variant="primary" onClick={scan} loading={scanning} disabled={!url}>
            <Search className="size-4" /> Buscar vídeos
          </Button>
        </div>
        {scanning && <p className="mt-3 text-xs text-muted">Abriendo la página en Chromium… puede tardar hasta un minuto.</p>}
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      </Card>

      {result && (
        <Card>
          <p className="font-semibold">{result.pageTitle ?? "Resultados"}</p>
          {result.loggedOut && (
            <p className="mt-1 text-sm text-amber-300">Veo pidió iniciar sesión: conecta tu cuenta en Ajustes y vuelve a buscar.</p>
          )}
          {result.videos.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No se encontraron MP4 en esa página.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {result.videos.map((v, i) => {
                const job = jobFor(v.url);
                const tooBig = !!v.size && v.size > MAX_VIDEO_BYTES;
                return (
                  <li key={v.url} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                    <VeoPreview url={v.url} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{v.title ?? `Vídeo ${i + 1}`}</p>
                      <p className="truncate text-xs text-muted">
                        {v.size ? (
                          <span className={cn("font-semibold tabular-nums", tooBig ? "text-amber-300" : "text-white/80")}>
                            {formatBytes(v.size)} ·{" "}
                          </span>
                        ) : null}
                        {new URL(v.url).pathname.split("/").pop()}
                      </p>
                      {tooBig && !job && (
                        <p className="mt-1 text-xs text-amber-300">Demasiado grande para importar: probablemente es el partido completo.</p>
                      )}
                      {job?.state === "uploading" && (
                        <div className="mt-2 space-y-1">
                          <Progress value={job.progress} />
                          <p className="text-xs text-muted">{job.step}</p>
                        </div>
                      )}
                      {job?.state === "error" && (
                        <p role="alert" className="mt-2 text-xs text-red-300">
                          No se pudo importar: {job.error}
                        </p>
                      )}
                    </div>
                    {job?.state === "done" && job.clipId ? (
                      <Link
                        href={`/clips/${job.clipId}`}
                        className="flex shrink-0 items-center justify-center gap-1 rounded-xl px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10"
                      >
                        <CheckCircle2 className="size-4" /> Importado · Editar
                      </Link>
                    ) : (
                      <Button
                        onClick={() => importVideo(v, i)}
                        loading={job?.state === "uploading"}
                        disabled={tooBig}
                        title={tooBig ? TOO_BIG_MESSAGE : undefined}
                        className="shrink-0"
                      >
                        {job?.state === "error" ? "Reintentar" : job?.state === "uploading" ? "Importando…" : "Importar"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

export default function ImportPage() {
  const [tab, setTab] = useState<"upload" | "veo">("upload");
  const [matchId, setMatchId] = useState("");

  return (
    <>
      <PageHeader title="Importar" subtitle="Trae clips de Veo o sube los que ya descargaste." />
      <div className="space-y-4">
        <MatchPicker value={matchId} onChange={setMatchId} />
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel p-1 sm:inline-grid sm:w-auto">
          {(
            [
              ["upload", "Subir archivos"],
              ["veo", "Desde Veo"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-semibold transition",
                tab === value ? "bg-accent text-accent-ink" : "text-muted hover:text-white",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "upload" ? <UploadTab matchId={matchId} /> : <VeoTab matchId={matchId} />}
      </div>
    </>
  );
}
