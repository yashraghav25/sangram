import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import type { CaseSummary, Hotspot, ShelterSummary } from "../../api/types";
import { config } from "../../config";
import { type Glow, type Pin, SodiumMap } from "../../map/SodiumMap";
import { type Lang, type Pair, useLang } from "../../ui";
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

const SHELTER_KIND: Record<ShelterSummary["kind"], Pair<string>> = {
  women: { en: "Shelter for women", hi: "महिलाओं का रैन बसेरा" },
  family: { en: "Shelter for families", hi: "परिवारों का रैन बसेरा" },
  men: { en: "Shelter for men", hi: "पुरुषों का रैन बसेरा" },
  special: { en: "Special shelter", hi: "विशेष रैन बसेरा" },
  general: { en: "Shelter for anyone", hi: "सबके लिए रैन बसेरा" },
};

const W = {
  mapLabel: { en: "Map of hotspots and shelters", hi: "सूचनाओं वाली जगहों और रैन बसेरों का नक्शा" },
  mapEmpty: {
    en: "No reports tonight yet. Each report will glow here like a streetlamp, then fog over as it goes cold.",
    hi: "आज रात अभी कोई सूचना नहीं आई। हर सूचना यहाँ स्ट्रीटलैंप की तरह चमकेगी, फिर ठंडी पड़ने पर धुंधली हो जाएगी।",
  },
  rail: { en: "Cases", hi: "केस" },
  noCases: {
    en: "No open cases. Reports from the street will appear here.",
    hi: "कोई खुला केस नहीं। सड़क से आई सूचनाएँ यहाँ दिखेंगी।",
  },
  waiting: { en: "Waiting for someone", hi: "किसी के आने का इंतज़ार" },
  taken: { en: "Taken", hi: "लिए गए" },
  closed: { en: "Closed", hi: "बंद" },
  noLandmark: { en: "Spot with no landmark", hi: "बिना पहचान चिह्न की जगह" },
  messages: { en: "Messages for this case", hi: "इस केस के संदेश" },
  case: { en: "Case", hi: "केस" },
  bedsFree: { en: "beds free last night", hi: "कल रात खाली बिस्तर" },
  approx: { en: " Location on the map is approximate.", hi: " नक्शे पर जगह अंदाज़न है।" },
  key: { en: "Map key", hi: "नक्शे की कुंजी" },
  hot: { en: "Hot: reported in the last 45 minutes", hi: "ताज़ा: पिछले 45 मिनट में सूचना" },
  fading: { en: "Fading: dims by half every hour", hi: "धुंधली: हर घंटे आधी मद्धम" },
  ember: { en: "Someone not responding or injured", hi: "कोई जवाब नहीं दे रहा या घायल" },
  quiet: { en: "Quiet, but people sleep here often", hi: "शांत, पर यहाँ अक्सर लोग सोते हैं" },
  shelter: { en: "Night shelter", hi: "रैन बसेरा" },
} satisfies Record<string, Pair<string>>;

const STATE_WORDS: Record<Hotspot["state"], Pair<string>> = {
  hot: { en: "Hot", hi: "ताज़ा" },
  fading: { en: "Fading", hi: "धुंधली हो रही" },
  quiet: { en: "Quiet", hi: "शांत" },
};

function nights(n: number, lang: Lang) {
  return lang === "hi" ? `लोग यहाँ ${n} रातों को सोते मिले हैं।` : `People have slept here on ${n} nights.`;
}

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
  const { lang, t } = useLang();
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

  const section = (title: Pair<string>, list: CaseSummary[]) =>
    list.length > 0 && (
      <section className="c-rail-section" aria-label={t(title)}>
        <h2 className="c-rail-h">{t(title)}</h2>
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
          label={t(W.mapLabel)}
          glows={glows}
          pins={pins}
          center={focus ? { lat: focus.lat, lon: focus.lon } : config.city.centre}
          zoom={focus ? 15 : 11}
          onSelect={pick}
        />
        {glows.length === 0 && (
          <p className="c-map-empty">{t(W.mapEmpty)}</p>
        )}
        <Legend />
      </div>
      <aside className="c-rail" aria-label={t(W.rail)}>
        {(selectedHotspot || selectedShelter) && (
          <div className="c-picked">
            {selectedHotspot && <HotspotBrief h={selectedHotspot} now={now} />}
            {selectedShelter && <ShelterBrief s={selectedShelter} />}
            <button type="button" className="c-textbtn" onClick={() => onSelect(null)}>
              {lang === "hi" ? `पूरी ${config.city.name.hi} दिखाएँ` : `Show all of ${config.city.name.en}`}
            </button>
          </div>
        )}
        {cases.length === 0 ? (
          <p className="c-empty">{t(W.noCases)}</p>
        ) : (
          <>
            {section(W.waiting, waiting)}
            {section(W.taken, taken)}
            {section(W.closed, closed)}
          </>
        )}
      </aside>
    </div>
  );
}

function Flags({ c }: { c: Pick<CaseSummary, "people" | "flags"> }) {
  const { lang, t } = useLang();
  const sorted = [...c.flags].sort((a, b) => Number(DANGER.includes(b)) - Number(DANGER.includes(a)));
  return (
    <p className="c-flags">
      {people(c.people, lang)}
      {sorted.map((f) => (
        <span key={f} className={DANGER.includes(f) ? "c-danger" : undefined}>
          , {t(FLAG_WORDS[f])}
        </span>
      ))}
    </p>
  );
}

function Landmark({ text }: { text: string }) {
  const { t } = useLang();
  return text ? <span lang="en">{text}</span> : <>{t(W.noLandmark)}</>;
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
  const { lang, t } = useLang();
  const hi = lang === "hi";
  const [n, unit] = agoParts(c.reported_at, now, lang);
  const live = c.status !== "closed";
  const tone = !live ? "closed" : hasDanger(c.flags) ? "danger" : c.status === "claimed" ? "taken" : "waiting";
  const detailId = `case-${c.case_id}`;
  const { helpline } = config.city;
  return (
    <li ref={rowRef} className="c-case" data-tone={tone} data-open={open || undefined}>
      <button type="button" className="c-case-head" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className="c-case-main">
          <span className="c-case-where">
            <Landmark text={c.landmark} />
          </span>
          <span className="c-case-status">{caseStatus(c, lang)}</span>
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
              {hi
                ? `किसी ने यह केस नहीं लिया। इसके संदेशों में दिए लोगों को फ़ोन करें, या ${helpline.name} को ${helpline.phone} पर।`
                : `Nobody claimed this case. Call the people in its outbox messages, or the ${helpline.name} on ${helpline.phone}.`}
            </p>
          )}
          {hotspot && (
            <p className="c-meta">
              {hi
                ? `यहाँ आख़िरी बार ${ago(hotspot.last_seen, now, lang)} देखे गए, ${hotspot.reports} ${hotspot.reports === 1 ? "सूचना" : "सूचनाएँ"}।`
                : `Last seen here ${ago(hotspot.last_seen, now, lang)}, ${hotspot.reports} ${hotspot.reports === 1 ? "report" : "reports"}.`}
              {hotspot.recurring ? ` ${nights(hotspot.nights_seen, lang)}` : ""}
            </p>
          )}
          <ol className="c-timeline">
            {c.timeline.map((e, i) => (
              <li key={i}>
                <span className="c-timeline-at">{clock(e.at, lang)}</span>
                <span>{timelineWords(e.event, c, lang)}</span>
              </li>
            ))}
          </ol>
          <p className="c-meta">
            <Link to={{ pathname: "/console/outbox", search, hash: detailId }}>{t(W.messages)}</Link>
            <span className="c-caseid">
              {" "}
              {t(W.case)} {c.case_id}
            </span>
          </p>
        </div>
      )}
    </li>
  );
}

function HotspotBrief({ h, now }: { h: Hotspot; now: number }) {
  const { lang, t } = useLang();
  const hi = lang === "hi";
  const seen = ago(h.last_seen, now, lang);
  return (
    <>
      <h2 className="c-picked-h">
        <Landmark text={h.landmark} />
      </h2>
      <Flags c={h} />
      <p className="c-meta">
        {t(STATE_WORDS[h.state])}, {hi ? `आख़िरी बार ${seen} देखे गए।` : `last seen ${seen}.`}{" "}
        {h.recurring ? nights(h.nights_seen, lang) : hi ? "एक ही रात दिखे।" : "Seen on one night."}{" "}
        {hi ? "इस जगह का आज रात का कोई केस नहीं है।" : "No case from tonight is listed for this spot."}
      </p>
    </>
  );
}

function ShelterBrief({ s }: { s: ShelterSummary }) {
  const { lang, t } = useLang();
  const total = s.capacity
    ? lang === "hi"
      ? `, कुल ${count.format(s.capacity)} बिस्तर`
      : `, ${count.format(s.capacity)} beds in all`
    : "";
  return (
    <>
      <h2 className="c-picked-h" lang="en">
        {s.name}
      </h2>
      <p className="c-figure">
        <span className="c-figure-n">{s.free_beds_last_night === null ? "–" : count.format(s.free_beds_last_night)}</span>
        <span className="c-figure-unit">{t(W.bedsFree)}</span>
      </p>
      <p className="c-meta">
        {t(SHELTER_KIND[s.kind])}
        {total}
        {lang === "hi" ? "।" : "."}
        {s.location_approximate ? t(W.approx) : ""}
      </p>
    </>
  );
}

function Legend() {
  const { t } = useLang();
  const items = [
    ["sodium", W.hot],
    ["fading", W.fading],
    ["ember", W.ember],
    ["quiet", W.quiet],
    ["shelter", W.shelter],
  ] as const;
  return (
    <ul className="c-legend" aria-label={t(W.key)}>
      {items.map(([tone, words]) => (
        <li key={tone}>
          <span className="c-swatch" data-tone={tone} />
          {t(words)}
        </li>
      ))}
    </ul>
  );
}
