"use client";

import { api } from "@/lib/client/http";
import { defaultRevive, REVIVE_ACCENT, type EditState, type ReviveState } from "@/lib/edit";
import type { ClipDTO, MatchDTO } from "@/lib/types";

/**
 * Los clips de un mismo jugador se editan seguidos: se recuerda su ficha
 * (número, nombre, equipo, partido y colores) para no repetirla en cada uno.
 */
const KEY = "revive:ficha";
type Identity = Pick<ReviveState, "format" | "playerNumber" | "playerName" | "team" | "matchLine" | "accent2"> & { accentColor: string };

export function rememberIdentity(edit: EditState) {
  if (!edit.revive) return;
  const { format, playerNumber, playerName, team, matchLine, accent2 } = edit.revive;
  const identity: Identity = { format, playerNumber, playerName, team, matchLine, accent2, accentColor: edit.accentColor };
  try {
    localStorage.setItem(KEY, JSON.stringify(identity));
  } catch {
    /* sin almacenamiento (modo privado): no pasa nada */
  }
}

function recallIdentity(): Partial<Identity> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Identity>;
  } catch {
    return {};
  }
}

async function matchLineFor(clip: ClipDTO): Promise<string> {
  if (!clip.matchId) return "";
  const { matches } = await api<{ matches: MatchDTO[] }>("/api/matches").catch(() => ({ matches: [] as MatchDTO[] }));
  const match = matches.find((m) => m.id === clip.matchId);
  if (!match) return "";
  const date = match.matchDate
    ? new Date(match.matchDate).toLocaleDateString("es", { day: "2-digit", month: "2-digit", year: "numeric" }).replaceAll("/", ".")
    : "";
  return [match.name, date].filter(Boolean).join(" · ").slice(0, 80);
}

/** Primera vez que se elige la plantilla en un clip: ficha del último jugador y partido del clip. */
export async function startRevive(clip: ClipDTO): Promise<Pick<EditState, "revive" | "accentColor">> {
  const { accentColor = REVIVE_ACCENT, ...identity } = recallIdentity();
  const matchLine = await matchLineFor(clip);
  return { accentColor, revive: { ...defaultRevive(), ...identity, ...(matchLine && { matchLine }) } };
}

export type PlayerGroup = { key: string; label: string; clips: ClipDTO[] };

const minuteOf = (clip: ClipDTO) => Number.parseInt(clip.edit?.revive?.minute ?? "", 10);

/** Agrupa por número y equipo los clips editados con Revive Fútbol, ordenados por minuto. */
export function groupByPlayer(clips: ClipDTO[]): PlayerGroup[] {
  const groups = new Map<string, PlayerGroup>();
  for (const clip of clips) {
    const r = clip.edit?.revive;
    if (clip.edit?.template !== "revive" || !r?.playerNumber.trim()) continue;
    const key = `${r.playerNumber.trim()}|${r.team.trim().toLowerCase()}`;
    const group = groups.get(key) ?? { key, label: [`#${r.playerNumber.trim()}`, r.playerName, r.team].filter(Boolean).join(" · "), clips: [] };
    group.clips.push(clip);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.clips.sort((a, b) => (minuteOf(a) || Infinity) - (minuteOf(b) || Infinity) || a.createdAt.localeCompare(b.createdAt));
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true }));
}
