import { spanMinutes, toMin } from "./profile";

const STRIP_TICKS = [
  { at: 0, hi: "दोपहर 12" },
  { at: 25, hi: "शाम 6" },
  { at: 50, hi: "रात 12" },
  { at: 75, hi: "सुबह 6" },
  { at: 100, hi: "दोपहर 12" },
];

/** The day drawn noon to noon, so a night shift is one unbroken lit band. */
export function NightStrip({ start, end }: { start: string; end: string }) {
  const from = (toMin(start) - 720 + 1440) % 1440;
  const span = spanMinutes(start, end);
  const bands =
    from + span <= 1440
      ? [[from, span]]
      : [
          [from, 1440 - from],
          [0, from + span - 1440],
        ];
  return (
    <div className="vol-strip" aria-hidden="true">
      <div className="vol-strip-track">
        {bands.map(([l, w]) => (
          <span
            key={l}
            className="vol-strip-lit"
            style={{ left: `${(l / 1440) * 100}%`, width: `${(w / 1440) * 100}%` }}
          />
        ))}
      </div>
      <div className="vol-strip-ticks" lang="hi">
        {STRIP_TICKS.map((tick) => (
          <span key={tick.at} style={{ left: `${tick.at}%` }}>
            {tick.hi}
          </span>
        ))}
      </div>
    </div>
  );
}
