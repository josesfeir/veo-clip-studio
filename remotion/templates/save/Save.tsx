import { Composition, Sequence, Track, interpolate, Easing } from "remotion";

export const Save = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8, 25], [0, 1, 0], {
    easing: Easing.easeInOutQuad,
  });

  return (
    <Composition
      id="Save"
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
              background: "linear-gradient(180deg, #14532d, #000000)",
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
              color: "#4ade80",
              textAlign: "center",
              opacity,
              filter: "drop-shadow(0 0 12px rgba(74,222,128,0.5))",
            }}
          >
            ¡QUÉ ATAJADÓN!
          </div>
        </Track>
      </Sequence>
    </Composition>
  );
};
