import {
  Composition,
  Sequence,
  Track,
  SpriteSheet,
  Text,
  useCurrentFrame,
  interpolate,
  Easing,
  Spring,
} from "remotion";

export const Goal = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 10, 30], [0, 1, 0], {
    easing: Easing.easeInOutQuad,
  });

  return (
    <Composition id="Goal" width={1080} height={1920} durationFps={30} inFrame={0} outFrame={90}>
      <Sequence>
        <Track>
          {/* Fondo degradado oscuro */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              background: "linear-gradient(180deg, #1e1b4b, #000000)",
            }}
          />
          {/* Título animado */}
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              fontSize: 120,
              fontWeight: "bold",
              color: "#fbbf24",
              textAlign: "center",
              opacity,
              filter: "drop-shadow(0 0 12px rgba(251,191,36,0.6))",
            }}
          >
            ¡GOOOOL!
          </div>
        </Track>
      </Sequence>
    </Composition>
  );
};

Goal.defaultProps = {
  // Vídeo y metadatos se inyectan por props desde el backend
};
