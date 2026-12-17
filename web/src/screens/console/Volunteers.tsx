import { type FormEvent, useId, useMemo, useState } from "react";
import { ApiError, type VolunteerRecord } from "../../api/types";
import { Button, Note } from "../../ui";
import type { Source } from "./data";
import { LANGUAGE_WORDS, OFFER_WORDS, ORG_WORDS, count, day, hours, list } from "./words";

const MAX_PARTNER = 100;

function failure(err: unknown, action: string) {
  if (err instanceof ApiError) {
    if (err.status === 404) return "This volunteer has deleted their profile. Refresh the list.";
    if (err.status === 401 || err.status === 403)
      return `Sangram refused to ${action}. Sign in again with an operator account.`;
    return `Couldn't ${action}: ${err.message}`;
  }
  return `Couldn't reach Sangram to ${action}. Check your connection and try again.`;
}

export function VolunteersView({
  volunteers,
  source,
  onChanged,
  refresh,
}: {
  volunteers: VolunteerRecord[];
  source: Source;
  onChanged: (v: VolunteerRecord) => void;
  refresh: () => void;
}) {
  const sorted = useMemo(
    () =>
      [...volunteers].sort(
        (a, b) => Number(a.approved) - Number(b.approved) || Date.parse(a.updated_at) - Date.parse(b.updated_at),
      ),
    [volunteers],
  );
  const waiting = sorted.filter((v) => !v.approved).length;

  return (
    <main className="c-page" aria-label="Volunteers">
      <div className="c-page-intro">
        <h1 className="c-page-h">Volunteers</h1>
        <p className="c-lede">
          A volunteer never sees where anyone is sleeping until you approve them. Approve someone only when a partner
          organisation you know vouches for them, and name that organisation. Until then the chain never offers them a
          case, so no location reaches them. Revoking keeps them out of cases opened from then on.
        </p>
        {waiting > 0 && (
          <p className="c-figure">
            <span className="c-figure-n">{waiting}</span>
            <span className="c-figure-unit">waiting for approval</span>
          </p>
        )}
      </div>
      {sorted.length === 0 ? (
        <p className="c-empty">
          No volunteers have signed up yet. Share {window.location.origin}/volunteer with partner organisations so their
          people can register.
        </p>
      ) : (
        <ul className="c-vols">
          {sorted.map((v) => (
            <VolunteerRow key={v.id} v={v} source={source} onChanged={onChanged} refresh={refresh} />
          ))}
        </ul>
      )}
    </main>
  );
}

function VolunteerRow({
  v,
  source,
  onChanged,
  refresh,
}: {
  v: VolunteerRecord;
  source: Source;
  onChanged: (v: VolunteerRecord) => void;
  refresh: () => void;
}) {
  const [partner, setPartner] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone?: "danger" | "success"; text: string } | null>(null);
  const id = useId();

  async function approve(e: FormEvent) {
    e.preventDefault();
    const name = partner.trim();
    if (!name) {
      setNote({ tone: "danger", text: "Name the partner organisation that vouches for them first." });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      onChanged(await source.approveVolunteer(v.id, name));
      setNote({ tone: "success", text: `Approved on behalf of ${name}. They can now be offered cases in their area.` });
    } catch (err) {
      setNote({ tone: "danger", text: failure(err, "approve them") });
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    setBusy(true);
    setNote(null);
    try {
      await source.revokeVolunteer(v.id);
      onChanged({ ...v, approved: false, approved_by: null });
      setNote({ text: "Approval revoked. Cases opened from now on will not be offered to them." });
      refresh();
    } catch (err) {
      setNote({ tone: "danger", text: failure(err, "revoke approval") });
    } finally {
      setBusy(false);
    }
  }

  const km = v.area.radius_m / 1000;
  const offers = (v.can_offer ?? []).map((o) => OFFER_WORDS[o]);
  const langs = (v.languages ?? []).map((l) => LANGUAGE_WORDS[l]);

  return (
    <li className="c-vol" data-approved={v.approved || undefined}>
      <div className="c-vol-who">
        <h2 className="c-vol-name">{v.name}</h2>
        <p className="c-meta">
          {ORG_WORDS[v.org_type]}
          {v.org ? `, ${v.org}` : ""}
        </p>
        <dl className="c-vol-facts">
          <dt>Area</dt>
          <dd>
            Within {count.format(km)} km of {v.area.lat.toFixed(4)}, {v.area.lon.toFixed(4)}
          </dd>
          <dt>Hours</dt>
          <dd>{hours(v.hours.start, v.hours.end)}</dd>
          <dt>Can offer</dt>
          <dd>{offers.length ? list(offers) : "Nothing listed"}</dd>
          {langs.length > 0 && (
            <>
              <dt>Speaks</dt>
              <dd>{list(langs)}</dd>
            </>
          )}
          <dt>Phone</dt>
          <dd>
            {v.phone
              ? `${v.phone}, verified${v.sms_alerts ? ", wants SMS offers" : ""}`
              : "No verified phone. Offers to them wait in the outbox."}
          </dd>
          <dt>Profile</dt>
          <dd>Updated {day(v.updated_at)}</dd>
        </dl>
      </div>
      <div className="c-vol-act">
        {v.approved ? (
          <>
            <p className="c-approved">Approved</p>
            <p className="c-meta">Vouched for by {v.approved_by ?? "a partner organisation"}.</p>
            <Button onClick={revoke} busy={busy} disabled={busy}>
              {busy ? "Revoking" : "Revoke approval"}
            </Button>
          </>
        ) : (
          <form className="c-form" onSubmit={approve} noValidate>
            <p className="c-unapproved">Not approved. Sees no locations.</p>
            <label className="c-field" htmlFor={id}>
              <span>Partner organisation that vouches for them</span>
              <input
                id={id}
                required
                maxLength={MAX_PARTNER}
                value={partner}
                onChange={(e) => {
                  setPartner(e.target.value);
                  if (note?.tone === "danger") setNote(null);
                }}
                autoComplete="organization"
              />
            </label>
            <Button type="submit" busy={busy} disabled={busy}>
              {busy ? "Approving" : "Approve"}
            </Button>
          </form>
        )}
        {note && (
          <Note tone={note.tone} live>
            {note.text}
          </Note>
        )}
      </div>
    </li>
  );
}
