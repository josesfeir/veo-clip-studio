import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { FPS, OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, type EditState } from "@/lib/edit";

/**
 * Composición 9:16 (1080x1920) que usan a la vez el <Player> del editor y la
 * exportación en el navegador (@remotion/web-renderer): lo que ves es lo que
 * se exporta.
 */
export type ClipCompositionProps = {
  src: string;
  edit: EditState;
  sourceWidth: number;
  sourceHeight: number;
};

type Box = { left: number; top: number; width: number; height: number };

/** Caja que cubre todo el lienzo 9:16, desplazable con `cropX`. */
function coverBox(aspect: number, cropX: number): Box {
  let height = H;
  let width = H * aspect;
  if (width < W) {
    width = W;
    height = W / aspect;
  }
  return { width, height, left: -(width - W) * cropX, top: (H - height) / 2 };
}

/** Caja que muestra el vídeo completo dentro del lienzo. */
function fitBox(aspect: number): Box {
  let width = W;
  let height = W / aspect;
  if (height > H) {
    height = H;
    width = H * aspect;
  }
  return { width, height, left: (W - width) / 2, top: (H - height) / 2 };
}

function boxStyle(b: Box, extra?: CSSProperties): CSSProperties {
  return { position: "absolute", left: b.left, top: b.top, width: b.width, height: b.height, ...extra };
}

export function ClipComposition({ src, edit, sourceWidth, sourceHeight }: ClipCompositionProps) {
  const aspect = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 16 / 9;
  const trimBefore = Math.round(edit.trimStart * FPS);
  const common = { src, trimBefore, playbackRate: edit.playbackRate, objectFit: "fill" as const };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {edit.cropMode === "blur" && (
        <div style={boxStyle(coverBox(aspect, 0.5), { transform: "scale(1.15)", filter: "blur(36px) brightness(0.65)" })}>
          <Video {...common} muted style={{ width: "100%", height: "100%" }} />
        </div>
      )}
      <div style={boxStyle(edit.cropMode === "cover" ? coverBox(aspect, edit.cropX) : fitBox(aspect))}>
        <Video {...common} muted={edit.muted} style={{ width: "100%", height: "100%" }} />
      </div>
      {edit.template === "goal" && <GoalOverlay edit={edit} />}
      {edit.template === "highlight" && <HighlightOverlay edit={edit} />}
      {edit.template === "save" && <SaveOverlay edit={edit} />}
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------------ */
/* Plantillas                                                          */
/* ------------------------------------------------------------------ */

const font = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

function useIntro(delay = 0) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 120 } });
}

/** Desvanece al final del clip. */
function useOutro(frames = 12) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return interpolate(frame, [durationInFrames - frames, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
}

function Headline({ edit, bottom }: { edit: EditState; bottom: number }) {
  const intro = useIntro(6);
  const outro = useOutro();
  if (!edit.headline && !edit.subtitle) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        bottom,
        opacity: intro * outro,
        transform: `translateY(${(1 - intro) * 60}px)`,
        fontFamily: font,
        textAlign: "center",
      }}
    >
      {edit.headline && (
        <div
          style={{
            fontSize: 84,
            fontWeight: 900,
            lineHeight: 1.05,
            color: "#fff",
            textTransform: "uppercase",
            letterSpacing: -1,
            textShadow: "0 6px 24px rgba(0,0,0,0.75)",
          }}
        >
          {edit.headline}
        </div>
      )}
      {edit.subtitle && (
        <div style={{ marginTop: 18, fontSize: 44, fontWeight: 600, color: "#e5e7eb", textShadow: "0 4px 16px rgba(0,0,0,0.8)" }}>
          {edit.subtitle}
        </div>
      )}
    </div>
  );
}

function GoalOverlay({ edit }: { edit: EditState }) {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const badge = useIntro(0);
  const burstStart = Math.max(0, durationInFrames - Math.round(1.6 * fps));
  const burst = spring({ frame: frame - burstStart, fps, config: { damping: 9, stiffness: 140 } });
  const burstOpacity = frame >= burstStart ? Math.min(1, burst * 1.4) : 0;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 120,
          left: 60,
          padding: "16px 34px",
          borderRadius: 999,
          background: edit.accentColor,
          color: "#0b0b0f",
          fontFamily: font,
          fontWeight: 900,
          fontSize: 48,
          letterSpacing: 4,
          transform: `scale(${badge})`,
          transformOrigin: "left center",
        }}
      >
        GOL
      </div>
      <Headline edit={edit} bottom={260} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: burstOpacity }}>
        <div
          style={{
            fontFamily: font,
            fontWeight: 900,
            fontSize: 210,
            color: edit.accentColor,
            transform: `scale(${0.6 + burst * 0.4}) rotate(-6deg)`,
            textShadow: "0 0 40px rgba(0,0,0,0.6)",
            WebkitTextStroke: "6px #0b0b0f",
          }}
        >
          ¡GOOOL!
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function HighlightOverlay({ edit }: { edit: EditState }) {
  const intro = useIntro(0);
  const outro = useOutro();
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 120,
          right: 60,
          padding: "12px 26px",
          borderRadius: 14,
          border: `4px solid ${edit.accentColor}`,
          color: edit.accentColor,
          background: "rgba(0,0,0,0.45)",
          fontFamily: font,
          fontWeight: 800,
          fontSize: 38,
          letterSpacing: 6,
          opacity: intro * outro,
        }}
      >
        HIGHLIGHT
      </div>
      {(edit.headline || edit.subtitle) && (
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 300,
            width: W - 120,
            padding: "28px 48px 28px 60px",
            background: "rgba(10,10,15,0.82)",
            borderLeft: `14px solid ${edit.accentColor}`,
            borderRadius: "0 24px 24px 0",
            transform: `translateX(${(intro - 1) * (W - 120)}px)`,
            opacity: outro,
            fontFamily: font,
          }}
        >
          {edit.headline && (
            <div style={{ fontSize: 64, fontWeight: 900, color: "#fff", textTransform: "uppercase", lineHeight: 1.05 }}>
              {edit.headline}
            </div>
          )}
          {edit.subtitle && <div style={{ marginTop: 10, fontSize: 38, color: "#d1d5db" }}>{edit.subtitle}</div>}
        </div>
      )}
    </AbsoluteFill>
  );
}

function SaveOverlay({ edit }: { edit: EditState }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stamp = spring({ frame: frame - 4, fps, config: { damping: 8, stiffness: 160 } });
  const outro = useOutro();
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 160,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: Math.min(1, stamp) * outro,
          transform: `scale(${1.6 - stamp * 0.6}) rotate(-4deg)`,
        }}
      >
        <span
          style={{
            display: "inline-block",
            padding: "14px 44px",
            background: edit.accentColor,
            color: "#0b0b0f",
            fontFamily: font,
            fontWeight: 900,
            fontSize: 110,
            letterSpacing: 2,
            borderRadius: 18,
            boxShadow: "0 18px 50px rgba(0,0,0,0.5)",
          }}
        >
          ¡PARADÓN!
        </span>
      </div>
      <Headline edit={edit} bottom={260} />
    </AbsoluteFill>
  );
}
