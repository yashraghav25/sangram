import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import type { CaseSummary, Hotspot, ShelterSummary } from "../../api/types";
import { config } from "../../config";
import { type Glow, type Pin, SodiumMap } from "../../map/SodiumMap";
import { type Data, useNow } from "./data";
import {
  FLAG_WORDS,
  DANGER,
  ago,
  agoParts,
  caseStatus,
  clock,
  count,
  hasDanger,
  people,
  timelineWords,
} from "./words";

export type Selection = { kind: "case" | "hotspot" | "shelter"; id: string };

const SHELTER = "shelter:";
const QUIET_FLOOR = 0.3;

function toGlow(h: Hotspot): Glow {
  const quiet = h.state === "quiet";
  return {
    id: h.id,
    lat: h.lat,
    lon: h.lon,
    // A quiet spot is only drawn because people keep coming back to it, so it
    // needs enough light to be found, still dimmer than anything fading.
    intensity: quiet ? Math.max(h.confidence, QUIET_FLOOR) : h.confidence,
    tone: quiet ? "quiet" : hasDanger(h.flags) ? "ember" : "sodium",
  };
}

const hasPlace = (s: ShelterSummary) =>
  Number.isFinite(s.lat) && Number.isFinite(s.lon) && !(s.lat === 0 && s.lon === 0);

const SHELTER_KIND: Record<ShelterSummary["kind"], string> = {
  women: "Shelter for women",
  family: "Shelter for families",
  men: "Shelter for men",
  special: "Special shelter",
  general: "Shelter for anyone",
};

const RANK: Record<CaseSummary["status"], number> = { unanswered: 0, open: 1, claimed: 2, closed: 3 };

export function MapView({
  data,
  selection,
  onSelect,
  search,
}: {
  data: Data;
  selection: Selection | null;
  onSelect: (s: Selection | null) => void;
  search: string;
}) {
  const now = useNow(15_000);
  const rows = useRef(new Map<string, HTMLLIElement>());

  const hotspotById = useMemo(() => new Map(data.hotspots.map((h) => [h.id, h])), [data.hotspots]);
  const cases = useMemo(
    () =>
      [...data.cases].sort(
        (a, b) => RANK[a.status] - RANK[b.status] || Date.parse(b.reported_at) - Date.parse(a.reported_at),
      ),
    [data.cases],
  );
  const glows = useMemo(
    () => data.hotspots.filter((h) => h.state !== "quiet" || h.recurring).map(toGlow),
    [data.hotspots],
  );

  const selectedCase = selection?.kind === "case" ? data.cases.find((c) => c.case_id === selection.id) : undefined;
  const selectedHotspot = selection?.kind === "hotspot" ? hotspotById.get(selection.id) : undefined;
  const selectedShelter =
    selection?.kind === "shelter" ? data.shelters.find((s) => s.ns_code === selection.id) : undefined;
  const focus = selectedCase ?? selectedHotspot ?? selectedShelter;

  const pins = useMemo(() => {
    const out: Pin[] = data.shelters
      .filter(hasPlace)
      .map((s) => ({ id: SHELTER + s.ns_code, lat: s.lat, lon: s.lon, kind: "shelter" }));
    const glowing = selectedCase ? glows.some((g) => g.id === selectedCase.hotspot_id) : Boolean(selectedHotspot);
    if (focus && !selectedShelter && !glowing) out.push({ id: "target", lat: focus.lat, lon: focus.lon, kind: "target" });
    return out;
  }, [data.shelters, focus, selectedShelter, selectedCase, selectedHotspot, glows]);

  useEffect(() => {
    if (selection?.kind === "case") rows.current.get(selection.id)?.scrollIntoView({ block: "nearest" });
  }, [selection]);

  function pick(id: string) {
    if (id === "target") return;
    if (id.startsWith(SHELTER)) return onSelect({ kind: "shelter", id: id.slice(SHELTER.length) });
    const latest = cases
      .filter((c) => c.hotspot_id === id)
      .sort((a, b) => Date.parse(b.reported_at) - Date.parse(a.reported_at))[0];
    onSelect(latest ? { kind: "case", id: latest.case_id } : { kind: "hotspot", id });
  }

  const waiting = cases.filter((c) => c.status === "open" || c.status === "unanswered");
  const taken = cases.filter((c) => c.status === "claimed");
  const closed = cases.filter((c) => c.status === "closed");

  const section = (title: string, list: CaseSummary[]) =>
    list.length > 0 && (
      <section className="c-rail-section" aria-label={title}>
        <h2 className="c-rail-h">{title}</h2>
        <ul className="c-cases">
          {list.map((c) => (
            <CaseRow
              key={c.case_id}
              c={c}
              hotspot={hotspotById.get(c.hotspot_id)}
              now={now}
              open={selectedCase?.case_id === c.case_id}
              onToggle={() =>
                onSelect(selectedCase?.case_id === c.case_id ? null : { kind: "case", id: c.case_id })
              }
              rowRef={(el) => {
                if (el) rows.current.set(c.case_id, el);
                else rows.current.delete(c.case_id);
              }}
              search={search}
            />
          ))}
        </ul>
      </section>
    );

  return (
    <div className="c-mapview">
      <div className="c-mapwrap">
        <SodiumMap
          className="c-map"
          label="Map of hotspots and shelters"
          glows={glows}
          pins={pins}
          center={focus ? { lat: focus.lat, lon: focus.lon } : config.city.centre}
          zoom={focus ? 15 : 11}
          onSelect={pick}
        />
        {glows.length === 0 && (
          <p className="c-map-empty">
            No reports tonight yet. Each report will glow here like a streetlamp, then fog over as it goes cold.
          </p>
        )}
        <Legend />
      </div>
      <aside className="c-rail" aria-label="Cases">
        {(selectedHotspot || selectedShelter) && (
          <div className="c-picked">
            {selectedHotspot && <HotspotBrief h={selectedHotspot} now={now} />}
            {selectedShelter && <ShelterBrief s={selectedShelter} />}
            <button type="button" className="c-textbtn" onClick={() => onSelect(null)}>
              Show all of {config.city.name.en}
            </button>
          </div>
        )}
        {cases.length === 0 ? (
          <p className="c-empty">No open cases. Reports from the street will appear here.</p>
        ) : (
          <>
            {section("Waiting for someone", waiting)}
            {section("Taken", taken)}
            {section("Closed", closed)}
          </>
        )}
      </aside>
    </div>
  );
}

function Flags({ c }: { c: Pick<CaseSummary, "people" | "flags"> }) {
  const sorted = [...c.flags].sort((a, b) => Number(DANGER.includes(b)) - Number(DANGER.includes(a)));
  return (
    <p className="c-flags">
      {people(c.people)}
      {sorted.map((f) => (
        <span key={f} className={DANGER.includes(f) ? "c-danger" : undefined}>
          , {FLAG_WORDS[f]}
        </span>
      ))}
    </p>
  );
}

function CaseRow({
  c,
  hotspot,
  now,
  open,
  onToggle,
  rowRef,
  search,
}: {
  c: CaseSummary;
  hotspot: Hotspot | undefined;
  now: number;
  open: boolean;
  onToggle: () => void;
  rowRef: (el: HTMLLIElement | null) => void;
  search: string;
}) {
  const [n, unit] = agoParts(c.reported_at, now);
  const live = c.status !== "closed";
  const tone = !live ? "closed" : hasDanger(c.flags) ? "danger" : c.status === "claimed" ? "taken" : "waiting";
  const detailId = `case-${c.case_id}`;
  return (
    <li ref={rowRef} className="c-case" data-tone={tone} data-open={open || undefined}>
      <button type="button" className="c-case-head" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className="c-case-main">
          <span className="c-case-where">{c.landmark || "Spot with no landmark"}</span>
          <span className="c-case-status">{caseStatus(c)}</span>
          <Flags c={c} />
        </span>
        <span className="c-case-ago" data-live={live || undefined}>
          <span className="c-case-ago-n">{n}</span>
          <span className="c-case-ago-unit">{unit}</span>
        </span>
      </button>
      {open && (
        <div className="c-case-detail" id={detailId}>
          {c.status === "unanswered" && (
            <p className="c-next">
              Nobody claimed this case. Call the people in its outbox messages, or the {config.city.helpline.name} on{" "}
              {config.city.helpline.phone}.
            </p>
          )}
          {hotspot && (
            <p className="c-meta">
              Last seen here {ago(hotspot.last_seen, now)}, {hotspot.reports}{" "}
              {hotspot.reports === 1 ? "report" : "reports"}
              {hotspot.recurring ? `. People have slept here on ${hotspot.nights_seen} nights.` : "."}
            </p>
          )}
          <ol className="c-timeline">
            {c.timeline.map((t, i) => (
              <li key={i}>
                <span className="c-timeline-at">{clock(t.at)}</span>
                <span>{timelineWords(t.event, c)}</span>
              </li>
            ))}
          </ol>
          <p className="c-meta">
            <Link to={{ pathname: "/console/outbox", search, hash: detailId }}>Messages for this case</Link>
            <span className="c-caseid"> Case {c.case_id}</span>
          </p>
        </div>
      )}
    </li>
  );
}

function HotspotBrief({ h, now }: { h: Hotspot; now: number }) {
  return (
    <>
      <h2 className="c-picked-h">{h.landmark || "Spot with no landmark"}</h2>
      <Flags c={h} />
      <p className="c-meta">
        {h.state === "hot" ? "Hot" : h.state === "fading" ? "Fading" : "Quiet"}, last seen {ago(h.last_seen, now)}.{" "}
        {h.recurring ? `People have slept here on ${h.nights_seen} nights.` : "Seen on one night."} No case from
        tonight is listed for this spot.
      </p>
    </>
  );
}

function ShelterBrief({ s }: { s: ShelterSummary }) {
  return (
    <>
      <h2 className="c-picked-h">{s.name}</h2>
      <p className="c-figure">
        <span className="c-figure-n">{s.free_beds_last_night === null ? "–" : count.format(s.free_beds_last_night)}</span>
        <span className="c-figure-unit">beds free last night</span>
      </p>
      <p className="c-meta">
        {SHELTER_KIND[s.kind]}
        {s.capacity ? `, ${count.format(s.capacity)} beds in all` : ""}.
        {s.location_approximate ? " Location on the map is approximate." : ""}
      </p>
    </>
  );
}

function Legend() {
  return (
    <ul className="c-legend" aria-label="Map key">
      <li>
        <span className="c-swatch" data-tone="sodium" />
        Hot: reported in the last 45 minutes
      </li>
      <li>
        <span className="c-swatch" data-tone="fading" />
        Fading: dims by half every hour
      </li>
      <li>
        <span className="c-swatch" data-tone="ember" />
        Someone not responding or injured
      </li>
      <li>
        <span className="c-swatch" data-tone="quiet" />
        Quiet, but people sleep here often
      </li>
      <li>
        <span className="c-swatch" data-tone="shelter" />
        Night shelter
      </li>
    </ul>
  );
}
