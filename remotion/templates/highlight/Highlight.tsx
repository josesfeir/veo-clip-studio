import { Composition, Sequence, Track, interpolate, Easing } from "remotion";

export const Highlight = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8, 25], [0, 1, 0], {
    easing: Easing.easeInOutQuad,
  });

  return (
    <Composition
      id="Highlight"
      width={1080}
      height={1920}
      durationFps={30}
      inFrame={0}
      outFrame={75}
    >
      <Sequence>
        <Track>
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              background: "linear-gradient(180deg, #0f172a, #000000)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              fontSize: 96,
              fontWeight: "700",
              color: "#22d3ee",
              textAlign: "center",
              opacity,
              filter: "drop-shadow(0 0 12px rgba(34,211,238,0.5))",
            }}
          >
            ¡QUÉ JUGADA!
          </div>
        </Track>
      </Sequence>
    </Composition>
  );
};
