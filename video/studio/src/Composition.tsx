import { AbsoluteFill, Audio, Composition, Sequence, staticFile } from "remotion";
import { Captions } from "./parts";
import { Architecture } from "./Architecture";
import { BehindTheTap, Close, ColdOpen, ControlRoom, Gap, PasserBy, Responder } from "./Scenes";
import { FPS, scene, scenes, TOTAL_FRAMES } from "./timing";

const SCENES: Record<string, React.FC> = {
  "Cold open": ColdOpen,
  "The gap": Gap,
  "The passer-by": PasserBy,
  "Behind the tap": BehindTheTap,
  "The responder": Responder,
  "The control room": ControlRoom,
  "How it's built": Architecture,
  Close,
};

export const Demo: React.FC = () => (
  <AbsoluteFill style={{ background: "#1E2A33" }}>
    {scenes.map((s, i) => {
      const Scene = SCENES[s.title];
      const next = scenes[i + 1];
      const until = next ? next.start - s.start : TOTAL_FRAMES - s.start;
      return (
        <Sequence key={s.title} from={i === 0 ? 0 : s.start} durationInFrames={i === 0 ? s.start + until : until} name={s.title}>
          <Scene />
        </Sequence>
      );
    })}
    {scenes.flatMap((s) => s.lines).map((l) => (
      <Sequence key={l.file} from={l.start} durationInFrames={l.frames + 2} layout="none">
        <Audio src={staticFile(l.file)} />
      </Sequence>
    ))}
    <Captions />
  </AbsoluteFill>
);

export const MyComposition = () => (
  <Composition id="Demo" component={Demo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
);

export { scene };
