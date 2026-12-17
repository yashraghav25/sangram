import { useId, useState } from "react";
import { FLAGS, type Flag } from "../../api/types";
import { config } from "../../config";
import { Bi, Button, ButtonLink, Chip, Note } from "../../ui";
import { ask, call, flagText, send as sendCopy, sentences, where as whereCopy, who } from "./copy";
import { PlaceMap } from "./PlaceMap";
import type { Point, Where } from "./where";

export type Draft = { people: number; flags: Flag[]; landmark: string };

export type SendState =
  | { kind: "idle" }
  | { kind: "queued" }
  | { kind: "sending" }
  | { kind: "failed" }
  | { kind: "rejected"; message: string }
  | { kind: "needs-point" };

const DANGER: Flag[] = ["injured", "unresponsive"];
const MAX_PEOPLE = 20;

function LocationLine({ where, onRetry }: { where: Where; onRetry: () => void }) {
  if (where.kind === "locating") {
    return (
      <Note live>
        <span className="rp-where" data-state="locating">
          <Bi text={whereCopy.locating} />
        </span>
      </Note>
    );
  }
  if (where.kind === "found") {
    if (where.picked) {
      return (
        <Note live>
          <span className="rp-where" data-state="found">
            <Bi text={sentences(whereCopy.picked, whereCopy.pickedHint)} />
          </span>
        </Note>
      );
    }
    const m = Math.max(5, Math.round((where.accuracy ?? 0) / 5) * 5);
    const rough = m > 150;
    return (
      <Note live>
        <span className="rp-where" data-state={rough ? "rough" : "found"}>
          <Bi text={rough ? whereCopy.rough(m) : sentences(whereCopy.found(m), whereCopy.adjust)} />
        </span>
      </Note>
    );
  }
  const why = whereCopy[where.reason];
  return (
    <div className="rp-stack">
      <Note tone="danger" live>
        <Bi text={why} />
      </Note>
      <p className="rp-quiet">
        <Bi text={whereCopy.needsPoint} />
      </p>
      {where.reason !== "unsupported" && (
        <Button onClick={onRetry} className="rp-retry">
          <Bi text={whereCopy.retry} />
        </Button>
      )}
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const labelId = useId();
  const unit = value === 1 ? who.person : who.persons;
  return (
    <div className="rp-field">
      <h2 id={labelId} className="rp-label">
        <Bi text={who.people} />
      </h2>
      <div className="rp-stepper" role="group" aria-labelledby={labelId}>
        <button
          type="button"
          className="rp-step"
          aria-label={who.fewer}
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <output className="rp-count" aria-live="polite">
          <span className="rp-number">{value}</span>
          <Bi text={unit} className="rp-unit" />
        </output>
        <button
          type="button"
          className="rp-step"
          aria-label={who.more}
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
  hadFix,
  onRetryLocation,
  onPick,
  sendState,
  onSend,
}: {
  draft: Draft;
  onDraft: (update: (d: Draft) => Draft) => void;
  where: Where;
  hadFix: boolean;
  onRetryLocation: () => void;
  onPick: (p: Point) => void;
  sendState: SendState;
  onSend: () => void;
}) {
  const landmarkId = useId();
  const [presses, setPresses] = useState(0);
  const busy = sendState.kind === "sending" || sendState.kind === "queued";
  const danger = draft.flags.some((f) => DANGER.includes(f));
  const point = where.kind === "found" ? where.point : null;
  // Without a GPS fix the map is how the report gets a location, so it sits
  // right under the explanation; with one it is only for fine-tuning.
  const map = where.kind !== "locating" && (
    <PlaceMap
      point={point}
      accuracy={where.kind === "found" ? where.accuracy : null}
      onPick={onPick}
      compact={hadFix}
    />
  );
  const toggle = (f: Flag) =>
    onDraft((d) => ({ ...d, flags: d.flags.includes(f) ? d.flags.filter((x) => x !== f) : [...d.flags, f] }));

  return (
    <form
      className="rp-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        setPresses((n) => n + 1);
        onSend();
      }}
    >
      <header className="rp-ask">
        <Bi as="h1" text={ask.title} className="rp-title" />
        <Bi as="p" text={ask.why} className="rp-why" />
      </header>

      <section className="rp-section" aria-label="जगह / Location">
        <LocationLine where={where} onRetry={onRetryLocation} />
        {!hadFix && map}
      </section>

      <Stepper value={draft.people} onChange={(people) => onDraft((d) => ({ ...d, people }))} />

      <fieldset className="rp-field rp-fieldset">
        <legend className="rp-label">
          <Bi text={who.notice} />
        </legend>
        <Bi as="p" text={who.noticeHint} className="rp-quiet" />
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
        {danger && (
          <div className="rp-danger-now">
            <Bi as="p" text={who.dangerNow} />
            <ButtonLink variant="danger" href={`tel:${config.city.emergency}`} block className="rp-call-emergency">
              <Bi text={call.emergency} />
            </ButtonLink>
          </div>
        )}
      </fieldset>

      <div className="rp-field">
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
          placeholder={who.landmarkPlaceholder}
          value={draft.landmark}
          onChange={(e) => {
            const landmark = e.target.value;
            onDraft((d) => ({ ...d, landmark }));
          }}
        />
        {hadFix && map}
      </div>

      <div className="rp-send-bar">
        <SendNote state={sendState} />
        <Button type="submit" variant="primary" block busy={busy} className="rp-send">
          {presses > 0 && <span key={presses} className="rp-send-ring" aria-hidden="true" />}
          <Bi text={sendState.kind === "sending" ? sendCopy.sending : sendCopy.action} />
        </Button>
      </div>
    </form>
  );
}
