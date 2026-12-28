"use client";

import { Check, Copy, Link2, Unlink } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Card, ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";
import type { PlatformStatusDTO, SocialAccountDTO } from "@/lib/types";

const GUIDE: Record<PlatformStatusDTO["platform"], { portal: string; url: string }> = {
  youtube: { portal: "Google Cloud Console", url: "https://console.cloud.google.com/apis/credentials" },
  tiktok: { portal: "TikTok for Developers", url: "https://developers.tiktok.com/apps" },
  instagram: { portal: "Meta for Developers", url: "https://developers.facebook.com/apps" },
  facebook: { portal: "Meta for Developers", url: "https://developers.facebook.com/apps" },
};

function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true))}
      className="flex w-full items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1.5 text-left font-mono text-xs break-all hover:border-accent"
    >
      {done ? <Check className="size-3.5 shrink-0 text-emerald-300" /> : <Copy className="size-3.5 shrink-0 text-muted" />}
      {text}
    </button>
  );
}

/** Conexión directa (OAuth) con YouTube, TikTok, Instagram y Facebook. */
export function SocialAccountsCard() {
  const [accounts, setAccounts] = useState<SocialAccountDTO[] | null>(null);
  const [platforms, setPlatforms] = useState<PlatformStatusDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () =>
    api<{ accounts: SocialAccountDTO[]; platforms: PlatformStatusDTO[] }>("/api/social/accounts")
      .then((r) => {
        setAccounts(r.accounts);
        setPlatforms(r.platforms);
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error")) setError(params.get("error"));
    if (params.get("connected")) setNotice(`Conectado: ${params.get("connected")}`);
    if (params.size) window.history.replaceState(null, "", "/settings#redes");
    load();
  }, []);

  async function disconnect(id: string) {
    await api("/api/social/accounts", { method: "DELETE", json: { id } });
    load();
  }

  return (
    <Card className="lg:col-span-2">
      <div id="redes" className="scroll-mt-20">
        <h2 className="font-semibold">Redes sociales</h2>
        <p className="mt-1 text-sm text-muted">
          La app publica directamente con las APIs oficiales. Cada red necesita una app de desarrollador tuya (gratis): crea la app,
          registra la URL de redirección que ves abajo y pega sus claves en las variables de entorno de EasyPanel.
        </p>
      </div>
      <div className="mt-3 space-y-2">
        <ErrorNote message={error} />
        {notice && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{notice}</p>}
      </div>

      {!accounts ? (
        <Spinner className="mt-4" />
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {platforms.map((p) => {
            const connected = accounts.filter((a) => a.platform === p.platform);
            return (
              <div key={p.platform} className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-3">
                <p className="font-semibold">{p.label}</p>
                {connected.map((a) => (
                  <div key={a.id} className="flex items-center gap-2">
                    {a.avatarUrl ? <img src={a.avatarUrl} alt="" className="size-8 rounded-full" /> : <span className="size-8 rounded-full bg-panel-2" />}
                    <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
                    <Button variant="ghost" className="px-2" aria-label={`Desconectar ${a.name}`} onClick={() => disconnect(a.id)}>
                      <Unlink className="size-4" />
                    </Button>
                  </div>
                ))}
                {p.configured ? (
                  <a href={`/api/social/${p.platform}/connect`} className="mt-auto">
                    <Button variant={connected.length ? "secondary" : "primary"} className="w-full">
                      <Link2 className="size-4" /> {connected.length ? "Conectar otra cuenta" : `Conectar ${p.label}`}
                    </Button>
                  </a>
                ) : (
                  <div className="space-y-2 text-xs text-muted">
                    <p>
                      Falta configurar en EasyPanel: <span className="font-mono text-white">{p.envVars.join(", ")}</span>
                    </p>
                    <p>
                      Crea la app en{" "}
                      <a href={GUIDE[p.platform].url} target="_blank" rel="noreferrer" className="text-accent">
                        {GUIDE[p.platform].portal}
                      </a>{" "}
                      y registra esta URL de redirección:
                    </p>
                  </div>
                )}
                <div className="space-y-1">
                  {p.configured && <p className="text-xs text-muted">URL de redirección registrada:</p>}
                  <CopyText text={p.redirectUri} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
