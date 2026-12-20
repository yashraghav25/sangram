import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { C, FONT, Fog, Kicker } from "./parts";
import { scene } from "./timing";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const TITLE = "How it's built";

type Node = { id: string; label: string; role: string; x: number; y: number; kind?: "person" | "aws" | "data" };

const NODES: Node[] = [
  { id: "bystander", label: "Passer-by", role: "phone", x: 150, y: 290, kind: "person" },
  { id: "responder", label: "Caretaker / volunteer", role: "one-time link", x: 150, y: 480, kind: "person" },
  { id: "operator", label: "Control room", role: "console", x: 150, y: 670, kind: "person" },
  { id: "Amplify", label: "Amplify", role: "hosts the web app", x: 520, y: 290 },
  { id: "Amazon Location", label: "Amazon Location", role: "dark map tiles", x: 520, y: 110 },
  { id: "Cognito", label: "Cognito", role: "sign-in, operators group", x: 520, y: 670 },
  { id: "API Gateway", label: "API Gateway", role: "public + signed routes", x: 880, y: 480 },
  { id: "Lambda", label: "Lambda", role: "intake · cases · chain", x: 1220, y: 480 },
  { id: "DynamoDB", label: "DynamoDB", role: "shelters · cases · outbox", x: 1580, y: 290 },
  { id: "Step Functions", label: "Step Functions", role: "responder ladder", x: 1580, y: 480 },
  { id: "SNS", label: "SNS", role: "email offers", x: 1580, y: 670 },
  { id: "S3", label: "S3", role: "photos, 1-day expiry", x: 880, y: 670 },
  { id: "Rekognition", label: "Rekognition", role: "finds faces to blur", x: 1220, y: 670 },
  { id: "EventBridge", label: "EventBridge", role: "3 PM + 8 PM DUSIB pull", x: 1580, y: 110 },
];

// When each service is named in line 0 of the narration, as a fraction of that line.
const NAMED: Record<string, number> = {
  Lambda: 0.13, "API Gateway": 0.22, "Step Functions": 0.33, DynamoDB: 0.44,
  Cognito: 0.53, "Amazon Location": 0.63, Rekognition: 0.75, Amplify: 0.85,
};

const EDGES: [string, string, string?][] = [
  ["bystander", "Amplify"],
  ["Amazon Location", "Amplify"],
  ["Amplify", "API Gateway", "POST /reports"],
  ["responder", "API Gateway", "claim"],
  ["operator", "Cognito"],
  ["Cognito", "API Gateway", "JWT"],
  ["API Gateway", "Lambda"],
  ["Lambda", "DynamoDB"],
  ["Lambda", "Step Functions", "new case"],
  ["Step Functions", "SNS"],
  ["bystander", "S3", "photo"],
  ["S3", "Rekognition", "blur"],
  ["EventBridge", "DynamoDB", "occupancy"],
];

const W = 250;
const H = 92;
const center = (n: Node) => ({ x: n.x + W / 2, y: n.y + H / 2 });
const byId = (id: string) => NODES.find((n) => n.id === id)!;

export function Architecture() {
  const f = useCurrentFrame();
  const s = scene(TITLE);
  const l0 = s.lines[0];
  const l0start = l0.start - s.start;
  const later = s.lines[1].start - s.start;

  const appear = (n: Node) => {
    if (n.kind === "person") return 0;
    if (n.id in NAMED) return l0start + NAMED[n.id] * l0.frames;
    return later - 10;
  };
  const shown = (n: Node) => f >= appear(n);
  const flowStart = later;

  return (
    <AbsoluteFill>
      <Fog lamp={0.4} lampX={55} />
      <AbsoluteFill style={{ padding: "40px 0 0 120px" }}>
        <Kicker>5. Built on AWS, in Mumbai (ap-south-1)</Kicker>
      </AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {EDGES.map(([a, b, label], i) => {
          const na = byId(a);
          const nb = byId(b);
          const start = Math.max(appear(na), appear(nb)) + 4;
          const p = interpolate(f, [start, start + 14], [0, 1], clamp);
          if (p === 0) return null;
          const A = center(na);
          const B = center(nb);
          const len = Math.hypot(B.x - A.x, B.y - A.y);
          // After every service is on screen, a dot travels each route to show data moving.
          const loop = 36;
          const d = f > flowStart ? ((f - flowStart + i * 7) % loop) / loop : -1;
          return (
            <g key={i}>
              <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={C.slate} strokeWidth={2.5} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
              {d >= 0 && <circle cx={A.x + (B.x - A.x) * d} cy={A.y + (B.y - A.y) * d} r={7} fill={C.sodium} />}
              {label && p === 1 && (
                <text x={A.x + (B.x - A.x) * (label === "photo" ? 0.66 : 0.42) + 8} y={A.y + (B.y - A.y) * (label === "photo" ? 0.66 : 0.42) - 10} fill={C.lichen} fontFamily={FONT} fontSize={20}>
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {NODES.map((n) => {
        const t0 = appear(n);
        const o = interpolate(f, [t0, t0 + 10], [0, 1], clamp);
        const pop = interpolate(f, [t0, t0 + 8, t0 + 16], [0.85, 1.06, 1], clamp);
        const hot = n.kind !== "person" && f >= t0 && f < t0 + 30;
        return (
          <div
            key={n.id}
            style={{
              position: "absolute",
              left: n.x,
              top: n.y,
              width: W,
              height: H,
              opacity: shown(n) ? o : 0,
              transform: `scale(${pop})`,
              borderRadius: 16,
              padding: "12px 18px",
              boxSizing: "border-box",
              background: n.kind === "person" ? C.fog : C.haze,
              border: `2px solid ${n.kind === "person" ? C.mist : hot ? C.sodium : "rgba(242,165,65,0.45)"}`,
              boxShadow: hot ? "0 0 40px rgba(242,165,65,0.45)" : "none",
              fontFamily: FONT,
            }}
          >
            <div style={{ fontSize: 28, fontWeight: 500, color: n.kind === "person" ? C.lichen : C.frost }}>{n.label}</div>
            <div style={{ fontSize: 19, color: C.lichen, marginTop: 4 }}>{n.role}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
