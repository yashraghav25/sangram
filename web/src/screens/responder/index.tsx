import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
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
import { Bi, Button, ButtonLink, Chip, LangToggle, Note, type Pair, Screen, useLang } from "../../ui";
import { copy, flagText, outcomeText, shelterMeta, shortDistance } from "./copy";
import type { Scenario } from "./fixtures";
import "./responder.css";

type ResponderApi = Pick<typeof api, "viewCase" | "claimCase" | "reportOutcome">;
type Failure = "forbidden" | "notFound" | "offline" | "server";
type State =
  | { kind: "loading" }
  | { kind: "failed"; why: Failure }
  | { kind: "ready"; view: CaseView; takenByOther?: boolean; justClaimed?: boolean }
  | { kind: "closed" };
type Text = Pair<string>;

const DANGER: Flag[] = ["unresponsive", "injured"];
const MAX_NOTE = 300;
const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
const scriptLang = (s: string) => (/\p{Script=Devanagari}/u.test(s) ? "hi" : "en");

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
        <TopBar />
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
        <TopBar />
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

  if (view.status === "open") {
    return (
      <OpenCase
        view={view}
        claim={() => client.then((a) => a.claimCase(caseId, creds))}
        onClaimed={(next) => setState({ kind: "ready", view: next, justClaimed: true })}
        onTaken={() => setState({ kind: "ready", view, takenByOther: true })}
        onForbidden={() => setState({ kind: "failed", why: "forbidden" })}
      />
    );
  }

  return (
    <ClaimedCase
      view={view}
      justClaimed={!!state.justClaimed}
      close={(outcome, note) =>
        client.then((a) => a.reportOutcome(caseId, { ...creds, outcome, note: note || undefined }))
      }
      onClosed={() => setState({ kind: "closed" })}
      onConflict={reload}
    />
  );
}

type MoreToggle = { open: boolean; toggle: () => void; ref: RefObject<HTMLButtonElement | null> };

function TopBar({ children, more }: { children?: ReactNode; more?: MoreToggle }) {
  return (
    <div className="rsp-top">
      <div className="rsp-top-lead">{children}</div>
      {more && (
        <button
          type="button"
          ref={more.ref}
          className="rsp-more"
          aria-expanded={more.open}
          aria-controls="rsp-panel"
          onClick={more.toggle}
        >
          <Bi text={copy.more} />
        </button>
      )}
      <LangToggle />
    </div>
  );
}

type Overlay = "photo" | "more" | null;

// The photo and the "More" panel open over the case body rather than below
// it, so opening either never pushes the action bar off a phone screen.
function useOverlay() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const photoRef = useRef<HTMLButtonElement>(null);
  const close = () => {
    const from = overlay;
    setOverlay(null);
    requestAnimationFrame(() => (from === "photo" ? photoRef : moreRef).current?.focus());
  };
  return {
    overlay,
    close,
    openPhoto: () => setOverlay("photo"),
    more: { open: overlay === "more", toggle: () => (overlay === "more" ? close() : setOverlay("more")), ref: moreRef },
    photoRef,
  };
}

function Panel({ label, onClose, children }: { label: Text; onClose: () => void; children: ReactNode }) {
  const { t } = useLang();
  return (
    <section
      id="rsp-panel"
      className="rsp-panel"
      aria-label={t(label)}
      tabIndex={-1}
      ref={focusOnMount}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <Button variant="secondary" block onClick={onClose}>
        <Bi text={copy.back} />
      </Button>
      {children}
    </section>
  );
}

function Problem({ title, body, onRetry }: { title: Text; body: Text; onRetry?: () => void }) {
  return (
    <Screen label="Case">
      <TopBar />
      <section className="rsp-problem" role="alert">
        <h1>
          <Bi text={title} />
        </h1>
        <Bi as="p" text={body} />
      </section>
      <div className="rsp-bar">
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

function Settled({ view, text }: { view: CaseView; text: Text }) {
  // Once the case is someone else's or over, the exact spot is no longer this
  // responder's business, so only the summary is shown.
  return (
    <Screen label="Case">
      <TopBar>
        <Ago reportedAt={view.reported_at} quiet />
      </TopBar>
      <h1 className="rsp-people">
        <Bi text={copy.people(view.people)} />
      </h1>
      <div className="rsp-settled" role="status">
        <Bi as="p" text={text} />
      </div>
    </Screen>
  );
}

function Ago({ reportedAt, quiet }: { reportedAt: string; quiet?: boolean }) {
  const now = useNow(30_000);
  const minutes = Math.max(0, Math.floor((now - Date.parse(reportedAt)) / 60_000));
  if (minutes < 1) return <Bi as="p" className="rsp-ago-now" text={copy.reported(0, "now")} />;
  const [n, unit] =
    minutes < 60
      ? [minutes, "min" as const]
      : minutes < 24 * 60
        ? [Math.floor(minutes / 60), "hour" as const]
        : [Math.floor(minutes / 1440), "day" as const];
  return (
    <p className="rsp-ago" data-quiet={quiet || undefined}>
      <span className="rsp-num">{n}</span>
      <Bi text={copy.reported(n, unit)} />
    </p>
  );
}

function Flags({ flags, call }: { flags: Flag[]; call: boolean }) {
  const { t } = useLang();
  const danger = flags.filter((f) => DANGER.includes(f));
  const other = flags.filter((f) => !DANGER.includes(f));
  return (
    <>
      {danger.length > 0 && (
        <div className="rsp-danger">
          <ul className="rsp-flags">
            {danger.map((f) => (
              <li key={f}>{t(flagText[f])}</li>
            ))}
          </ul>
          {call && (
            <ButtonLink variant="danger" href={tel(config.city.emergency)}>
              <Bi text={copy.call112} />
            </ButtonLink>
          )}
        </div>
      )}
      {other.length > 0 && <p className="rsp-flags-plain">{other.map((f) => t(flagText[f])).join(", ")}</p>}
    </>
  );
}

function Landmark({
  view,
  photoRef,
  onPhoto,
}: {
  view: CaseView;
  photoRef: RefObject<HTMLButtonElement | null>;
  onPhoto: () => void;
}) {
  const { t } = useLang();
  const [broken, setBroken] = useState(false);
  const photo = view.photo_url && !broken ? view.photo_url : null;
  if (!view.landmark && !photo) return null;
  return (
    <div className="rsp-landmark-row">
      <div className="rsp-landmark-text">
        {view.landmark && (
          <p className="rsp-landmark">
            <span className="visually-hidden">{t(copy.landmark)}: </span>
            <span lang={scriptLang(view.landmark)}>{view.landmark}</span>
          </p>
        )}
        {photo && <Bi as="p" className="rsp-meta" text={copy.photoThumb} />}
      </div>
      {photo && (
        <button type="button" ref={photoRef} className="rsp-thumb" aria-label={t(copy.photoOpen)} onClick={onPhoto}>
          <img src={photo} alt="" onError={() => setBroken(true)} />
        </button>
      )}
    </div>
  );
}

function PhotoPanel({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useLang();
  return (
    <section
      id="rsp-panel"
      className="rsp-panel rsp-photo"
      aria-label={t(copy.photoThumb)}
      tabIndex={-1}
      ref={focusOnMount}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <button type="button" className="rsp-photo-frame" aria-label={t(copy.photoClose)} onClick={onClose}>
        <img src={url} alt={t(copy.photoThumb)} />
      </button>
      <Bi as="p" className="rsp-meta" text={copy.photoAbout} />
      <Button variant="secondary" block onClick={onClose}>
        <Bi text={copy.photoClose} />
      </Button>
    </section>
  );
}

function CaseMap({ view, height }: { view: CaseView; height: number | string }) {
  const { t } = useLang();
  const pins = useMemo<Pin[]>(
    () => [
      { id: "target", lat: view.lat, lon: view.lon, kind: "target" },
      ...view.shelters.map((s) => ({ id: s.ns_code, lat: s.lat, lon: s.lon, kind: "shelter" as const })),
    ],
    [view.lat, view.lon, view.shelters],
  );
  const center = useMemo(() => ({ lat: view.lat, lon: view.lon }), [view.lat, view.lon]);
  return <SodiumMap className="rsp-map" center={center} zoom={15} pins={pins} label={t(copy.mapLabel)} height={height} />;
}

function ShelterLine({ shelters }: { shelters: NearbyShelter[] }) {
  const { t } = useLang();
  const s = shelters[0];
  if (!s) return <Bi as="p" className="rsp-meta" text={copy.noShelter} />;
  return (
    <p className="rsp-shelter-line">
      <span className="visually-hidden">{t(copy.shelterHeading)}: </span>
      <span className="rsp-shelter-dot" aria-hidden="true" />
      <span className="rsp-shelter-name" lang="en">
        {s.name}
      </span>
      <span className="rsp-shelter-far">{t(shortDistance(s.distance_m))}</span>
      <span className="rsp-shelter-beds">
        <span className="rsp-beds-num">{s.free_beds_last_night}</span> {t(copy.bedsFree)}
      </span>
    </p>
  );
}

function Shelters({ shelters }: { shelters: NearbyShelter[] }) {
  return (
    <section className="rsp-shelters" aria-labelledby="rsp-shelters">
      <h2 id="rsp-shelters">
        <Bi text={copy.sheltersHeading} />
      </h2>
      {shelters.length === 0 && <Bi as="p" text={copy.noShelter} />}
      <ul>
        {shelters.map((s) => (
          <li key={s.ns_code}>
            <p className="rsp-shelter-title" lang="en">
              {s.name}
            </p>
            <Bi as="p" className="rsp-meta" text={shelterMeta(s)} />
            <p className="rsp-beds">
              <span className="rsp-beds-num">{s.free_beds_last_night}</span>
              <Bi text={copy.bedsFreeLastNight} />
            </p>
            {s.caretaker_phone && (
              <ButtonLink variant="secondary" block href={tel(s.caretaker_phone)}>
                <Bi text={copy.callCaretaker} />
              </ButtonLink>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenCase({
  view,
  claim,
  onClaimed,
  onTaken,
  onForbidden,
}: {
  view: CaseView;
  claim: () => Promise<CaseView>;
  onClaimed: (v: CaseView) => void;
  onTaken: () => void;
  onForbidden: () => void;
}) {
  const o = useOverlay();
  return (
    <Screen label="Case">
      <TopBar more={o.more}>
        <Ago reportedAt={view.reported_at} />
      </TopBar>
      <div className="rsp-body">
        <div className="rsp-stack" inert={o.overlay !== null}>
          <h1 className="rsp-people">
            <Bi text={copy.people(view.people)} />
          </h1>
          <Flags flags={view.flags} call />
          <Landmark view={view} photoRef={o.photoRef} onPhoto={o.openPhoto} />
          <div className="rsp-map-slot">
            <CaseMap view={view} height="100%" />
          </div>
          <ShelterLine shelters={view.shelters} />
        </div>
        {o.overlay === "photo" && view.photo_url && <PhotoPanel url={view.photo_url} onClose={o.close} />}
        {o.overlay === "more" && (
          <Panel label={copy.more} onClose={o.close}>
            <Shelters shelters={view.shelters} />
          </Panel>
        )}
      </div>
      <ClaimAction act={claim} onClaimed={onClaimed} onTaken={onTaken} onForbidden={onForbidden} />
    </Screen>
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
    <div className="rsp-bar">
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

function ClaimedCase({
  view,
  justClaimed,
  close,
  onClosed,
  onConflict,
}: {
  view: CaseView;
  justClaimed: boolean;
  close: (outcome: Outcome, note: string) => Promise<unknown>;
  onClosed: () => void;
  onConflict: () => void;
}) {
  const o = useOverlay();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"failed" | "forbidden" | null>(null);
  const [nudge, setNudge] = useState(false);

  const submit = async () => {
    if (!outcome) {
      setNudge(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await close(outcome, note.trim());
      onClosed();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 409) onConflict();
      else setError(e instanceof ApiError && e.status === 403 ? "forbidden" : "failed");
    }
  };

  return (
    <Screen label="Case">
      <TopBar more={o.more}>
        <h1 className="rsp-yours" tabIndex={-1} ref={justClaimed ? focusOnMount : undefined}>
          <Bi text={copy.yours} />
        </h1>
      </TopBar>
      <div className="rsp-body">
        <div className="rsp-stack" inert={o.overlay !== null}>
          <Flags flags={view.flags.filter((f) => DANGER.includes(f))} call />
          <Landmark view={view} photoRef={o.photoRef} onPhoto={o.openPhoto} />
          <ButtonLink
            variant="secondary"
            block
            href={`https://www.google.com/maps/dir/?api=1&destination=${view.lat},${view.lon}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Bi text={copy.directions} />
          </ButtonLink>
          {/* Writing the note happens after the visit, so it takes the checklist's place instead of adding height. */}
          {noteOpen ? (
            <label className="rsp-note">
              <Bi text={copy.noteLabel} />
              <textarea
                rows={3}
                maxLength={MAX_NOTE}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-describedby="rsp-note-count"
                ref={focusOnMount}
              />
              <span id="rsp-note-count" className="rsp-count">
                {note.length}/{MAX_NOTE}
              </span>
            </label>
          ) : (
            <Checklist />
          )}
          <fieldset className="rsp-outcome">
            <legend>
              <Bi text={copy.outcomeHeading} as="h2" />
              {nudge && (
                <Note tone="danger" live>
                  <Bi text={copy.closeHint} />
                </Note>
              )}
            </legend>
            <div className="rsp-outcomes">
              {OUTCOMES.map((x) => (
                <Chip
                  key={x}
                  pressed={outcome === x}
                  onToggle={() => {
                    setOutcome(x);
                    setNudge(false);
                  }}
                >
                  <Bi text={outcomeText[x]} />
                </Chip>
              ))}
            </div>
          </fieldset>
        </div>
        {o.overlay === "photo" && view.photo_url && <PhotoPanel url={view.photo_url} onClose={o.close} />}
        {o.overlay === "more" && (
          <Panel label={copy.more} onClose={o.close}>
            <section className="rsp-recap">
              <Ago reportedAt={view.reported_at} />
              <h2 className="rsp-people">
                <Bi text={copy.people(view.people)} />
              </h2>
              <Flags flags={view.flags} call />
            </section>
            <CaseMap view={view} height={220} />
            <Shelters shelters={view.shelters} />
          </Panel>
        )}
      </div>
      <div className="rsp-bar">
        {error && (
          <Note tone="danger" live>
            <Bi text={error === "forbidden" ? copy.closeForbidden : copy.closeFailed} />
          </Note>
        )}
        <div className="rsp-bar-row">
          {!noteOpen && (
            <Button variant="secondary" onClick={() => setNoteOpen(true)}>
              <Bi text={copy.addNote} />
            </Button>
          )}
          <Button variant="primary" block busy={busy} disabled={busy} onClick={submit}>
            <Bi text={copy.close} />
          </Button>
        </div>
      </div>
    </Screen>
  );
}

function Checklist() {
  const { t } = useLang();
  return (
    <section className="rsp-checklist" aria-labelledby="rsp-checklist">
      <h2 id="rsp-checklist">
        <Bi text={copy.checklistHeading} />
      </h2>
      <ul>
        {copy.checklist.map((item, i) => (
          <li key={i}>{t(item)}</li>
        ))}
        <li className="rsp-checklist-danger">
          <a href={tel(config.city.emergency)}>{t(copy.checklistDanger)}</a>
        </li>
      </ul>
    </section>
  );
}
