import { useEffect, useRef } from "react";
import type { NearbyShelter, ReportResponse } from "../../api/types";
import { config } from "../../config";
import { Bi, ButtonLink } from "../../ui";
import { CaseStatusLine } from "./CaseStatusLine";
import { call, nearestLabel, result as copy } from "./copy";
import { directionsUrl, distance, reportedAt, tel, whichNight } from "./format";

function NearestShelter({ shelter: s, danger }: { shelter: NearbyShelter; danger: boolean }) {
  const night = whichNight(s.occupancy_night);
  const away = copy.away(distance(s.distance_m));
  const label = nearestLabel[s.kind];
  const when = s.reported_at ? reportedAt(s.reported_at) : null;

  return (
    <section className="rp-shelter" aria-labelledby="rp-shelter-name">
      <h2 id="rp-shelter-name" className="rp-shelter-name" lang="en">
        {s.name}
      </h2>
      <Bi text={{ hi: `${label.hi}, ${away.hi}`, en: `${label.en}, ${away.en}` }} className="rp-shelter-where" />
      {s.location_approximate && <Bi text={copy.approximate} className="rp-approx" />}

      <div className="rp-beds">
        <span className="rp-number rp-number-hero">{s.free_beds_last_night}</span>
        <span className="rp-beds-label">
          <Bi
            text={{
              hi: `बिस्तर ${night.hi} ख़ाली थे`,
              en: `free beds ${night.en}`,
            }}
          />
          {when && <Bi text={when} className="rp-when" />}
        </span>
      </div>

      <div className="rp-actions">
        {s.caretaker_phone ? (
          <ButtonLink variant={danger ? "secondary" : "primary"} block href={tel(s.caretaker_phone)}>
            <Bi text={call.caretaker} />
          </ButtonLink>
        ) : (
          <Bi as="p" text={copy.noCaretaker} className="rp-quiet" />
        )}
        <ButtonLink block href={directionsUrl(s.lat, s.lon)} target="_blank" rel="noreferrer">
          <Bi text={call.directions} />
        </ButtonLink>
      </div>
    </section>
  );
}

function OtherShelters({ shelters }: { shelters: NearbyShelter[] }) {
  if (!shelters.length) return null;
  return (
    <section className="rp-others" aria-labelledby="rp-others-title">
      <h2 id="rp-others-title" className="rp-label">
        <Bi text={copy.others} />
      </h2>
      <ul className="rp-other-list">
        {shelters.map((s) => {
          const d = distance(s.distance_m);
          return (
            <li key={s.ns_code} className="rp-other">
              <div className="rp-other-text">
                <span className="rp-other-name" lang="en">
                  {s.name}
                </span>
                <span className="rp-other-meta">
                  <span lang="hi">
                    {d.hi} दूर, {s.free_beds_last_night} {copy.bedsShort.hi}
                  </span>
                  <span lang="en">
                    {d.en} away, {s.free_beds_last_night} {copy.bedsShort.en}
                  </span>
                </span>
              </div>
              {s.caretaker_phone && (
                <ButtonLink
                  href={tel(s.caretaker_phone)}
                  className="rp-other-call"
                  aria-label={`${call.caretaker.hi}: ${s.name} / ${call.caretaker.en}: ${s.name}`}
                >
                  <Bi text={{ hi: "फ़ोन", en: "Call" }} />
                </ButtonLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Result({
  response,
  caseId,
  danger,
  onStillThere,
}: {
  response: ReportResponse;
  caseId: string | null;
  danger: boolean;
  onStillThere: () => Promise<void>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, []);

  const emergencyStep = response.instructions.find((i) => i.id === "call_emergency");
  const [nearest, ...others] = response.shelters;
  // The nearest shelter and 112 already have their own blocks above; repeating
  // them as numbered steps would bury the steps that are new.
  const steps = response.instructions.filter(
    (i) => !(i.id === "call_emergency" && danger) && !(i.id === "nearest_shelter" && nearest),
  );

  return (
    <div className="rp-result">
      {danger && (
        <section className="rp-emergency" aria-labelledby="rp-emergency-title">
          <h1 id="rp-emergency-title" ref={heading} tabIndex={-1} className="rp-emergency-title">
            <Bi text={call.emergencyNow} />
          </h1>
          <ButtonLink href={`tel:${config.city.emergency}`} block className="rp-call-112">
            <Bi text={call.emergency} />
          </ButtonLink>
          {emergencyStep && <Bi as="p" text={{ hi: emergencyStep.hi, en: emergencyStep.en }} />}
        </section>
      )}

      <header className="rp-sent">
        {danger ? (
          <Bi as="h2" text={copy.sent} className="rp-sent-title" />
        ) : (
          <h1 ref={heading} tabIndex={-1} className="rp-sent-title">
            <Bi text={copy.sent} />
          </h1>
        )}
        <CaseStatusLine caseId={caseId} onStillThere={onStillThere} />
      </header>

      {nearest ? (
        <NearestShelter shelter={nearest} danger={danger} />
      ) : (
        <section className="rp-shelter" aria-labelledby="rp-none">
          <h2 id="rp-none" className="rp-none-title">
            <Bi text={copy.noShelter} />
          </h2>
          <Bi as="p" text={copy.helpline} />
          <ButtonLink variant="primary" block href={tel(config.city.helpline.phone)}>
            <Bi text={call.helpline} />
          </ButtonLink>
        </section>
      )}

      {steps.length > 0 && (
        <section className="rp-steps-section" aria-labelledby="rp-steps-title">
          <h2 id="rp-steps-title" className="rp-label">
            <Bi text={copy.whatToDo} />
          </h2>
          <ol className="rp-steps">
            {steps.map((s) => (
              <li key={s.id} className="rp-step-item">
                <Bi text={{ hi: s.hi, en: s.en }} />
              </li>
            ))}
          </ol>
        </section>
      )}

      <OtherShelters shelters={others} />
    </div>
  );
}
