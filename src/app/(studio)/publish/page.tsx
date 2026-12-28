"use client";

import { ExternalLink, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, cn, Empty, ErrorNote, Field, Input, PageHeader, Select, Spinner, StatusBadge, Textarea } from "@/components/ui";
import { api } from "@/lib/client/http";
import { outputSeconds } from "@/lib/edit";
import { FACEBOOK_REEL_MAX_SECONDS, FACEBOOK_REEL_MIN_SECONDS } from "@/lib/limits";
import type { ClipDTO, PublicationDTO, SocialAccountDTO } from "@/lib/types";

/** Igual que en el servidor (lib/social/instagram.ts, que es server-only). */
const STORY_MAX_SECONDS = 60;

type Format = "reel" | "story" | "both";
type Row = { publication: PublicationDTO; clipTitle: string; thumbnailUrl: string | null };
type CreatorInfo = { creator_nickname: string; privacy_level_options: string[]; max_video_post_duration_sec: number; comment_disabled: boolean };

const PLATFORM_LABEL: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", facebook: "Facebook" };
const PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Pública",
  FOLLOWER_OF_CREATOR: "Seguidores",
  MUTUAL_FOLLOW_FRIENDS: "Amigos",
  SELF_ONLY: "Solo yo",
};

function FormatPicker({ value, onChange }: { value: Format; onChange: (format: Format) => void }) {
  return (
    <Field label="Formato" hint="Las historias no muestran el texto ni los hashtags y desaparecen a las 24 h.">
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-panel p-1">
        {(
          [
            ["reel", "Reel"],
            ["story", "Historia"],
            ["both", "Ambos"],
          ] as const
        ).map(([option, label]) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={value === option}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm font-semibold transition",
              value === option ? "bg-accent text-accent-ink" : "text-muted hover:text-white",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </Field>
  );
}

function StoryTooLong({ seconds }: { seconds: number }) {
  return (
    <p className="text-xs text-red-300">
      Las historias admiten hasta {STORY_MAX_SECONDS} s y este clip dura {Math.round(seconds)} s. Recórtalo en el editor o publícalo como Reel.
    </p>
  );
}

export default function PublishPage() {
  const [clips, setClips] = useState<ClipDTO[] | null>(null);
  const [accounts, setAccounts] = useState<SocialAccountDTO[] | null>(null);
  const [history, setHistory] = useState<Row[]>([]);
  const [clipId, setClipId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState("");
  const [tiktokMode, setTiktokMode] = useState<"direct" | "draft">("direct");
  const [tiktokPrivacy, setTiktokPrivacy] = useState("");
  const [tiktokComments, setTiktokComments] = useState(false);
  const [creator, setCreator] = useState<CreatorInfo | null>(null);
  const [youtubeVisibility, setYoutubeVisibility] = useState("public");
  const [instagramFormat, setInstagramFormat] = useState<Format>("reel");
  const [facebookFormat, setFacebookFormat] = useState<Format>("reel");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const loadHistory = () => api<{ publications: Row[] }>("/api/publications").then((r) => setHistory(r.publications)).catch(() => {});

  useEffect(() => {
    Promise.all([api<{ clips: ClipDTO[] }>("/api/clips?status=approved"), api<{ clips: ClipDTO[] }>("/api/clips?status=published")])
      .then(([a, p]) => setClips([...a.clips, ...p.clips]))
      .catch((e) => setError(e.message));
    api<{ accounts: SocialAccountDTO[] }>("/api/social/accounts")
      .then((r) => setAccounts(r.accounts))
      .catch(() => setAccounts([]));
    // Publica lo programado que ya toque y luego carga el historial.
    api("/api/publications/run", { method: "POST" }).catch(() => {}).finally(loadHistory);
  }, []);

  const clip = clips?.find((c) => c.id === clipId);
  useEffect(() => {
    if (clip) setTitle((t) => t || clip.title);
  }, [clip]);

  const chosen = useMemo(() => accounts?.filter((a) => selected.includes(a.id)) ?? [], [accounts, selected]);
  const platforms = new Set(chosen.map((a) => a.platform));
  const tiktokAccount = chosen.find((a) => a.platform === "tiktok");

  // Normas de TikTok: mostrar el nombre de la cuenta y sus opciones de privacidad, sin valor por defecto.
  useEffect(() => {
    setCreator(null);
    setTiktokPrivacy("");
    if (!tiktokAccount) return;
    api<CreatorInfo>(`/api/social/creator-info?accountId=${tiktokAccount.id}`)
      .then(setCreator)
      .catch((e) => setError(e.message));
  }, [tiktokAccount?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const clipSeconds = clip?.edit ? outputSeconds(clip.edit) : null;
  const tooLongForTikTok = !!creator && clipSeconds !== null && clipSeconds > creator.max_video_post_duration_sec;
  const overStoryLimit = clipSeconds !== null && clipSeconds > STORY_MAX_SECONDS + 0.5;
  const tooLongForStory =
    overStoryLimit && ((platforms.has("instagram") && instagramFormat !== "reel") || (platforms.has("facebook") && facebookFormat !== "reel"));
  const badFacebookReel =
    platforms.has("facebook") &&
    facebookFormat !== "story" &&
    clipSeconds !== null &&
    (clipSeconds < FACEBOOK_REEL_MIN_SECONDS || clipSeconds > FACEBOOK_REEL_MAX_SECONDS + 0.5);

  // Mientras Instagram, Facebook o TikTok procesan un vídeo, se revisa cada 15 s para terminar de publicarlo.
  const anyProcessing = history.some(({ publication: p }) => p.status === "processing");
  useEffect(() => {
    if (!anyProcessing) return;
    const timer = setInterval(() => {
      api("/api/publications/run", { method: "POST" }).catch(() => {}).finally(loadHistory);
    }, 15_000);
    return () => clearInterval(timer);
  }, [anyProcessing]); // eslint-disable-line react-hooks/exhaustive-deps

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
          accountIds: selected,
          content,
          title: title || undefined,
          scheduledAt: schedule ? new Date(schedule).toISOString() : undefined,
          tiktokMode,
          tiktokPrivacy: tiktokPrivacy || undefined,
          tiktokAllowComments: tiktokComments,
          youtubeVisibility,
          instagramFormat,
          facebookFormat,
        },
      });
      const failed = r.publications.filter((p) => p.status === "error");
      if (failed.length) setError(failed.map((f) => `${f.accountName}: ${f.errorMessage}`).join(" · "));
      if (failed.length < r.publications.length) {
        const pending = r.publications.some((p) => p.status === "processing");
        setOkMessage(
          schedule
            ? "Publicación programada."
            : pending
              ? "Enviado. La red aún está procesando el vídeo: se terminará de publicar en unos minutos (deja esta página abierta o vuelve más tarde)."
              : "¡Publicado! Revisa el historial para ver los enlaces.",
        );
      }
      loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al publicar");
    } finally {
      setBusy(false);
    }
  }

  const needsPrivacy = platforms.has("tiktok") && tiktokMode === "direct" && !tiktokPrivacy;
  // Qué falta para poder publicar (se muestra bajo el botón).
  const missing = [
    !clipId && "elige un clip",
    selected.length === 0 && "marca al menos una cuenta",
    content.trim().length === 0 && "escribe el texto de la publicación (o genéralo con IA)",
    needsPrivacy && "elige la privacidad de TikTok",
    platforms.has("youtube") && title.trim().length < 2 && "pon un título para YouTube",
    tooLongForTikTok && "el clip es demasiado largo para tu cuenta de TikTok",
    tooLongForStory && "el clip dura más de 60 s: elige Reel en lugar de Historia",
    badFacebookReel && `los Reels de Facebook duran entre ${FACEBOOK_REEL_MIN_SECONDS} y ${FACEBOOK_REEL_MAX_SECONDS} s`,
  ].filter((m): m is string => !!m);
  const canPublish = missing.length === 0;

  return (
    <>
      <PageHeader title="Publicar" subtitle="Publica clips aprobados directamente en tus redes." />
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
              {clip?.processedUrl && <video src={clip.processedUrl} controls playsInline className="mx-auto max-h-72 rounded-xl bg-black" />}

              <Field label="Cuentas">
                {accounts === null ? (
                  <Spinner />
                ) : accounts.length === 0 ? (
                  <p className="text-sm text-muted">
                    No has conectado ninguna red.{" "}
                    <Link href="/settings#redes" className="text-accent">
                      Conectar en Ajustes
                    </Link>
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {accounts.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelected((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id]))}
                        className={cn(
                          "flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm transition",
                          selected.includes(a.id) ? "border-accent bg-accent/10" : "border-line bg-bg",
                        )}
                      >
                        {a.avatarUrl ? <img src={a.avatarUrl} alt="" className="size-7 rounded-full" /> : <span className="size-7 rounded-full bg-panel-2" />}
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{a.name}</span>
                          <span className="text-xs text-muted">{PLATFORM_LABEL[a.platform]}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </Field>

              <Field label="Título" hint="YouTube lo exige (2-100 caracteres). En las demás redes se usa el texto.">
                <Input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
              </Field>
              <Field label="Texto de la publicación">
                <Textarea rows={5} maxLength={2200} value={content} onChange={(e) => setContent(e.target.value)} placeholder="¡Qué golazo! ⚽🔥 #futbol" />
              </Field>
              <Button onClick={generate} loading={aiBusy} disabled={!clipId}>
                <Sparkles className="size-4" /> Escribir con IA
              </Button>
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <Field label="Programar (opcional)" hint="Vacío = publicar ahora. YouTube lo programa él mismo; en las demás redes lo publica la app.">
            <Input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
          </Field>

          {platforms.has("tiktok") && (
            <div className="space-y-3 rounded-xl border border-line bg-bg p-3">
              <p className="text-sm font-semibold">TikTok{creator ? ` · ${creator.creator_nickname}` : ""}</p>
              <Field label="Modo" hint="«Borrador» envía el vídeo a tu bandeja de TikTok y lo publicas desde el móvil.">
                <Select value={tiktokMode} onChange={(e) => setTiktokMode(e.target.value as "direct" | "draft")}>
                  <option value="direct">Publicar directamente</option>
                  <option value="draft">Borrador en la app</option>
                </Select>
              </Field>
              {tiktokMode === "direct" && (
                <>
                  <Field label="¿Quién puede verlo?" hint="Si tu app de TikTok no está auditada, solo funciona «Solo yo».">
                    <Select value={tiktokPrivacy} onChange={(e) => setTiktokPrivacy(e.target.value)} disabled={!creator}>
                      <option value="">{creator ? "Elige la privacidad" : "Cargando…"}</option>
                      {creator?.privacy_level_options.map((p) => (
                        <option key={p} value={p}>
                          {PRIVACY_LABEL[p] ?? p}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <label className="flex items-center justify-between text-sm">
                    Permitir comentarios
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={tiktokComments}
                      disabled={creator?.comment_disabled}
                      onChange={(e) => setTiktokComments(e.target.checked)}
                    />
                  </label>
                </>
              )}
              {tooLongForTikTok && <p className="text-xs text-red-300">El clip supera la duración máxima de esta cuenta ({creator?.max_video_post_duration_sec} s).</p>}
              <p className="text-xs text-muted">Al publicar aceptas la Music Usage Confirmation de TikTok.</p>
            </div>
          )}

          {platforms.has("instagram") && (
            <div className="space-y-3 rounded-xl border border-line bg-bg p-3">
              <p className="text-sm font-semibold">Instagram</p>
              <FormatPicker value={instagramFormat} onChange={setInstagramFormat} />
              {overStoryLimit && instagramFormat !== "reel" && <StoryTooLong seconds={clipSeconds} />}
            </div>
          )}

          {platforms.has("facebook") && (
            <div className="space-y-3 rounded-xl border border-line bg-bg p-3">
              <p className="text-sm font-semibold">Facebook</p>
              <FormatPicker value={facebookFormat} onChange={setFacebookFormat} />
              {overStoryLimit && facebookFormat !== "reel" && <StoryTooLong seconds={clipSeconds} />}
              {badFacebookReel && (
                <p className="text-xs text-red-300">
                  Los Reels de Facebook duran entre {FACEBOOK_REEL_MIN_SECONDS} y {FACEBOOK_REEL_MAX_SECONDS} s y este clip dura {Math.round(clipSeconds)} s.
                </p>
              )}
            </div>
          )}

          {platforms.has("youtube") && (
            <Field label="YouTube · visibilidad">
              <Select value={youtubeVisibility} onChange={(e) => setYoutubeVisibility(e.target.value)} disabled={!!schedule}>
                <option value="public">Pública</option>
                <option value="unlisted">Oculta</option>
                <option value="private">Privada</option>
              </Select>
            </Field>
          )}

          <ErrorNote message={error} />
          {okMessage && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{okMessage}</p>}
          <Button variant="primary" onClick={publish} loading={busy} disabled={!canPublish}>
            <Send className="size-4" /> {schedule ? "Programar" : "Publicar"}
          </Button>
          {!canPublish && !busy && <p className="text-xs text-muted">Para {schedule ? "programar" : "publicar"}: {missing.join(" · ")}.</p>}
          {busy && <p className="text-xs text-muted">Subiendo el vídeo a las redes… puede tardar un par de minutos.</p>}
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Historial</h2>
      {history.length === 0 ? (
        <p className="text-sm text-muted">Todavía no hay publicaciones.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {history.map(({ publication: p, clipTitle, thumbnailUrl }) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              {thumbnailUrl ? <img src={thumbnailUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" /> : <span className="size-12 shrink-0 rounded-lg bg-panel-2" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{clipTitle}</p>
                <p className="truncate text-xs text-muted">
                  {PLATFORM_LABEL[p.platform] ?? p.platform}
                  {p.platform === "instagram" || p.platform === "facebook"
                    ? (p.options?.instagramFormat ?? p.options?.facebookFormat) === "story"
                      ? " (historia)"
                      : " (Reel)"
                    : ""} · {p.accountName} · {new Date(p.scheduledAt ?? p.createdAt).toLocaleString("es")}
                </p>
                {p.errorMessage && <p className="line-clamp-2 text-xs text-red-300">{p.errorMessage}</p>}
              </div>
              {p.externalUrl && (
                <a href={p.externalUrl} target="_blank" rel="noreferrer" aria-label="Ver publicación" className="rounded-lg p-2 text-muted hover:bg-panel-2">
                  <ExternalLink className="size-4" />
                </a>
              )}
              <StatusBadge status={p.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
