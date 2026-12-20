import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import execution from "./execution.json";
import { C, fadeIn, FONT, Fog, Kicker, Phone, rise } from "./parts";
import { FPS, scene } from "./timing";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Frame (relative to the scene) at which line n of the scene starts.
const at = (title: string, n: number) => {
  const s = scene(title);
  return s.lines[Math.min(n, s.lines.length - 1)].start - s.start;
};

function Big({ children, size = 96, color = C.frost, style }: { children: ReactNode; size?: number; color?: string; style?: React.CSSProperties }) {
  return (
    <div style={{ fontFamily: FONT, fontSize: size, fontWeight: 500, fontStretch: "122%", color, lineHeight: 1.05, ...style }}>
      {children}
    </div>
  );
}

function Shown({ from, children, style }: { from: number; children: ReactNode; style?: React.CSSProperties }) {
  const f = useCurrentFrame();
  return <div style={{ opacity: fadeIn(f, from), transform: `translateY(${rise(f, from)}px)`, ...style }}>{children}</div>;
}

export function ColdOpen() {
  const f = useCurrentFrame();
  const lamp = interpolate(f, [0, 40], [0, 1], clamp);
  return (
    <AbsoluteFill>
      <Fog lamp={lamp} lampX={70} />
      <AbsoluteFill style={{ padding: "180px 160px", justifyContent: "center" }}>
        <Shown from={6}>
          <Kicker>Delhi · 11:40 PM · 7°C</Kicker>
        </Shown>
        <Shown from={50} style={{ marginTop: 28 }}>
          <Big size={84}>Outside Old Delhi station,</Big>
          <Big size={84} color={C.lichen}>
            a man is asleep on the pavement.
          </Big>
        </Shown>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Gap() {
  const f = useCurrentFrame();
  const t = "The gap";
  const beds = Math.round(interpolate(f, [at(t, 0), at(t, 0) + 45], [0, 9717], clamp));
  return (
    <AbsoluteFill>
      <Fog lamp={0.5} lampX={20} />
      <AbsoluteFill style={{ padding: "150px 160px", gap: 70 }}>
        <div style={{ display: "flex", gap: 120 }}>
          <Shown from={at(t, 0)}>
            <Big size={170} color={C.sodium}>
              {beds.toLocaleString("en-IN")}
            </Big>
            <Kicker color={C.lichen}>empty shelter beds, night of 18 Dec 2026</Kicker>
          </Shown>
          <Shown from={at(t, 1)}>
            <Big size={170} color={C.emberText}>
              474
            </Big>
            <Kicker color={C.lichen}>homeless deaths in 56 days, last winter</Kicker>
          </Shown>
        </div>
        <Shown from={at(t, 2)} style={{ display: "flex", gap: 24, alignItems: "center" }}>
          {["Shelter beds", "Rescue vans", "Helpline 14461"].map((x) => (
            <div key={x} style={{ fontFamily: FONT, fontSize: 34, color: C.frost, padding: "16px 28px", border: `1.5px solid ${C.mist}`, borderRadius: 14 }}>
              {x}
            </div>
          ))}
          <div style={{ fontFamily: FONT, fontSize: 34, color: C.sodium, marginLeft: 20 }}>…and no link to the person walking past</div>
        </Shown>
        <Shown from={at(t, 0)}>
          <div style={{ fontFamily: FONT, fontSize: 24, color: C.slate }}>
            Sources: DUSIB occupancy report (248 shelters reporting); Centre for Holistic Development, via NHRC notice, Jan 2025
          </div>
        </Shown>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Side({ items, title }: { title: string; items: { from: number; text: ReactNode; tone?: string }[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 26, width: 760 }}>
      <Kicker>{title}</Kicker>
      {items.map((it, i) => (
        <Shown key={i} from={it.from}>
          <div style={{ fontFamily: FONT, fontSize: 46, lineHeight: 1.2, color: it.tone ?? C.frost, fontStretch: "110%" }}>{it.text}</div>
        </Shown>
      ))}
    </div>
  );
}

export function PasserBy() {
  const t = "The passer-by";
  const danger = at(t, scene(t).lines.length - 1);
  return (
    <AbsoluteFill>
      <Fog lamp={0.45} lampX={30} />
      <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 120 }}>
        <div style={{ position: "relative", width: 418, height: 892 }}>
          <Sequence durationInFrames={danger} layout="none">
            <Phone src="clips/report.webm" from={0} rate={0.62} />
          </Sequence>
          <Sequence from={danger} layout="none">
            <Phone src="clips/danger.webm" from={6.5} />
          </Sequence>
        </div>
        <Side
          title="1. Someone sees a person in the cold"
          items={[
            { from: at(t, 2), text: "कोई ठंड में बाहर है? Hindi or English, one tap." },
            { from: at(t, 4), text: "Location, how many people, what they noticed, a photo of the spot." },
            { from: at(t, 6), text: "Nearest shelter that fits, free beds last night, the caretaker's number." },
            { from: danger, text: "Not responding? Call 112 comes first.", tone: C.emberText },
          ]}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

const STATES = [
  { name: "Plan", label: "Plan the case" },
  { name: "Offer", label: "Offer: 2 nearest shelter caretakers" },
  { name: "AwaitOutcome", label: "Taken: wait for the outcome" },
  { name: "Close", label: "Close the case" },
];

export function BehindTheTap() {
  const f = useCurrentFrame();
  const t = "Behind the tap";
  const s = scene(t);
  // Replays the real run: 24.6 s of Step Functions history squeezed into the first 70% of the scene.
  const scale = (s.frames * 0.7) / 24.7;
  const entered = (name: string) => execution.find((e) => e.state === name && e.type.endsWith("Entered"))!.t;
  return (
    <AbsoluteFill>
      <Fog lamp={0.35} lampX={80} />
      <AbsoluteFill style={{ padding: "120px 150px", gap: 40 }}>
        <Kicker>2. AWS Step Functions runs the responder chain (a real run, 20 Dec 2026)</Kicker>
        <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
          {STATES.map((st, i) => {
            const on = f >= entered(st.name) * scale + 10;
            return (
              <div key={st.name} style={{ display: "flex", alignItems: "center", gap: 22 }}>
                <div
                  style={{
                    width: 340,
                    padding: "26px 26px",
                    borderRadius: 18,
                    border: `2px solid ${on ? C.sodium : C.mist}`,
                    background: on ? "rgba(242,165,65,0.12)" : C.haze,
                    fontFamily: FONT,
                    color: on ? C.frost : C.slate,
                  }}
                >
                  <div style={{ fontSize: 30, fontWeight: 500 }}>{st.name}</div>
                  <div style={{ fontSize: 24, marginTop: 6 }}>{st.label}</div>
                  <div style={{ fontSize: 24, marginTop: 10, color: on ? C.sodium : C.slate }}>+{entered(st.name).toFixed(1)} s</div>
                </div>
                {i < STATES.length - 1 && <div style={{ color: C.slate, fontSize: 40 }}>→</div>}
              </div>
            );
          })}
        </div>
        <Shown from={at(t, 2)} style={{ display: "flex", gap: 20, alignItems: "center", fontFamily: FONT, fontSize: 32, color: C.lichen }}>
          If nobody takes it:
          {["Caretakers · 8 min", "Volunteers in the area · 10 min", "DUSIB rescue vans · 15 min"].map((x) => (
            <span key={x} style={{ color: C.frost, padding: "10px 20px", border: `1.5px solid ${C.mist}`, borderRadius: 12 }}>
              {x}
            </span>
          ))}
        </Shown>
        <Shown from={at(t, 3)} style={{ fontFamily: FONT, fontSize: 36, color: C.emberText }}>
          A woman or children: never offered to volunteers.
        </Shown>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Responder() {
  const t = "The responder";
  const last = at(t, scene(t).lines.length - 1);
  return (
    <AbsoluteFill>
      <Fog lamp={0.4} lampX={60} />
      <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 90 }}>
        <Phone src="clips/responder.webm" from={4} rate={0.95} />
        <Sequence from={last} layout="none">
          <Phone src="clips/report.webm" from={58} style={{ opacity: 1 }} />
        </Sequence>
        <Side
          title="3. A caretaker takes the case"
          items={[
            { from: at(t, 0), text: "A one-time link. One tap and it's theirs; nobody else is sent." },
            { from: at(t, 2), text: "The photo, every face blurred by Amazon Rekognition." },
            { from: last, text: "The reporter sees: taken to a shelter.", tone: C.moss },
          ]}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function ControlRoom() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Fog lamp={0.3} />
      <AbsoluteFill style={{ padding: "90px 120px", gap: 26 }}>
        <Kicker>4. The control room</Kicker>
        <div style={{ position: "relative", borderRadius: 20, overflow: "hidden", boxShadow: `0 0 0 2px ${C.mist}`, width: 1440 * 0.95, height: 900 * 0.95 * 0.86 }}>
          <ConsoleClip />
          <div style={{ position: "absolute", top: 18, right: 22, fontFamily: FONT, fontSize: 22, color: C.onSodium, background: C.sodium, padding: "6px 14px", borderRadius: 10, opacity: fadeIn(f, 10) }}>
            Sample data
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function ConsoleClip() {
  return (
    <OffthreadVideo
      src={staticFile("clips/console.webm")}
      trimBefore={Math.round(3 * FPS)}
      muted
      style={{ position: "absolute", inset: 0, width: 1440 * 0.95, height: 900 * 0.95, objectFit: "cover", objectPosition: "top left" }}
    />
  );
}

const SERVICES = ["Lambda", "API Gateway", "Step Functions", "DynamoDB", "Cognito", "Amazon Location", "Rekognition", "Amplify", "S3", "EventBridge", "SNS"];

export function Built() {
  const f = useCurrentFrame();
  const t = "How it's built";
  const step = (at(t, 1) - 6) / SERVICES.length;
  return (
    <AbsoluteFill>
      <Fog lamp={0.5} lampX={50} />
      <AbsoluteFill style={{ padding: "130px 160px", gap: 40 }}>
        <Kicker>5. Built on AWS, in Mumbai (ap-south-1)</Kicker>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 22 }}>
          {SERVICES.map((name, i) => {
            const on = f >= 6 + i * step;
            return (
              <div key={name} style={{ fontFamily: FONT, fontSize: 36, fontWeight: 500, padding: "26px 28px", borderRadius: 16, color: on ? C.frost : C.slate, background: on ? C.haze : "transparent", border: `2px solid ${on ? C.sodium : C.mist}` }}>
                {name}
              </div>
            );
          })}
        </div>
        <Shown from={at(t, 1)} style={{ fontFamily: FONT, fontSize: 36, color: C.lichen }}>
          Every word on screen is a reviewed template. No model writes safety advice.
        </Shown>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Close() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Fog lamp={interpolate(f, [0, 30], [0.3, 1], clamp)} lampX={50} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: 26 }}>
        <Big size={130}>संग्राम · Sangram</Big>
        <Shown from={12}>
          <div style={{ fontFamily: FONT, fontSize: 44, color: C.sodium, textAlign: "center" }}>Someone out in the cold? Send their location.</div>
        </Shown>
        <Shown from={30}>
          <div style={{ fontFamily: FONT, fontSize: 30, color: C.lichen, textAlign: "center", lineHeight: 1.6 }}>
            main.d2kt9c7za44uyj.amplifyapp.com
            <br />
            github.com/yashraghav25/sangram · voice: Amazon Polly
          </div>
        </Shown>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
