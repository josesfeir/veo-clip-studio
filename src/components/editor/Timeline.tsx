"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { Button } from "@/components/ui";
import { formatTime } from "@/lib/client/media";

type Props = {
  duration: number;
  start: number;
  end: number;
  playhead: number | null;
  frames: string[];
  onChange: (start: number, end: number) => void;
  onMarkStart: () => void;
  onMarkEnd: () => void;
  /** Segundos con la pelota marcada (◆ bajo la tira). */
  marks?: number[];
  onSeekMark?: (t: number) => void;
};

const MIN_LENGTH = 0.5;

/**
 * Línea de tiempo de recorte (inspirada en react-video-editor): tira de
 * fotogramas, zona seleccionada y dos asas arrastrables con ratón o dedo.
 */
export function Timeline({ duration, start, end, playhead, frames, onChange, onMarkStart, onMarkEnd, marks = [], onSeekMark }: Props) {
  const barRef = useRef<HTMLDivElement>(null);
  const safeDuration = Math.max(duration, 0.1);
  const pct = (t: number) => `${(Math.min(Math.max(t, 0), safeDuration) / safeDuration) * 100}%`;

  function timeAt(clientX: number) {
    const rect = barRef.current!.getBoundingClientRect();
    return (Math.min(Math.max(clientX - rect.left, 0), rect.width) / rect.width) * safeDuration;
  }

  function drag(handle: "start" | "end" | "range") {
    return (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      const originT = timeAt(e.clientX);
      const origin = { start, end };

      const move = (ev: PointerEvent) => {
        const t = timeAt(ev.clientX);
        if (handle === "start") onChange(Math.min(t, origin.end - MIN_LENGTH), origin.end);
        else if (handle === "end") onChange(origin.start, Math.max(t, origin.start + MIN_LENGTH));
        else {
          const len = origin.end - origin.start;
          const s = Math.min(Math.max(origin.start + (t - originT), 0), safeDuration - len);
          onChange(s, s + len);
        }
      };
      const up = () => {
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerup", up);
        target.removeEventListener("pointercancel", up);
      };
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerup", up);
      target.addEventListener("pointercancel", up);
    };
  }

  const nudge = (which: "start" | "end", delta: number) => {
    if (which === "start") onChange(Math.min(Math.max(0, start + delta), end - MIN_LENGTH), end);
    else onChange(start, Math.max(Math.min(safeDuration, end + delta), start + MIN_LENGTH));
  };

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between text-xs text-muted tabular-nums">
        <span>0:00.0</span>
        <span className="font-semibold text-white">
          Selección {formatTime(start)} – {formatTime(end)} · {(end - start).toFixed(1)} s
        </span>
        <span>{formatTime(safeDuration)}</span>
      </div>

      <div ref={barRef} className="relative h-16 touch-none overflow-hidden rounded-xl border border-line bg-panel-2">
        <div className="absolute inset-0 flex">
          {frames.map((src, i) => (
            <img key={i} src={src} alt="" className="h-full min-w-0 flex-1 object-cover" draggable={false} />
          ))}
        </div>
        <div className="absolute inset-y-0 left-0 bg-black/65" style={{ width: pct(start) }} />
        <div className="absolute inset-y-0 right-0 bg-black/65" style={{ left: pct(end) }} />
        <div
          className="absolute inset-y-0 cursor-grab border-y-2 border-accent active:cursor-grabbing"
          style={{ left: pct(start), width: `calc(${pct(end)} - ${pct(start)})` }}
          onPointerDown={drag("range")}
        />
        {(["start", "end"] as const).map((h) => (
          <div
            key={h}
            role="slider"
            aria-label={h === "start" ? "Inicio del recorte" : "Fin del recorte"}
            aria-valuenow={h === "start" ? start : end}
            className="absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize items-center justify-center"
            style={{ left: pct(h === "start" ? start : end) }}
            onPointerDown={drag(h)}
          >
            <div className="h-full w-2.5 rounded-sm bg-accent shadow" />
          </div>
        ))}
        {playhead != null && (
          <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-white" style={{ left: pct(playhead) }} />
        )}
      </div>

      {marks.length > 0 && (
        <div className="relative mt-1 h-4" aria-label="Marcas de la pelota">
          {marks.map((t) => (
            <button
              key={t}
              type="button"
              title={`Pelota en ${formatTime(t)}`}
              aria-label={`Ir a la marca de ${formatTime(t)}`}
              onClick={() => onSeekMark?.(t)}
              className="absolute top-0 -translate-x-1/2 text-[11px] leading-4 text-accent hover:text-white"
              style={{ left: pct(t) }}
            >
              ◆
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button onClick={() => nudge("start", -0.1)}>Inicio −0,1</Button>
        <Button onClick={() => nudge("start", 0.1)}>Inicio +0,1</Button>
        <Button onClick={() => nudge("end", -0.1)}>Fin −0,1</Button>
        <Button onClick={() => nudge("end", 0.1)}>Fin +0,1</Button>
        <Button onClick={onMarkStart} className="col-span-1 sm:col-span-2">
          Marcar inicio aquí
        </Button>
        <Button onClick={onMarkEnd} className="col-span-1 sm:col-span-2">
          Marcar fin aquí
        </Button>
      </div>
    </div>
  );
}
