import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { api } from "../../api/client";
import {
  ApiError,
  type CaseView,
  type Flag,
  type NearbyShelter,
  OUTCOMES,
  type Outcome,
  type ResponderCredentials,
} from "../../api/types";
import { config } from "../../config";
import { SodiumMap, type Pin } from "../../map/SodiumMap";
import { Bi, Button, ButtonLink, Chip, Note, Screen } from "../../ui";
import { copy, flagText, outcomeText, shelterMeta } from "./copy";
import type { Scenario } from "./fixtures";
import "./responder.css";

type ResponderApi = Pick<typeof api, "viewCase" | "claimCase" | "reportOutcome">;
type Failure = "forbidden" | "notFound" | "offline" | "server";
type State =
  | { kind: "loading" }
  | { kind: "failed"; why: Failure }
  | { kind: "ready"; view: CaseView; takenByOther?: boolean; justClaimed?: boolean }
  | { kind: "closed" };

const DANGER: Flag[] = ["unresponsive", "injured"];
const MAX_NOTE = 300;
const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;

async function pickApi(search: string): Promise<ResponderApi> {
  if (import.meta.env.DEV) {
    const demo = new URLSearchParams(search).get("demo");
    if (demo !== null) {
      const { demoApi } = await import("./fixtures");
      return demoApi(demo as Scenario);
    }
  }
  return api;
}

function readCredentials(hash: string): ResponderCredentials | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const responder_id = params.get("r");
  const code = params.get("c");
  return responder_id && code ? { responder_id, code } : null;
}

function failure(e: unknown): Failure {
  if (!(e instanceof ApiError)) return "offline";
  if (e.status === 403) return "forbidden";
  if (e.status === 404) return "notFound";
  return "server";
}

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

function focusOnMount(el: HTMLElement | null) {
  el?.focus();
}

export default function Responder() {
  const { caseId = "" } = useParams();
  const { hash, search } = useLocation();
  const creds = useMemo(() => readCredentials(hash), [hash]);
  const [client] = useState(() => pickApi(search));
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!creds) return;
    let live = true;
    client
      .then((a) => a.viewCase(caseId, creds))
      .then(
        (view) => live && setState({ kind: "ready", view }),
        (e) => live && setState({ kind: "failed", why: failure(e) }),
      );
    return () => {
      live = false;
    };
  }, [client, caseId, creds, attempt]);

  const reload = () => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  };

  if (!creds) return <Problem title={copy.badLink.title} body={copy.badLink.body} />;
  if (state.kind === "loading") {
    return (
      <Screen label="Case">
        <Note live>
          <Bi text={copy.loading} />
        </Note>
      </Screen>
    );
  }
  if (state.kind === "failed") {
    const { why } = state;
    if (why === "forbidden") return <Problem title={copy.forbidden.title} body={copy.forbidden.body} />;
    if (why === "notFound") return <Problem title={copy.notFound.title} body={copy.notFound.body} />;
    const text = why === "offline" ? copy.offline : copy.serverError;
    return <Problem title={text.title} body={text.body} onRetry={reload} />;
  }
  if (state.kind === "closed") {
    return (
      <Screen label="Case closed">
        <section className="rsp-done" aria-live="polite">
          <h1 className="rsp-done-title" tabIndex={-1} ref={focusOnMount}>
            <Bi text={copy.closed} />
          </h1>
          <Bi as="p" className="rsp-meta" text={copy.closedAfter} />
        </section>
      </Screen>
    );
  }

  const { view } = state;
  const mine = view.you_claimed || view.claimed_by === creds.responder_id;

  if (state.takenByOther) return <Settled view={view} text={copy.takenByOther} />;
  if (view.status === "unanswered") return <Settled view={view} text={copy.unanswered} />;
  if (view.status === "closed") return <Settled view={view} text={mine ? copy.closedByYou : copy.closedElsewhere} />;
  if (view.status === "claimed" && !mine) return <Settled view={view} text={copy.claimedElsewhere} />;

  const onClaimed = (next: CaseView) => setState({ kind: "ready", view: next, justClaimed: true });
  const onTaken = () => setState({ kind: "ready", view, takenByOther: true });
  const onForbidden = () => setState({ kind: "failed", why: "forbidden" });

  return (
    <Screen label="Case">
      <Summary view={view} />
      {view.status === "claimed" && (
        <section className="rsp-yours" aria-labelledby="rsp-yours">
          <h2 id="rsp-yours" tabIndex={-1} ref={state.justClaimed ? focusOnMount : undefined}>
            <Bi text={copy.yours} />
          </h2>
          <ButtonLink
            variant="secondary"
            block
            href={`https://www.google.com/maps/dir/?api=1&destination=${view.lat},${view.lon}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Bi text={copy.directions} />
          </ButtonLink>
        </section>
      )}
      <Place view={view} />
      <Shelter shelters={view.shelters} />
      {view.status === "open" ? (
        <ClaimAction
          act={() => client.then((a) => a.claimCase(caseId, creds))}
          onClaimed={onClaimed}
          onTaken={onTaken}
          onForbidden={onForbidden}
        />
      ) : (
        <>
          <Checklist />
          <CloseCase
            act={(outcome, note) =>
              client.then((a) => a.reportOutcome(caseId, { ...creds, outcome, note: note || undefined }))
            }
            onClosed={() => setState({ kind: "closed" })}
            onConflict={reload}
          />
        </>
      )}
    </Screen>
  );
}

function Problem({
  title,
  body,
  onRetry,
}: {
  title: { hi: string; en: string };
  body: { hi: string; en: string };
  onRetry?: () => void;
}) {
  return (
    <Screen label="Case">
      <section className="rsp-problem" role="alert">
        <h1>
          <Bi text={title} />
        </h1>
        <Bi as="p" text={body} />
      </section>
      <div className="rsp-bottom">
        {onRetry ? (
          <Button variant="primary" block onClick={onRetry}>
            <Bi text={copy.retry} />
          </Button>
        ) : (
          <ButtonLink variant="secondary" block href={tel(config.city.helpline.phone)}>
            <Bi text={copy.callHelpline} />
          </ButtonLink>
        )}
      </div>
    </Screen>
  );
}

function Settled({ view, text }: { view: CaseView; text: { hi: string; en: string } }) {
  // Once the case is someone else's or over, the exact spot is no longer this
  // responder's business, so only the summary is shown.
  return (
    <Screen label="Case">
      <Summary view={view} quiet />
      <div className="rsp-settled" role="status">
        <Bi as="p" text={text} />
      </div>
    </Screen>
  );
}

function Ago({ reportedAt }: { reportedAt: string }) {
  const now = useNow(30_000);
  const minutes = Math.max(0, Math.floor((now - Date.parse(reportedAt)) / 60_000));
  if (minutes < 1) return <Bi className="rsp-ago-now" text={copy.reported(0, "now")} />;
  const [n, unit] =
    minutes < 60
      ? [minutes, "min" as const]
      : minutes < 24 * 60
        ? [Math.floor(minutes / 60), "hour" as const]
        : [Math.floor(minutes / 1440), "day" as const];
  return (
    <p className="rsp-ago">
      <span className="rsp-num">{n}</span>
      <Bi text={copy.reported(n, unit)} />
    </p>
  );
}

function Summary({ view, quiet }: { view: CaseView; quiet?: boolean }) {
  const danger = view.flags.filter((f) => DANGER.includes(f));
  const other = view.flags.filter((f) => !DANGER.includes(f));
  return (
    <header className="rsp-summary" data-quiet={quiet || undefined}>
      <Ago reportedAt={view.reported_at} />
      <h1>
        <Bi text={copy.people(view.people)} />
      </h1>
      {!quiet && danger.length > 0 && (
        <div className="rsp-danger">
          <ul className="rsp-flags">
            {danger.map((f) => (
              <li key={f}>
                <Bi text={flagText[f]} />
              </li>
            ))}
          </ul>
          <ButtonLink variant="danger" block href={tel(config.city.emergency)}>
            <Bi text={copy.call112} />
          </ButtonLink>
        </div>
      )}
      {!quiet && other.length > 0 && (
        <ul className="rsp-flags rsp-flags-plain">
          {other.map((f) => (
            <li key={f}>
              <Bi text={flagText[f]} />
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

function Place({ view }: { view: CaseView }) {
  const pins = useMemo<Pin[]>(
    () => [
      { id: "target", lat: view.lat, lon: view.lon, kind: "target" },
      ...view.shelters.map((s) => ({ id: s.ns_code, lat: s.lat, lon: s.lon, kind: "shelter" as const })),
    ],
    [view.lat, view.lon, view.shelters],
  );
  const center = useMemo(() => ({ lat: view.lat, lon: view.lon }), [view.lat, view.lon]);
  return (
    <section className="rsp-place" aria-label={`${copy.landmark.hi} / ${copy.landmark.en}`}>
      {view.landmark && <p className="rsp-landmark">{view.landmark}</p>}
      <SodiumMap className="rsp-map" center={center} zoom={15} pins={pins} label={copy.mapLabel} />
    </section>
  );
}

function Shelter({ shelters }: { shelters: NearbyShelter[] }) {
  const s = shelters[0];
  return (
    <section className="rsp-shelter" aria-labelledby="rsp-shelter">
      <h2 id="rsp-shelter">
        <Bi text={copy.shelterHeading} />
      </h2>
      {!s ? (
        <Bi as="p" text={copy.noShelter} />
      ) : (
        <>
          <div>
            <p className="rsp-shelter-name">{s.name}</p>
            <Bi as="p" className="rsp-meta" text={shelterMeta(s)} />
          </div>
          <p className="rsp-beds">
            <span className="rsp-num">{s.free_beds_last_night}</span>
            <Bi text={copy.bedsFree} />
          </p>
          {s.caretaker_phone && (
            <ButtonLink variant="secondary" block href={tel(s.caretaker_phone)}>
              <Bi text={copy.callCaretaker} />
            </ButtonLink>
          )}
        </>
      )}
    </section>
  );
}

function ClaimAction({
  act,
  onClaimed,
  onTaken,
  onForbidden,
}: {
  act: () => Promise<CaseView>;
  onClaimed: (v: CaseView) => void;
  onTaken: () => void;
  onForbidden: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const claim = async () => {
    setBusy(true);
    setFailed(false);
    try {
      onClaimed(await act());
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 409) onTaken();
      else if (e instanceof ApiError && e.status === 403) onForbidden();
      else setFailed(true);
    }
  };

  return (
    <div className="rsp-bottom rsp-sticky">
      {failed && (
        <Note tone="danger" live>
          <Bi text={copy.claimFailed} />
        </Note>
      )}
      <Button variant="primary" block busy={busy} disabled={busy} onClick={claim}>
        <Bi text={copy.go} />
      </Button>
      <Note>
        <Bi text={copy.goHint} />
      </Note>
    </div>
  );
}

function Checklist() {
  return (
    <section className="rsp-checklist" aria-labelledby="rsp-checklist">
      <h2 id="rsp-checklist">
        <Bi text={copy.checklistHeading} />
      </h2>
      <ul>
        {copy.checklist.map((item) => (
          <li key={item.en}>
            <Bi text={item} />
          </li>
        ))}
        <li className="rsp-checklist-danger">
          <a href={tel(config.city.emergency)}>
            <Bi text={copy.checklistDanger} />
          </a>
        </li>
      </ul>
    </section>
  );
}

function CloseCase({
  act,
  onClosed,
  onConflict,
}: {
  act: (outcome: Outcome, note: string) => Promise<unknown>;
  onClosed: () => void;
  onConflict: () => void;
}) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"failed" | "forbidden" | null>(null);
  const [nudge, setNudge] = useState(false);

  const close = async () => {
    if (!outcome) {
      setNudge(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await act(outcome, note.trim());
      onClosed();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 409) onConflict();
      else setError(e instanceof ApiError && e.status === 403 ? "forbidden" : "failed");
    }
  };

  return (
    <section className="rsp-close" aria-labelledby="rsp-outcome">
      <fieldset>
        <legend id="rsp-outcome">
          <Bi text={copy.outcomeHeading} as="h2" />
        </legend>
        <div className="rsp-outcomes">
          {OUTCOMES.map((o) => (
            <Chip
              key={o}
              pressed={outcome === o}
              onToggle={() => {
                setOutcome(o);
                setNudge(false);
              }}
            >
              <Bi text={outcomeText[o]} />
            </Chip>
          ))}
        </div>
      </fieldset>
      <label className="rsp-note">
        <Bi text={copy.noteLabel} />
        <textarea
          rows={3}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-describedby="rsp-note-count"
        />
        <span id="rsp-note-count" className="rsp-count">
          {note.length}/{MAX_NOTE}
        </span>
      </label>
      {nudge && (
        <Note tone="danger" live>
          <Bi text={copy.closeHint} />
        </Note>
      )}
      {error && (
        <Note tone="danger" live>
          <Bi text={error === "forbidden" ? copy.closeForbidden : copy.closeFailed} />
        </Note>
      )}
      <Button variant="primary" block busy={busy} disabled={busy} onClick={close}>
        <Bi text={copy.close} />
      </Button>
    </section>
  );
}
