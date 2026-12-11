import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Freeze, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import {
  defaultRevive,
  FPS,
  isGoal,
  REPLAY_RATE,
  replayRange,
  reviveTimeline,
  TRANSITION_FRAMES as T,
  type EditState,
  type ReviveSegment,
  type ReviveTransition,
} from "@/lib/edit";
import { boxStyle, coverBox, fitBox } from "@/remotion/framing";

/**
 * Estilo Revive Fútbol: compilado de jugadas de un jugador. Carátula con su
 * número, cada jugada con su rótulo (tipo y minuto) y contador, los goles en
 * amarillo con repetición a cámara lenta, y cierre. La misma composición sirve
 * para un clip suelto (editor) y para el compilado de varios.
 */
export type RevivePlay = { src: string; edit: EditState; sourceWidth: number; sourceHeight: number };
export type ReviveCompositionProps = { plays: RevivePlay[]; cards: boolean };

const display = "Impact, Haettenschweiler, Anton, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const sans = "Arial, Helvetica, sans-serif";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const DAY_FILTER = "contrast(1.07) saturate(1.25) brightness(1.02)";
const NIGHT_FILTER = "brightness(1.9) contrast(1.05) saturate(1.3)";
const GOAL_COLOR = "#ffc400";

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Versión oscura del color del equipo, para fondos y etiquetas. */
function dark(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex).map((c) => Math.round(c * 0.27));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Texto negro o blanco según lo claro que sea el fondo. */
function inkOn(hex: string): string {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#000" : "#fff";
}

/** Tamaño de letra que cabe en `width`, con `em` como anchura media por carácter. */
function fit(text: string, max: number, width: number, em = 0.55): number {
  return Math.min(max, Math.floor(width / (Math.max(1, text.length) * em)));
}

export function ReviveComposition({ plays, cards }: ReviveCompositionProps) {
  const { segments } = reviveTimeline(
    plays.map((p) => p.edit),
    cards,
  );
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {segments.map((segment, i) => (
        <Sequence key={`${segment.kind}-${i}`} from={segment.from} durationInFrames={segment.frames} premountFor={FPS}>
          <Transitioned segment={segment} exit={segments[i + 1]?.transition ?? null}>
            {segment.kind === "play" || segment.kind === "replay" ? (
              <Play
                play={plays[segment.index]}
                replay={segment.kind === "replay"}
                frames={segment.frames}
                counter={plays.length > 1 ? `${segment.index + 1}/${plays.length}` : null}
                fadeIn={i > 0}
                fadeOut={i < segments.length - 1}
              />
            ) : (
              <TitleCard play={plays[0]} kind={segment.kind} frames={segment.frames} count={plays.length} />
            )}
          </Transitioned>
        </Sequence>
      ))}
      {segments.map((segment, i) =>
        segment.transition === "white" || segment.transition === "black" ? (
          <Sequence key={`flash-${i}`} from={segment.from} durationInFrames={T}>
            <Flash color={segment.transition === "white" ? "#fff" : "#000"} />
          </Sequence>
        ) : null,
      )}
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------------ */
/* Transiciones                                                        */
/* ------------------------------------------------------------------ */

function Transitioned({ segment, exit, children }: { segment: ReviveSegment; exit: ReviveTransition | null; children: ReactNode }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const enterP = segment.transition ? interpolate(frame, [0, T], [0, 1], clamp) : 1;
  const exitP = exit ? interpolate(frame, [segment.frames - T, segment.frames], [0, 1], clamp) : 0;

  let x = 0;
  let opacity = 1;
  if (segment.transition === "slide") x += (1 - enterP) * width;
  // El destello tapa el cambio: la jugada nueva aparece de golpe en su punto más alto.
  if (segment.transition === "white" || segment.transition === "black") opacity = enterP < 0.5 ? 0 : 1;
  if (segment.transition === "zoom") opacity = interpolate(enterP, [0.4, 1], [0, 1], clamp);
  if (exit === "slide") x -= exitP * width;
  const scale = exit === "zoom" ? 1 + exitP * 1.2 : 1;

  return <AbsoluteFill style={{ opacity, transform: `translateX(${x}px) scale(${scale})`, overflow: "hidden" }}>{children}</AbsoluteFill>;
}

function Flash({ color }: { color: string }) {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: color, opacity: interpolate(frame, [0, T / 2, T], [0, 1, 0], clamp) }} />;
}

/* ------------------------------------------------------------------ */
/* Vídeo encuadrado                                                    */
/* ------------------------------------------------------------------ */

function Footage({
  play,
  start,
  rate,
  muted,
  volume,
}: {
  play: RevivePlay;
  start: number;
  rate: number;
  muted: boolean;
  volume?: (frame: number) => number;
}) {
  const { width, height } = useVideoConfig();
  const { edit, sourceWidth, sourceHeight } = play;
  const aspect = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 16 / 9;
  const common = {
    src: play.src,
    trimBefore: Math.round(start * FPS),
    playbackRate: rate,
    objectFit: "fill" as const,
    style: { width: "100%", height: "100%" },
  };
  // Con el mismo formato que el vídeo no queda nada que desenfocar alrededor.
  const blurred = edit.cropMode === "blur" && Math.abs(aspect - width / height) > 0.02;
  return (
    <>
      {blurred && (
        <div style={boxStyle(coverBox(aspect, 0.5, width, height), { transform: "scale(1.15)", filter: "blur(36px) brightness(0.65)" })}>
          <Video {...common} muted />
        </div>
      )}
      <div style={boxStyle(edit.cropMode === "cover" ? coverBox(aspect, edit.cropX, width, height) : fitBox(aspect, width, height))}>
        <Video {...common} muted={muted} volume={volume ?? 1} preservePitch />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Jugada y repetición                                                 */
/* ------------------------------------------------------------------ */

const tag: CSSProperties = {
  position: "absolute",
  padding: "14px 18px",
  fontFamily: display,
  fontSize: 46,
  lineHeight: 1,
  whiteSpace: "pre",
};

function Play({
  play,
  replay,
  frames,
  counter,
  fadeIn,
  fadeOut,
}: {
  play: RevivePlay;
  replay: boolean;
  frames: number;
  counter: string | null;
  fadeIn: boolean;
  fadeOut: boolean;
}) {
  const { width, height } = useVideoConfig();
  const { edit } = play;
  const r = edit.revive ?? defaultRevive();
  const portrait = height > width;
  const volume = (f: number) =>
    (replay ? 0.7 : 1) *
    (fadeIn ? interpolate(f, [0, T], [0, 1], clamp) : 1) *
    (fadeOut ? interpolate(f, [frames - T, frames], [1, 0], clamp) : 1);
  const top = portrait ? 150 : 36;
  const who = [r.playerNumber && `#${r.playerNumber}`, r.playerName].filter(Boolean).join("  ").toUpperCase();

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill
        style={{
          filter: r.night ? NIGHT_FILTER : DAY_FILTER,
          transform: `scale(${replay ? r.replayZoom : 1})`,
          transformOrigin: `${r.zoomX * 100}% ${r.zoomY * 100}%`,
        }}
      >
        <Footage
          play={play}
          start={replay ? replayRange(edit).start : edit.trimStart}
          rate={replay ? REPLAY_RATE : edit.playbackRate}
          muted={edit.muted}
          volume={volume}
        />
      </AbsoluteFill>
      {replay ? (
        <>
          <AbsoluteFill style={{ backgroundImage: "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.7) 100%)" }} />
          <div style={{ position: "absolute", top: portrait ? 260 : 44, left: 0, width, display: "flex", justifyContent: "center" }}>
            <div
              style={{
                padding: "14px 20px",
                fontFamily: display,
                fontSize: 64,
                lineHeight: 1,
                color: "#fff",
                background: "rgba(208,0,0,0.9)",
                whiteSpace: "nowrap",
              }}
            >
              ● REPETICIÓN
            </div>
          </div>
        </>
      ) : (
        <>
          {who && <div style={{ ...tag, top, left: 44, color: "#fff", background: dark(edit.accentColor, 0.8) }}>{who}</div>}
          {counter && <div style={{ ...tag, top, right: 44, color: inkOn(r.accent2), background: r.accent2 }}>{counter}</div>}
          <PlayLabel edit={edit} portrait={portrait} />
        </>
      )}
    </AbsoluteFill>
  );
}

/** Rótulo del tipo de jugada y su minuto: entra deslizando desde la izquierda. */
function PlayLabel({ edit, portrait }: { edit: EditState; portrait: boolean }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const r = edit.revive ?? defaultRevive();
  const goal = isGoal(r.play);
  const until = (goal ? 7 : 5.5) * FPS;
  const slide = interpolate(frame, [0, FPS / 2], [-1, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const opacity = interpolate(frame, [until, until + 0.4 * FPS], [1, 0], clamp);
  const background = goal ? GOAL_COLOR : edit.accentColor;
  const label = r.play.toUpperCase();
  const sub = [r.minute && `MINUTO ${r.minute}'`, r.detail].filter(Boolean).join(" · ").toUpperCase();
  const room = width - 140;

  return (
    <div
      style={{
        position: "absolute",
        left: 38,
        bottom: portrait ? 380 : 72,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 18,
        opacity,
        transform: `translateX(${slide * width}px)`,
        whiteSpace: "nowrap",
      }}
    >
      {label && (
        <div
          style={{
            padding: "14px 22px",
            fontFamily: display,
            fontSize: fit(label, goal ? 120 : 104, room),
            lineHeight: 1,
            color: inkOn(background),
            background,
          }}
        >
          {label}
        </div>
      )}
      {sub && (
        <div
          style={{
            padding: 14,
            fontFamily: sans,
            fontWeight: 700,
            fontSize: fit(sub, 46, room, 0.68),
            lineHeight: 1,
            color: "#000",
            background: "rgba(255,255,255,0.95)",
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Carátula y cierre                                                   */
/* ------------------------------------------------------------------ */

function TitleCard({ play, kind, frames, count }: { play: RevivePlay; kind: "intro" | "outro"; frames: number; count: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { edit } = play;
  const r = edit.revive ?? defaultRevive();
  const portrait = height > width;
  const fade = interpolate(frame, [0, 0.4 * FPS], [0, 1], clamp);
  const slide = interpolate(frame, [0, 0.45 * FPS], [-width, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const captionOpacity = interpolate(frame, [0.6 * FPS, FPS], [0, 1], clamp);
  const black =
    kind === "intro"
      ? interpolate(frame, [0, 0.35 * FPS], [1, 0], clamp)
      : interpolate(frame, [frames - 0.6 * FPS, frames - 1], [0, 1], clamp);

  const left = portrait ? 80 : 120;
  const number = `#${r.playerNumber}`;
  const name = (r.playerName || r.team).toUpperCase();
  const team = r.playerName ? r.team.toUpperCase() : "";
  const match = r.matchLine.toUpperCase();
  // En horizontal el número ocupa la derecha: el nombre no debe pisarlo.
  const nameRoom = portrait ? width - left * 2 : 1040;
  const caption =
    kind === "intro"
      ? count > 1
        ? "MEJORES JUGADAS"
        : "JUGADA DESTACADA"
      : count > 1
        ? `${count} JUGADAS DESTACADAS`
        : "JUGADA DESTACADA";

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ filter: "blur(18px) brightness(0.6) saturate(0.8)", transform: "scale(1.06)" }}>
        <Freeze frame={0}>
          <Footage play={play} start={(edit.trimStart + edit.trimEnd) / 2} rate={1} muted />
        </Freeze>
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: dark(edit.accentColor, 0.55) }} />
      <div style={{ position: "absolute", left: 0, top: 0, width, height: 10, background: edit.accentColor }} />
      <div style={{ position: "absolute", left: 0, bottom: 0, width, height: 18, background: edit.accentColor }} />
      {r.playerNumber && (
        <div
          style={{
            position: "absolute",
            right: 60,
            top: portrait ? 1060 : 340,
            fontFamily: display,
            fontSize: portrait ? fit(number, 560, width - 120) : fit(number, 430, 720),
            lineHeight: 1,
            color: edit.accentColor,
            opacity: fade * 0.9,
            whiteSpace: "nowrap",
          }}
        >
          {number}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left,
          top: portrait ? 320 : 145,
          fontFamily: sans,
          fontWeight: 700,
          fontSize: fit(match, 40, width - left * 2, 0.68),
          lineHeight: 1,
          color: "rgba(255,255,255,0.85)",
          opacity: fade,
          whiteSpace: "nowrap",
        }}
      >
        {match}
      </div>
      <div
        style={{
          position: "absolute",
          left,
          top: portrait ? 460 : 345,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 34,
          transform: `translateX(${slide}px)`,
          whiteSpace: "nowrap",
        }}
      >
        <div style={{ fontFamily: display, fontSize: fit(name, 170, nameRoom), lineHeight: 1, color: "#fff", textShadow: "6px 6px 0 rgba(0,0,0,0.6)" }}>
          {name}
        </div>
        {team && (
          <div
            style={{
              padding: 18,
              fontFamily: sans,
              fontWeight: 700,
              fontSize: fit(team, 58, nameRoom, 0.72),
              lineHeight: 1,
              color: inkOn(r.accent2),
              background: r.accent2,
            }}
          >
            {team}
          </div>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left,
          top: portrait ? 860 : 735,
          fontFamily: display,
          fontSize: 90,
          lineHeight: 1,
          color: r.accent2,
          opacity: captionOpacity,
          whiteSpace: "nowrap",
        }}
      >
        {caption}
      </div>
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: black }} />
    </AbsoluteFill>
  );
}
