"use client";

import { Film } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { formatTime } from "@/lib/client/media";
import type { ClipDTO } from "@/lib/types";

export function ClipCard({ clip, href }: { clip: ClipDTO; href?: string }) {
  return (
    <Link
      href={href ?? `/clips/${clip.id}`}
      className="hover-lift group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel transition"
    >
      <div className="relative aspect-video bg-panel-2">
        {clip.thumbnailUrl ? (
          <img src={clip.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted">
            <Film className="size-8" />
          </div>
        )}
        {clip.durationSeconds != null && (
          <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs tabular-nums">
            {formatTime(clip.durationSeconds)}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-sm font-semibold group-hover:text-accent">{clip.title}</p>
        <div className="mt-auto flex items-center justify-between">
          <StatusBadge status={clip.status} />
          <span className="text-xs text-muted">{new Date(clip.createdAt).toLocaleDateString("es")}</span>
        </div>
      </div>
    </Link>
  );
}
