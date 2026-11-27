"use client";

import { CheckCircle2, LogOut, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, ErrorNote, Field, Input, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/client/http";

type Status = { database: boolean; blob: boolean; anthropic: boolean; postiz: boolean; encryption: boolean; postizUrl: string };
type VeoSession = { email: string | null; valid: boolean; updatedAt: string } | null;

const SERVICES: { key: keyof Omit<Status, "postizUrl">; name: string; env: string }[] = [
  { key: "database", name: "Postgres (Neon)", env: "DATABASE_URL" },
  { key: "blob", name: "Vercel Blob", env: "BLOB_READ_WRITE_TOKEN" },
  { key: "postiz", name: "Postiz", env: "POSTIZ_API_KEY" },
  { key: "anthropic", name: "Claude (IA)", env: "ANTHROPIC_API_KEY" },
  { key: "encryption", name: "Cifrado de sesión Veo", env: "ENCRYPTION_KEY" },
];

export default function SettingsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [veo, setVeo] = useState<VeoSession | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadVeo = () => api<{ session: VeoSession }>("/api/veo/session").then((r) => setVeo(r.session));

  useEffect(() => {
    api<Status>("/api/status").then(setStatus).catch((e) => setError(e.message));
    loadVeo().catch(() => setVeo(null));
  }, []);

  async function connect(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/veo/session", { method: "POST", json: { email, password } });
      setPassword("");
      await loadVeo();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    await api("/api/veo/session", { method: "DELETE" });
    setVeo(null);
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Servicios</h2>
          <p className="mt-1 text-sm text-muted">Se configuran como variables de entorno en Vercel (Settings → Environment Variables).</p>
          {!status ? (
            <Spinner className="mt-4" />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {SERVICES.map((s) => (
                <li key={s.key} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium">{s.name}</p>
                    <p className="font-mono text-xs text-muted">{s.env}</p>
                  </div>
                  {status[s.key] ? (
                    <CheckCircle2 className="size-5 text-emerald-300" aria-label="Configurado" />
                  ) : (
                    <XCircle className="size-5 text-red-300" aria-label="Falta" />
                  )}
                </li>
              ))}
            </ul>
          )}
          {status && <p className="mt-3 truncate text-xs text-muted">API de Postiz: {status.postizUrl}</p>}
        </Card>

        <Card>
          <h2 className="font-semibold">Cuenta de Veo</h2>
          <p className="mt-1 text-sm text-muted">
            Solo hace falta para partidos privados. Playwright inicia sesión una vez y se guardan únicamente las cookies, cifradas.
            La contraseña no se almacena.
          </p>
          {veo === undefined ? (
            <Spinner className="mt-4" />
          ) : veo ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-bg p-3">
              <div className="text-sm">
                <p className="font-medium">{veo.email ?? "Conectada"}</p>
                <p className="text-xs text-muted">Actualizada {new Date(veo.updatedAt).toLocaleString("es")}</p>
              </div>
              <Button variant="danger" onClick={disconnect}>
                Desconectar
              </Button>
            </div>
          ) : (
            <form onSubmit={connect} className="mt-4 flex flex-col gap-3">
              <Field label="Email de Veo">
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="Contraseña de Veo">
                <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
              </Field>
              <Button type="submit" variant="primary" loading={busy}>
                Conectar Veo
              </Button>
              {busy && <p className="text-xs text-muted">Iniciando sesión con Chromium… hasta un minuto.</p>}
            </form>
          )}
          <div className="mt-3">
            <ErrorNote message={error} />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <Button onClick={logout} className="w-full sm:w-auto">
            <LogOut className="size-4" /> Cerrar sesión
          </Button>
        </Card>
      </div>
    </>
  );
}
