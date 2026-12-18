import { useId, useState } from "react";
import { FLAGS, type Flag } from "../../api/types";
import { config } from "../../config";
import { Bi, Button, ButtonLink, Chip, Note, useLang } from "../../ui";
import { ask, call, DANGER, flagText, send as sendCopy, sentences, where as whereCopy, who } from "./copy";
import type { Photo } from "./photo";
import { PhotoField } from "./PhotoField";
import { PlaceMap } from "./PlaceMap";
import type { Point, Where } from "./where";

export type Draft = { people: number; flags: Flag[]; landmark: string; photo: Photo | null };

export type SendState =
  | { kind: "idle" }
  | { kind: "queued" }
  | { kind: "sending"; step: "photo" | "report" }
  | { kind: "failed" }
  | { kind: "rejected"; message: string }
  | { kind: "needs-point" };

const MAX_PEOPLE = 20;
const ROUGH_M = 150;

function rounded(accuracy: number | null): number {
  return Math.max(5, Math.round((accuracy ?? 0) / 5) * 5);
}

function LocationLine({
  where,
  mapOpen,
  onToggleMap,
  onRetry,
}: {
  where: Where;
  mapOpen: boolean;
  onToggleMap: () => void;
  onRetry: () => void;
}) {
  if (where.kind === "locating") {
    return (
      <Note live>
        <span className="rp-where" data-state="locating">
          <Bi text={whereCopy.locating} />
        </span>
      </Note>
    );
  }
  if (where.kind === "failed") {
    return (
      <div className="rp-where-row">
        <Note tone="danger" live>
          <Bi text={whereCopy[where.reason]} />
        </Note>
        {where.reason !== "unsupported" && (
          <Button onClick={onRetry} className="rp-where-action">
            <Bi text={whereCopy.retry} />
          </Button>
        )}
      </div>
    );
  }
  const m = rounded(where.accuracy);
  const rough = !where.picked && m > ROUGH_M;
  let text = rough ? whereCopy.rough(m) : whereCopy.found(m);
  if (where.picked) text = sentences(whereCopy.picked, whereCopy.pickedHint);
  else if (mapOpen && !rough) text = sentences(whereCopy.found(m), whereCopy.adjustHint);
  return (
    <div className="rp-where-row">
      <Note live>
        <span className="rp-where" data-state={rough ? "rough" : "found"}>
          <Bi text={text} />
        </span>
      </Note>
      {!rough && !where.picked && (
        <Button onClick={onToggleMap} className="rp-where-action" aria-expanded={mapOpen}>
          <Bi text={mapOpen ? whereCopy.hideMap : whereCopy.adjust} />
        </Button>
      )}
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useLang();
  const labelId = useId();
  const unit = value === 1 ? who.person : who.persons;
  return (
    <div className="rp-people">
      <h2 id={labelId} className="rp-label">
        <Bi text={who.people} />
      </h2>
      <div className="rp-stepper" role="group" aria-labelledby={labelId}>
        <button
          type="button"
          className="rp-step"
          aria-label={t(who.fewer)}
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <output className="rp-count" aria-live="polite">
          <span className="rp-number">{value}</span>
          <Bi text={unit} className="visually-hidden" />
        </output>
        <button
          type="button"
          className="rp-step"
          aria-label={t(who.more)}
          disabled={value >= MAX_PEOPLE}
          onClick={() => onChange(value + 1)}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  );
}

function sentence(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
}

function SendNote({ state }: { state: SendState }) {
  switch (state.kind) {
    case "failed":
      return (
        <Note tone="danger" live>
          <Bi text={sendCopy.failed} />
        </Note>
      );
    case "rejected":
      return (
        <Note tone="danger" live>
          <Bi text={sendCopy.rejected} />
          {/* The API answers in English only. */}
          <span lang="en" className="rp-api-message">
            {sentence(state.message)}
          </span>
        </Note>
      );
    case "needs-point":
      return (
        <Note tone="danger" live>
          <Bi text={whereCopy.pickFirst} />
        </Note>
      );
    case "queued":
      return (
        <Note live>
          <Bi text={sendCopy.queued} />
        </Note>
      );
    default:
      return null;
  }
}

export function ReportForm({
  draft,
  onDraft,
  where,
  onRetryLocation,
  onPick,
  onPhotoPreparing,
  sendState,
  onSend,
}: {
  draft: Draft;
  onDraft: (update: (d: Draft) => Draft) => void;
  where: Where;
  onRetryLocation: () => void;
  onPick: (p: Point) => void;
  onPhotoPreparing: (pending: Promise<Photo | null>) => void;
  sendState: SendState;
  onSend: () => void;
}) {
  const { t } = useLang();
  const landmarkId = useId();
  const [presses, setPresses] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const busy = sendState.kind === "sending" || sendState.kind === "queued";
  const danger = draft.flags.some((f) => DANGER.includes(f));
  const point = where.kind === "found" ? where.point : null;
  // Without a usable fix the map is how the report gets a location; with a
  // good one it only opens when the person says the spot is elsewhere.
  const showMap =
    where.kind === "failed" ||
    (where.kind === "found" && (mapOpen || where.picked || rounded(where.accuracy) > ROUGH_M));
  const noted = sendState.kind !== "idle" && sendState.kind !== "sending";
  const toggle = (f: Flag) =>
    onDraft((d) => ({ ...d, flags: d.flags.includes(f) ? d.flags.filter((x) => x !== f) : [...d.flags, f] }));

  return (
    <form
      className="rp-form"
      data-map={showMap || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        setPresses((n) => n + 1);
        onSend();
      }}
    >
      <header className="rp-ask">
        <Bi as="h1" text={ask.title} className="rp-title" />
        {/* The first thing to give way when the screen fills up. */}
        {!showMap && !danger && !noted && <Bi as="p" text={ask.why} className="rp-why" />}
      </header>

      <section className="rp-location" aria-label={t(whereCopy.label)}>
        <LocationLine
          where={where}
          mapOpen={mapOpen}
          onToggleMap={() => setMapOpen((o) => !o)}
          onRetry={onRetryLocation}
        />
        {showMap && (
          <PlaceMap point={point} accuracy={where.kind === "found" ? where.accuracy : null} onPick={onPick} />
        )}
      </section>

      <Stepper value={draft.people} onChange={(people) => onDraft((d) => ({ ...d, people }))} />

      <fieldset className="rp-fieldset">
        <legend className="rp-label">
          <Bi text={who.notice} />
        </legend>
        <div className="rp-chips">
          {FLAGS.map((f) => (
            <Chip
              key={f}
              pressed={draft.flags.includes(f)}
              onToggle={() => toggle(f)}
              tone={DANGER.includes(f) ? "danger" : undefined}
            >
              <Bi text={flagText[f]} />
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="rp-landmark">
        <label htmlFor={landmarkId} className="rp-label">
          <Bi text={who.landmark} />
        </label>
        <input
          id={landmarkId}
          className="rp-input"
          type="text"
          inputMode="text"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={200}
          placeholder={t(who.landmarkPlaceholder)}
          value={draft.landmark}
          onChange={(e) => {
            const landmark = e.target.value;
            onDraft((d) => ({ ...d, landmark }));
          }}
        />
      </div>

      {config.features.photos && (
        <PhotoField
          photo={draft.photo}
          onPhoto={(photo) => onDraft((d) => ({ ...d, photo }))}
          onPreparing={onPhotoPreparing}
        />
      )}

      <div className="rp-send-bar">
        <SendNote state={sendState} />
        {danger && !noted && <Bi as="p" text={who.dangerNow} className="rp-danger-now" />}
        <div className="rp-send-row">
          {danger && (
            <ButtonLink variant="danger" href={`tel:${config.city.emergency}`} className="rp-call-emergency">
              <Bi text={call.emergency} />
            </ButtonLink>
          )}
          <Button type="submit" variant="primary" block busy={busy} className="rp-send">
            {presses > 0 && <span key={presses} className="rp-send-ring" aria-hidden="true" />}
            <Bi
              text={
                sendState.kind === "sending"
                  ? sendState.step === "photo"
                    ? sendCopy.sendingPhoto
                    : sendCopy.sending
                  : sendCopy.action
              }
            />
          </Button>
        </div>
      </div>
    </form>
  );
}
