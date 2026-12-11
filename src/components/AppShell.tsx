"use client";

import { CheckCircle2, Film, Home, ListVideo, LogOut, Send, Settings, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { api } from "@/lib/client/http";

const NAV = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/import", label: "Importar", icon: Upload },
  { href: "/clips", label: "Clips", icon: Film },
  { href: "/compilado", label: "Compilado", icon: ListVideo },
  { href: "/review", label: "Revisar", icon: CheckCircle2 },
  { href: "/publish", label: "Publicar", icon: Send },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Barra lateral en escritorio, barra inferior tipo app en móvil. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const inEditor = /^\/clips\/[^/]+$/.test(pathname);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-panel px-3 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2">
          <img src="/icon.svg" alt="" className="size-8" />
          <span className="font-bold tracking-tight">Veo Clip Studio</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                isActive(pathname, href) ? "bg-accent/15 text-accent" : "text-muted hover:bg-panel-2 hover:text-white",
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
            pathname.startsWith("/settings") ? "bg-accent/15 text-accent" : "text-muted hover:bg-panel-2",
          )}
        >
          <Settings className="size-4" /> Ajustes
        </Link>
        <button onClick={logout} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted hover:bg-panel-2">
          <LogOut className="size-4" /> Salir
        </button>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <img src="/icon.svg" alt="" className="size-7" />
            <span className="font-bold">Veo Clip Studio</span>
          </Link>
          <Link href="/settings" aria-label="Ajustes" className="rounded-lg p-2 text-muted hover:bg-panel-2">
            <Settings className="size-5" />
          </Link>
        </header>

        <main className={cn("mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-8 md:py-8", !inEditor && "pb-28 md:pb-8")}>
          {children}
        </main>

        {!inEditor && (
          <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-panel/95 pt-2 backdrop-blur md:hidden">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex flex-col items-center gap-1 py-1 text-[11px] font-medium",
                  isActive(pathname, href) ? "text-accent" : "text-muted",
                )}
              >
                <Icon className="size-5" />
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
