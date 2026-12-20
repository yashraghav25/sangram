import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, interpolate, OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { scenes } from "./timing";

export const C = {
  fog: "#1E2A33",
  haze: "#273641",
  mist: "#33434F",
  sodium: "#F2A541",
  onSodium: "#231705",
  ember: "#E2553A",
  emberText: "#F4A08E",
  frost: "#DCE6EC",
  lichen: "#8FA3B0",
  slate: "#5F7381",
  moss: "#7FB89A",
};
export const FONT = '"Anek Latin Variable", "Anek Devanagari Variable", sans-serif';

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export function fadeIn(frame: number, start: number, dur = 12) {
  return interpolate(frame, [start, start + dur], [0, 1], clamp);
}

export function rise(frame: number, start: number, dur = 14, px = 24) {
  return interpolate(frame, [start, start + dur], [px, 0], clamp);
}

export function Fog({ lamp = 0.6, lampX = 50 }: { lamp?: number; lampX?: number }) {
  return (
    <AbsoluteFill style={{ background: C.fog }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${lampX}% 18%, rgba(242,165,65,${0.38 * lamp}) 0%, rgba(242,165,65,${0.1 * lamp}) 22%, rgba(30,42,51,0) 48%)`,
        }}
      />
    </AbsoluteFill>
  );
}

export function Phone({
  src,
  from = 0,
  rate = 1,
  style,
}: {
  src: string;
  from?: number;
  rate?: number;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        width: 418,
        height: 892,
        borderRadius: 54,
        background: "#0E1418",
        padding: 14,
        boxShadow: `0 0 0 2px ${C.mist}, 0 40px 120px rgba(0,0,0,0.55)`,
        // Keeps the bottom of the phone clear of the captions.
        transform: "scale(0.88) translateY(-64px)",
        ...style,
      }}
    >
      <div style={{ width: 390, height: 864, borderRadius: 42, overflow: "hidden", background: C.fog }}>
        <OffthreadVideo
          src={staticFile(src)}
          trimBefore={Math.round(from * 30)}
          playbackRate={rate}
          muted
          style={{ width: 390, height: 844, display: "block" }}
        />
      </div>
    </div>
  );
}

export function Kicker({ children, color = C.sodium }: { children: ReactNode; color?: string }) {
  return (
    <div style={{ fontFamily: FONT, fontSize: 30, fontWeight: 500, color, fontStretch: "118%", letterSpacing: 0.5 }}>
      {children}
    </div>
  );
}

export function Captions() {
  const frame = useCurrentFrame();
  const line = scenes.flatMap((s) => s.lines).find((l) => frame >= l.start && frame < l.start + l.frames + 8);
  if (!line) return null;
  const o = interpolate(frame, [line.start, line.start + 5, line.start + line.frames + 3, line.start + line.frames + 8], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 54, pointerEvents: "none" }}>
      <div
        style={{
          opacity: o,
          maxWidth: 1400,
          padding: "14px 28px",
          borderRadius: 14,
          background: "rgba(14,20,24,0.78)",
          color: C.frost,
          fontFamily: FONT,
          fontSize: 36,
          lineHeight: 1.3,
          textAlign: "center",
        }}
      >
        {line.text}
      </div>
    </AbsoluteFill>
  );
}
