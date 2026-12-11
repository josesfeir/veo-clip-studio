"use client";

import { ListVideo, Repeat } from "lucide-react";
import Link from "next/link";
import { Segmented, Toggle } from "@/components/editor/Segmented";
import { Button, cn, Field, Input } from "@/components/ui";
import { formatTime } from "@/lib/client/media";
import { rememberIdentity } from "@/lib/client/revive";
import { FORMAT_LABELS, FORMATS, isGoal, replayRange, REVIVE_PLAYS, type EditState, type ReviveState } from "@/lib/edit";

type Props = {
  edit: EditState;
  revive: ReviveState;
  onChange: (patch: Partial<EditState>) => void;
  /** Segundo del vídeo original que se ve ahora en la vista previa. */
  sourceTimeNow: () => number;
};

const ZOOMS = [1, 1.5, 2];

/** Ajustes del estilo Revive Fútbol: jugador, jugada, repetición e imagen. */
export function RevivePanel({ edit, revive, onChange, sourceTimeNow }: Props) {
  const set = (patch: Partial<ReviveState>) => onChange({ revive: { ...revive, ...patch } });
  /** Ficha del jugador: además se recuerda para el siguiente clip. */
  const setIdentity = (patch: Partial<ReviveState>, accentColor = edit.accentColor) => {
    const next = { ...revive, ...patch };
    onChange({ revive: next, accentColor });
    rememberIdentity({ ...edit, accentColor, revive: next });
  };
  const replay = replayRange(edit);

  return (
    <div className="flex flex-col gap-4">
      <Field label="Formato">
        <Segmented
          label="Formato"
          value={revive.format}
          onChange={(format) => setIdentity({ format })}
          options={FORMATS.map((f) => ({ value: f, label: FORMAT_LABELS[f] }))}
        />
      </Field>

      <div className="grid grid-cols-[88px_1fr] gap-2">
        <Field label="Número">
          <Input
            value={revive.playerNumber}
            inputMode="numeric"
            maxLength={3}
            onChange={(e) => setIdentity({ playerNumber: e.target.value.replace(/\D/g, "") })}
            placeholder="19"
          />
        </Field>
        <Field label="Jugador">
          <Input value={revive.playerName} maxLength={40} onChange={(e) => setIdentity({ playerName: e.target.value })} placeholder="Javier" />
        </Field>
      </div>
      <Field label="Equipo">
        <Input value={revive.team} maxLength={40} onChange={(e) => setIdentity({ team: e.target.value })} placeholder="U Tacora" />
      </Field>
      <Field label="Partido y fecha" hint="Sale en la carátula y en el cierre.">
        <Input value={revive.matchLine} maxLength={80} onChange={(e) => setIdentity({ matchLine: e.target.value })} placeholder="U Tacora vs PSG · 05.12.2026" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Color del equipo" value={edit.accentColor} onChange={(c) => setIdentity({}, c)} />
        <ColorField label="Color secundario" value={revive.accent2} onChange={(accent2) => setIdentity({ accent2 })} />
      </div>

      <Field label="Tipo de jugada">
        <Input value={revive.play} maxLength={24} onChange={(e) => set({ play: e.target.value })} placeholder="Regate" />
      </Field>
      <div className="-mt-2 flex flex-wrap gap-1.5">
        {REVIVE_PLAYS.map((play) => (
          <button
            key={play}
            onClick={() => set({ play, ...(isGoal(play) && { replay: true }) })}
            aria-pressed={revive.play === play}
            className={cn(
              "min-h-9 rounded-full border px-3 text-xs font-semibold transition",
              revive.play === play ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-white",
            )}
          >
            {play}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <Field label="Minuto">
          <Input value={revive.minute} maxLength={6} onChange={(e) => set({ minute: e.target.value.replace(/[^\d+]/g, "") })} placeholder="26" />
        </Field>
        <Field label="Detalle">
          <Input value={revive.detail} maxLength={60} onChange={(e) => set({ detail: e.target.value })} placeholder="0-1 para U Tacora" />
        </Field>
      </div>

      <Toggle label="Repetición a cámara lenta" checked={revive.replay} onChange={(v) => set({ replay: v })} />
      {revive.replay && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
          <p className="text-sm tabular-nums text-muted">
            Repite de {formatTime(replay.start)} a {formatTime(replay.end)}
          </p>
          <Button onClick={() => set({ replayStart: sourceTimeNow() })}>
            <Repeat className="size-4" /> Empezar la repetición aquí
          </Button>
          <Slider label={`Duración · ${revive.replaySeconds} s`} min={2} max={15} step={1} value={revive.replaySeconds} onChange={(replaySeconds) => set({ replaySeconds })} />
          <Field label="Zoom">
            <Segmented
              label="Zoom de la repetición"
              value={revive.replayZoom}
              onChange={(replayZoom) => set({ replayZoom })}
              options={ZOOMS.map((z) => ({ value: z, label: z === 1 ? "Sin zoom" : `${z}×` }))}
            />
          </Field>
          {revive.replayZoom > 1 && (
            <>
              <Slider label={`Zoom: horizontal · ${Math.round(revive.zoomX * 100)}%`} min={0} max={1} step={0.01} value={revive.zoomX} onChange={(zoomX) => set({ zoomX })} />
              <Slider label={`Zoom: vertical · ${Math.round(revive.zoomY * 100)}%`} min={0} max={1} step={0.01} value={revive.zoomY} onChange={(zoomY) => set({ zoomY })} />
            </>
          )}
        </div>
      )}
      <Toggle label="Aclarar jugada nocturna" checked={revive.night} onChange={(night) => set({ night })} />
      <Toggle label="Carátula y cierre en este clip" checked={revive.cards} onChange={(cards) => set({ cards })} />

      <Link href="/compilado">
        <Button className="w-full">
          <ListVideo className="size-4" /> Ir al compilado del jugador
        </Button>
      </Link>
    </div>
  );
}

function Slider({ label, onChange, ...props }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <Field label={label}>
      <input type="range" {...props} onChange={(e) => onChange(Number(e.target.value))} className="h-10 w-full" />
    </Field>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full cursor-pointer rounded-xl border border-line bg-bg p-1"
      />
    </Field>
  );
}
