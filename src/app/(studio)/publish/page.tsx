"use client";

import { Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, cn, Empty, ErrorNote, Field, Input, PageHeader, Select, Spinner, StatusBadge, Textarea } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { ClipDTO, IntegrationDTO, PublicationDTO } from "@/lib/types";

type Row = { publication: PublicationDTO; clipTitle: string; thumbnailUrl: string | null };

const PLATFORM_LABEL: Record<string, string> = {
  tiktok: "TikTok",
  youtube: "YouTube",
  instagram: "Instagram",
  "instagram-standalone": "Instagram",
};

export default function PublishPage() {
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationDTO[] | null>(null);
  const [postizError, setPostizError] = useState<string | null>(null);
  const [history, setHistory] = useState<Row[]>([]);
  const [clipId, setClipId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState("");
  const [tiktokPrivacy, setTiktokPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [tiktokMethod, setTiktokMethod] = useState("DIRECT_POST");
  const [youtubeVisibility, setYoutubeVisibility] = useState("public");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const loadHistory = () =>
    api<{ publications: Row[] }>("/api/publications").then((r) => setHistory(r.publications)).catch(() => {});

  useEffect(() => {
    Promise.all([api<{ clips: ClipDTO[] }>("/api/clips?status=approved"), api<{ clips: ClipDTO[] }>("/api/clips?status=published")])
      .then(([a, p]) => setClips([...a.clips, ...p.clips]))
      .catch((e) => setError(e.message));
    api<{ integrations: IntegrationDTO[] }>("/api/postiz/integrations")
      .then((r) => setIntegrations(r.integrations))
      .catch((e) => {
        setIntegrations([]);
        setPostizError(e.message);
      });
    loadHistory();
  }, []);

  const clip = clips?.find((c) => c.id === clipId);
  useEffect(() => {
    if (clip) setTitle((t) => t || clip.title);
  }, [clip]);

  const platforms = useMemo(
    () => new Set(integrations?.filter((i) => selected.includes(i.id)).map((i) => i.identifier)),
    [integrations, selected],
  );

  async function generate() {
    if (!clipId) return;
    setAiBusy(true);
    setError(null);
    try {
      const platform = [...platforms][0] ?? "tiktok";
      const r = await api<{ title: string; description: string }>("/api/ia", { method: "POST", json: { action: "copy", clipId, platform } });
      setTitle(r.title.slice(0, 100));
      setContent(r.description);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de IA");
    } finally {
      setAiBusy(false);
    }
  }

  async function publish() {
    setBusy(true);
    setError(null);
    setOkMessage(null);
    try {
      const r = await api<{ publications: PublicationDTO[] }>("/api/publications", {
        method: "POST",
        json: {
          clipId,
          integrationIds: selected,
          content,
          title: title || undefined,
          scheduledAt: schedule ? new Date(schedule).toISOString() : undefined,
          tiktokPrivacy,
          tiktokMethod,
          youtubeVisibility,
        },
      });
      const failed = r.publications.filter((p) => p.status === "error");
      if (failed.length) setError(`${failed.length} canal(es) fallaron: ${failed.map((f) => f.errorMessage).join(" · ")}`);
      else setOkMessage(schedule ? "Publicación programada en Postiz." : "Enviado a Postiz para publicar.");
      loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al publicar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Publicar" subtitle="Envía clips aprobados a tus canales conectados en Postiz." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col gap-4">
          {!clips && <Spinner />}
          {clips?.length === 0 && (
            <Empty icon={<Send className="size-8" />} title="No hay clips aprobados">
              <Link href="/review" className="text-accent">
                Revisa tus exportaciones
              </Link>
            </Empty>
          )}
          {clips && clips.length > 0 && (
            <>
              <Field label="Clip">
                <Select value={clipId} onChange={(e) => setClipId(e.target.value)}>
                  <option value="">Elige un clip aprobado</option>
                  {clips.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                      {c.status === "published" ? " (ya publicado)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              {clip?.processedUrl && (
                <video src={clip.processedUrl} controls playsInline className="mx-auto max-h-72 rounded-xl bg-black" />
              )}

              <Field label="Canales (Postiz)">
                {integrations === null ? (
                  <Spinner />
                ) : integrations.length === 0 ? (
                  <p className="text-sm text-muted">
                    {postizError ?? "No hay canales conectados en Postiz."}{" "}
                    <Link href="/settings" className="text-accent">
                      Ver ajustes
                    </Link>
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {integrations.map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => setSelected((s) => (s.includes(i.id) ? s.filter((x) => x !== i.id) : [...s, i.id]))}
                        className={cn(
                          "flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm transition",
                          selected.includes(i.id) ? "border-accent bg-accent/10" : "border-line bg-bg",
                        )}
                      >
                        {i.picture ? <img src={i.picture} alt="" className="size-7 rounded-full" /> : <span className="size-7 rounded-full bg-panel-2" />}
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{i.name}</span>
                          <span className="text-xs text-muted">{PLATFORM_LABEL[i.identifier] ?? i.identifier}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </Field>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Field label="Título" hint="YouTube lo exige (2-100 caracteres); TikTok usa hasta 90.">
                    <Input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
                  </Field>
                </div>
              </div>
              <Field label="Texto de la publicación">
                <Textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="¡Qué golazo! ⚽🔥 #futbol" />
              </Field>
              <Button onClick={generate} loading={aiBusy} disabled={!clipId}>
                <Sparkles className="size-4" /> Escribir con IA
              </Button>
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <Field label="Programar (opcional)" hint="Vacío = publicar ahora.">
            <Input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
          </Field>
          {platforms.has("tiktok") && (
            <>
              <Field label="TikTok · privacidad">
                <Select value={tiktokPrivacy} onChange={(e) => setTiktokPrivacy(e.target.value)}>
                  <option value="PUBLIC_TO_EVERYONE">Pública</option>
                  <option value="FOLLOWER_OF_CREATOR">Seguidores</option>
                  <option value="MUTUAL_FOLLOW_FRIENDS">Amigos</option>
                  <option value="SELF_ONLY">Solo yo</option>
                </Select>
              </Field>
              <Field label="TikTok · modo" hint="«Borrador» la envía a tu bandeja de TikTok sin publicar.">
                <Select value={tiktokMethod} onChange={(e) => setTiktokMethod(e.target.value)}>
                  <option value="DIRECT_POST">Publicar directamente</option>
                  <option value="UPLOAD">Borrador en la app</option>
                </Select>
              </Field>
            </>
          )}
          {platforms.has("youtube") && (
            <Field label="YouTube · visibilidad">
              <Select value={youtubeVisibility} onChange={(e) => setYoutubeVisibility(e.target.value)}>
                <option value="public">Pública</option>
                <option value="unlisted">Oculta</option>
                <option value="private">Privada</option>
              </Select>
            </Field>
          )}
          <ErrorNote message={error} />
          {okMessage && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{okMessage}</p>}
          <Button
            variant="primary"
            onClick={publish}
            loading={busy}
            disabled={!clipId || !selected.length || !content.trim() || (platforms.has("youtube") && title.trim().length < 2)}
          >
            <Send className="size-4" /> {schedule ? "Programar" : "Publicar"}
          </Button>
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Historial</h2>
      {history.length === 0 ? (
        <p className="text-sm text-muted">Todavía no hay publicaciones.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {history.map(({ publication: p, clipTitle, thumbnailUrl }) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              {thumbnailUrl ? (
                <img src={thumbnailUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="size-12 shrink-0 rounded-lg bg-panel-2" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{clipTitle}</p>
                <p className="truncate text-xs text-muted">
                  {PLATFORM_LABEL[p.platform] ?? p.platform} · {p.integrationName} ·{" "}
                  {new Date(p.scheduledAt ?? p.createdAt).toLocaleString("es")}
                </p>
                {p.errorMessage && <p className="truncate text-xs text-red-300">{p.errorMessage}</p>}
              </div>
              <StatusBadge status={p.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
