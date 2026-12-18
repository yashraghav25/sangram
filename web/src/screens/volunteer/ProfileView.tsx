import { config } from "../../config";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { VolunteerProfile } from "../../api/types";
import { SodiumMap } from "../../map/SodiumMap";
import { Bi, Button, useLang } from "../../ui";
import { Action, ApiProblemNote, Status, TextLink } from "./bits";
import { apiProblem, LANGUAGE_TEXT, OFFER_TEXT, ORG_TYPE_TEXT, t } from "./copy";
import { useTask } from "./hooks";
import { NightStrip } from "./NightStrip";
import { hoursWords, radiusWords, showPhone, type Text, zoomFor } from "./profile";

function savedAt(iso: string): Text {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { hi: iso, en: iso };
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  };
  return { hi: d.toLocaleString("hi-IN", opts), en: d.toLocaleString("en-IN", opts) };
}

function Row({ label, children }: { label: Text; children: ReactNode }) {
  return (
    <div className="vol-row">
      <dt>
        <Bi text={label} />
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ProfileView({
  profile,
  account,
  notice,
  remove,
  onEdit,
  onDeleted,
  onSignIn,
  onRefresh,
}: {
  profile: VolunteerProfile;
  account: string | null;
  notice?: Text;
  remove: () => Promise<void>;
  onEdit: () => void;
  onDeleted: () => void;
  onSignIn: () => void;
  onRefresh: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const task = useTask(apiProblem);
  const heading = useRef<HTMLHeadingElement>(null);
  const confirmTitle = useRef<HTMLHeadingElement>(null);
  const { lang } = useLang();

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (confirming) confirmTitle.current?.focus();
  }, [confirming]);

  const { area, hours } = profile;
  const offers = profile.can_offer ?? [];
  const langs = profile.languages ?? [];
  const list = (items: Text[]) => items.map((x) => x[lang]).join(", ");

  return (
    <div className="vol-stack">
      <h1 ref={heading} tabIndex={-1} className="vol-title vol-name">
        {profile.name}
      </h1>

      <section className="vol-status" data-blocked={profile.blocked || undefined} aria-live="polite">
        {profile.blocked ? (
          <p className="vol-status-line">
            <Bi text={t.view.blocked} />
          </p>
        ) : (
          <>
            <p className="vol-status-line">
              <Bi text={t.view.active} />
            </p>
            <p className="vol-quiet">
              <Bi text={t.view.activeBody} />
            </p>
          </>
        )}
        <p className="vol-taken">
          <span className="vol-number">{profile.cases_taken.toLocaleString(lang === "hi" ? "hi-IN" : "en-IN")}</span>
          <Bi text={t.view.taken(profile.cases_taken)} />
        </p>
      </section>

      <ul className="vol-alerts" aria-live="polite">
        <li data-on={profile.sms_alerts || undefined}>
          <Bi
            text={
              profile.sms_alerts
                ? profile.phone
                  ? t.view.smsOn(showPhone(profile.phone))
                  : t.view.smsOnNoPhone
                : t.view.smsOff
            }
          />
        </li>
        {config.features.emailAlerts && (
        <li
          data-on={profile.email_alerts === "on" || undefined}
          data-todo={profile.email_alerts === "pending_confirmation" || undefined}
        >
          {profile.email_alerts === "pending_confirmation" ? (
            <>
              <Bi text={t.view.emailPending} />
              <TextLink text={t.view.checkAgain} onClick={onRefresh} />
            </>
          ) : (
            <Bi text={profile.email_alerts === "on" ? t.form.emailAlreadyOn(account) : t.view.emailOff} />
          )}
        </li>
        )}
      </ul>

      {notice && <Status text={notice} tone="success" />}

      <dl className="vol-details">
        <Row label={t.view.org}>
          <Bi text={ORG_TYPE_TEXT[profile.org_type]} />
          {profile.org && <span className="vol-org">{profile.org}</span>}
        </Row>
        <Row label={t.view.area}>
          <Bi text={radiusWords(area.radius_m)} />
        </Row>
      </dl>
      <SodiumMap
        className="vol-map"
        label={t.form.area[lang]}
        center={{ lat: area.lat, lon: area.lon }}
        zoom={zoomFor(area.radius_m, area.lat)}
        area={area}
        pins={[{ id: "centre", kind: "target", lat: area.lat, lon: area.lon }]}
      />
      <dl className="vol-details">
        <Row label={t.view.hours}>
          <Bi text={hoursWords(hours.start, hours.end)} />
          <NightStrip start={hours.start} end={hours.end} />
        </Row>
        <Row label={t.view.offers}>
          {offers.length ? <span>{list(offers.map((o) => OFFER_TEXT[o]))}</span> : <Bi text={t.view.none} />}
        </Row>
        <Row label={t.view.languages}>
          {langs.length ? <span>{list(langs.map((l) => LANGUAGE_TEXT[l]))}</span> : <Bi text={t.view.none} />}
        </Row>
      </dl>
      <p className="vol-quiet">
        <Bi text={t.view.saved(savedAt(profile.updated_at))} />
      </p>

      <div className="vol-actions">
        {!confirming && (
          <>
            <Button variant="primary" block onClick={onEdit}>
              <Bi text={t.view.edit} />
            </Button>
            <Button variant="danger" block onClick={() => setConfirming(true)}>
              <Bi text={t.view.delete} />
            </Button>
          </>
        )}
        {confirming && (
          <section className="vol-confirm" aria-labelledby="vol-delete-title">
            <h2 id="vol-delete-title" ref={confirmTitle} tabIndex={-1}>
              <Bi text={t.view.deleteTitle} />
            </h2>
            <p>
              <Bi text={t.view.deleteBody} />
            </p>
            <ApiProblemNote problem={task.problem} onSignIn={onSignIn} />
            <Action
              variant="danger"
              label={t.view.deleteYes}
              busyLabel={t.view.deleting}
              busy={task.busy}
              onClick={() =>
                void task.run(async () => {
                  await remove();
                  onDeleted();
                })
              }
            />
            <Button block onClick={() => setConfirming(false)} disabled={task.busy}>
              <Bi text={t.view.keep} />
            </Button>
          </section>
        )}
      </div>
    </div>
  );
}
