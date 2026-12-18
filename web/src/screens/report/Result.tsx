import { useEffect, useRef } from "react";
import type { NearbyShelter, ReportResponse } from "../../api/types";
import { config } from "../../config";
import { Bi, ButtonLink, Note, useLang } from "../../ui";
import { CaseStatusLine } from "./CaseStatusLine";
import { call, nearestLabel, result as copy } from "./copy";
import { directionsUrl, distance, reportedAt, tel, whichNight } from "./format";

export type PhotoOutcome = "none" | "sent" | "failed";

function NearestShelter({ shelter: s }: { shelter: NearbyShelter }) {
  const label = nearestLabel[s.kind];
  const away = copy.away(distance(s.distance_m));
  const when = s.reported_at ? reportedAt(s.reported_at) : null;

  return (
    <section className="rp-shelter" aria-labelledby="rp-shelter-name">
      <Bi
        as="p"
        text={{ hi: `${label.hi}, ${away.hi}`, en: `${label.en}, ${away.en}` }}
        className="rp-shelter-where"
      />
      <h2 id="rp-shelter-name" className="rp-shelter-name" lang="en">
        {s.name}
      </h2>
      {s.location_approximate && <Bi text={copy.approximate} className="rp-approx" />}
      <div className="rp-beds">
        <span className="rp-number rp-number-hero">{s.free_beds_last_night}</span>
        <span className="rp-beds-label">
          <Bi text={copy.freeBeds(whichNight(s.occupancy_night))} />
          {when && <Bi text={when} className="rp-when" />}
        </span>
      </div>
    </section>
  );
}

function OtherShelters({ shelters }: { shelters: NearbyShelter[] }) {
  const { t } = useLang();
  if (!shelters.length) return null;
  return (
    <section className="rp-others" aria-labelledby="rp-others-title">
      <h3 id="rp-others-title" className="rp-label">
        <Bi text={copy.others} />
      </h3>
      <ul className="rp-other-list">
        {shelters.map((s) => (
          <li key={s.ns_code} className="rp-other">
            <div className="rp-other-text">
              <span className="rp-other-name" lang="en">
                {s.name}
              </span>
              <Bi text={copy.otherMeta(distance(s.distance_m), s.free_beds_last_night)} className="rp-other-meta" />
            </div>
            {s.caretaker_phone && (
              <ButtonLink href={tel(s.caretaker_phone)} className="rp-other-call" aria-label={t(call.shelter(s.name))}>
                <Bi text={call.short} />
              </ButtonLink>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Result({
  response,
  caseId,
  danger,
  photo,
  onStillThere,
}: {
  response: ReportResponse;
  caseId: string | null;
  danger: boolean;
  photo: PhotoOutcome;
  onStillThere: () => Promise<void>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, []);

  const [nearest, ...others] = response.shelters;
  // The nearest shelter already has its own block; repeating it as a step
  // would bury the steps that are new.
  const steps = response.instructions.filter((i) => !(i.id === "nearest_shelter" && nearest));
  const more = steps.length > 0 || others.length > 0;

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
        {photo !== "none" && (
          <Note live>
            <Bi text={photo === "sent" ? copy.photoSent : copy.photoFailed} />
          </Note>
        )}
      </header>

      {nearest ? (
        <NearestShelter shelter={nearest} />
      ) : (
        <section className="rp-shelter" aria-labelledby="rp-none">
          <h2 id="rp-none" className="rp-none-title">
            <Bi text={copy.noShelter} />
          </h2>
          <Bi as="p" text={copy.helpline} className="rp-quiet" />
        </section>
      )}

      {more && (
        <details className="rp-more">
          <summary>
            <Bi text={others.length ? copy.more : copy.whatToDo} />
          </summary>
          <div className="rp-more-body">
            {steps.length > 0 && (
              <ol className="rp-steps">
                {steps.map((s) => (
                  <li key={s.id} className="rp-step-item">
                    <Bi text={{ hi: s.hi, en: s.en }} />
                  </li>
                ))}
              </ol>
            )}
            <OtherShelters shelters={others} />
          </div>
        </details>
      )}

      <div className="rp-action-bar">
        {nearest ? (
          <>
            {nearest.caretaker_phone ? (
              <ButtonLink variant={danger ? "secondary" : "primary"} block href={tel(nearest.caretaker_phone)}>
                <Bi text={call.caretaker} />
              </ButtonLink>
            ) : (
              <Bi as="p" text={copy.noCaretaker} className="rp-quiet rp-no-phone" />
            )}
            <ButtonLink block href={directionsUrl(nearest.lat, nearest.lon)} target="_blank" rel="noreferrer">
              <Bi text={call.directions} />
            </ButtonLink>
          </>
        ) : (
          <ButtonLink variant={danger ? "secondary" : "primary"} block href={tel(config.city.helpline.phone)}>
            <Bi text={call.helpline} />
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
