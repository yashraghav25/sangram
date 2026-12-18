import { type FormEvent, useId, useRef, useState } from "react";
import type { Language, Offer, VolunteerProfile, VolunteerProfileInput } from "../../api/types";
import { config } from "../../config";
import { SodiumMap } from "../../map/SodiumMap";
import { Bi, Button, Chip, useLang } from "../../ui";
import { Action, ApiProblemNote, Field, Problem, Status, Title } from "./bits";
import { NightStrip } from "./NightStrip";
import { type ApiProblem, apiProblem, LANGUAGE_TEXT, OFFER_TEXT, ORG_TYPE_TEXT, t } from "./copy";
import { focusFirstError, useTask } from "./hooks";
import {
  afterStart,
  type Draft,
  draftOf,
  emptyDraft,
  hoursWords,
  insideCity,
  LANGUAGES,
  MAX_RADIUS_M,
  MIN_RADIUS_M,
  OFFERS,
  ORG_TYPES,
  OUTSIDE_CITY,
  PLACES,
  type Point,
  radiusWords,
  slots,
  type Text,
  timeWords,
  validate,
  zoomFor,
} from "./profile";

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

// A 400 carries only the backend's English message, so the email case is recognised by the field it names.
const aboutEmail = (p: ApiProblem | null): ApiProblem | null =>
  p?.serverMessage && /e-?mail/i.test(p.serverMessage) ? { ...p, text: t.form.emailRejected } : p;

export function ProfileForm({
  existing,
  account,
  notice,
  save,
  onSaved,
  onCancel,
  onSignIn,
}: {
  existing: VolunteerProfile | null;
  account: string | null;
  notice?: Text;
  save: (p: VolunteerProfileInput) => Promise<VolunteerProfile>;
  onSaved: (p: VolunteerProfile) => void;
  onCancel?: () => void;
  onSignIn: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => (existing ? draftOf(existing) : emptyDraft()));
  const [checked, setChecked] = useState(false);
  const task = useTask(apiProblem);
  const { errors, input } = validate(draft);
  const err = (k: keyof typeof errors) => (checked ? (errors[k] ?? null) : null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const formRef = useRef<HTMLFormElement>(null);

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (!input) {
      focusFirstError(formRef.current);
      return;
    }
    void task.run(async () => onSaved(await save(input)));
  }

  return (
    <form ref={formRef} className="vol-stack" onSubmit={submit} noValidate>
      <Title text={existing ? t.form.titleEdit : t.form.titleNew} />
      {notice && <Status text={notice} />}
      {!existing && (
        <p>
          <Bi text={t.form.leadNew} />
        </p>
      )}

      <Field label={t.form.name} hint={t.form.nameHint} error={err("name")}>
        {(aria) => (
          <input
            {...aria}
            className="vol-input"
            autoComplete="name"
            maxLength={120}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        )}
      </Field>

      <fieldset className="vol-fieldset">
        <legend className="vol-label">
          <Bi text={t.form.orgType} />
        </legend>
        <div className="vol-choices">
          {ORG_TYPES.map((o) => (
            <label key={o} className="vol-choice">
              <input
                type="radio"
                name="org_type"
                value={o}
                checked={draft.org_type === o}
                onChange={() => set({ org_type: o })}
              />
              <Bi text={ORG_TYPE_TEXT[o]} />
            </label>
          ))}
        </div>
        {err("org_type") && (
          <p className="vol-error" tabIndex={-1}>
            <Bi text={err("org_type")!} />
          </p>
        )}
      </fieldset>

      {draft.org_type && draft.org_type !== "individual" && (
        <Field label={t.form.org} hint={t.form.optional} error={err("org")}>
          {(aria) => (
            <input
              {...aria}
              className="vol-input"
              autoComplete="organization"
              maxLength={120}
              value={draft.org}
              onChange={(e) => set({ org: e.target.value })}
            />
          )}
        </Field>
      )}

      <AreaPicker
        area={draft.area}
        radius={draft.radius_m}
        error={err("area")}
        onArea={(area) => set({ area })}
        onRadius={(radius_m) => set({ radius_m })}
      />

      <HoursPicker
        start={draft.start}
        end={draft.end}
        error={err("hours")}
        onChange={(start, end) => set({ start, end })}
      />

      <fieldset className="vol-fieldset">
        <legend className="vol-label">
          <Bi text={t.form.offers} />
        </legend>
        <p className="vol-hint">
          <Bi text={t.form.optional} />
        </p>
        <div className="vol-chips">
          {OFFERS.map((o: Offer) => (
            <Chip
              key={o}
              pressed={draft.can_offer.includes(o)}
              onToggle={() => set({ can_offer: toggle(draft.can_offer, o) })}
            >
              <Bi text={OFFER_TEXT[o]} />
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="vol-fieldset">
        <legend className="vol-label">
          <Bi text={t.form.languages} />
        </legend>
        <div className="vol-chips vol-chips-row">
          {LANGUAGES.map((l: Language) => (
            <Chip
              key={l}
              pressed={draft.languages.includes(l)}
              onToggle={() => set({ languages: toggle(draft.languages, l) })}
            >
              <Bi text={LANGUAGE_TEXT[l]} />
            </Chip>
          ))}
        </div>
      </fieldset>

      {config.features.emailAlerts && (
        <EmailSwitch
          on={draft.email_alerts}
          onChange={(email_alerts) => set({ email_alerts })}
          hint={
            existing?.email_alerts === "on" && draft.email_alerts
              ? t.form.emailAlreadyOn(account)
              : t.form.emailFirst(account)
          }
        />
      )}

      <div className="vol-actions">
        {checked && !input && <Problem text={t.form.fixBelow} />}
        <ApiProblemNote problem={aboutEmail(task.problem)} onSignIn={onSignIn} />
        <Action
          variant="primary"
          type="submit"
          label={existing ? t.form.submitEdit : t.form.submitNew}
          busyLabel={existing ? t.form.savingEdit : t.form.sendingNew}
          busy={task.busy}
        />
        {onCancel && (
          <Button block onClick={onCancel} disabled={task.busy}>
            <Bi text={t.form.cancel} />
          </Button>
        )}
      </div>
    </form>
  );
}

type View = { center: Point; zoom: number };

function AreaPicker({
  area,
  radius,
  error,
  onArea,
  onRadius,
}: {
  area: Point | null;
  radius: number;
  error: Text | null;
  onArea: (p: Point) => void;
  onRadius: (m: number) => void;
}) {
  // Only explicit jumps (location, known place) move the map; taps leave it where the person put it.
  const [view, setView] = useState<View>(() =>
    area ? { center: area, zoom: zoomFor(radius, area.lat) } : { center: config.city.centre, zoom: 11 },
  );
  const [place, setPlace] = useState("");
  const [locating, setLocating] = useState(false);
  const [pickError, setPickError] = useState<Text | null>(null);
  const { lang } = useLang();

  function pick(p: Point, jump: boolean) {
    if (!insideCity(p)) {
      setPickError(OUTSIDE_CITY);
      return;
    }
    setPickError(null);
    onArea(p);
    if (jump) setView({ center: p, zoom: zoomFor(radius, p.lat) });
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      setPickError(t.form.locFailed);
      return;
    }
    setLocating(true);
    setPickError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPlace("");
        pick({ lat: pos.coords.latitude, lon: pos.coords.longitude }, true);
      },
      (e) => {
        setLocating(false);
        setPickError(e.code === e.PERMISSION_DENIED ? t.form.locDenied : t.form.locFailed);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  const shown = error ?? pickError;
  const fit = () => area && setView({ center: area, zoom: zoomFor(radius, area.lat) });

  return (
    <fieldset className="vol-fieldset">
      <legend className="vol-label">
        <Bi text={t.form.area} />
      </legend>
      <p className="vol-hint">
        <Bi text={t.form.areaHint} />
      </p>
      <SodiumMap
        className="vol-map"
        label={t.form.mapLabel[lang]}
        center={view.center}
        zoom={view.zoom}
        area={area ? { ...area, radius_m: radius } : undefined}
        pins={area ? [{ id: "centre", kind: "target", ...area }] : []}
        onMapClick={(p) => {
          setPlace("");
          pick(p, false);
        }}
      />
      <p className="vol-hint" aria-live="polite">
        <Bi text={area ? t.form.areaSet : t.form.areaUnset} />
      </p>
      {shown && (
        <p className="vol-error" role="alert" tabIndex={-1}>
          <Bi text={shown} />
        </p>
      )}
      <Action label={t.form.locate} busyLabel={t.form.locating} busy={locating} onClick={locate} />
      <Field label={t.form.place}>
        {(aria) => (
          <div className="vol-select-wrap">
            <select
              {...aria}
              className="vol-input vol-select"
              value={place}
              onChange={(e) => {
                setPlace(e.target.value);
                const p = PLACES.find((x) => x.id === e.target.value);
                if (p) pick({ lat: p.lat, lon: p.lon }, true);
              }}
            >
              <option value="">{t.form.placeNone[lang]}</option>
              {PLACES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name[lang]}
                </option>
              ))}
            </select>
          </div>
        )}
      </Field>
      <Field label={t.form.radius}>
        {(aria) => (
          <div className="vol-range">
            <input
              {...aria}
              type="range"
              min={MIN_RADIUS_M}
              max={MAX_RADIUS_M}
              step={100}
              value={radius}
              aria-valuetext={radiusWords(radius)[lang]}
              onChange={(e) => onRadius(Number(e.target.value))}
              onPointerUp={fit}
              onKeyUp={fit}
            />
            <Bi text={radiusWords(radius)} className="vol-reading" />
          </div>
        )}
      </Field>
    </fieldset>
  );
}

function HoursPicker({
  start,
  end,
  error,
  onChange,
}: {
  start: string;
  end: string;
  error: Text | null;
  onChange: (start: string, end: string) => void;
}) {
  const { lang } = useLang();
  const label = (hhmm: string) => timeWords(hhmm)[lang];
  return (
    <fieldset className="vol-fieldset">
      <legend className="vol-label">
        <Bi text={t.form.hours} />
      </legend>
      <div className="vol-hours">
        <Field label={t.form.from}>
          {(aria) => (
            <div className="vol-select-wrap">
              <select
                {...aria}
                className="vol-input vol-select"
                value={start}
                onChange={(e) => onChange(e.target.value, end)}
              >
                {slots("16:00", [start]).map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </Field>
        <Field label={t.form.until}>
          {(aria) => (
            <div className="vol-select-wrap">
              <select
                {...aria}
                className="vol-input vol-select"
                value={end}
                onChange={(e) => onChange(start, e.target.value)}
              >
                {slots(afterStart(start), [end]).map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </Field>
      </div>
      <NightStrip start={start} end={end} />
      <p className="vol-reading" aria-live="polite">
        <Bi text={hoursWords(start, end)} />
      </p>
      {error && (
        <p className="vol-error" tabIndex={-1}>
          <Bi text={error} />
        </p>
      )}
    </fieldset>
  );
}

function EmailSwitch({ on, onChange, hint }: { on: boolean; onChange: (on: boolean) => void; hint: Text }) {
  const id = useId();
  return (
    <div className="vol-fieldset">
      <label className="vol-switch">
        <span className="vol-label">
          <Bi text={t.form.email} />
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          aria-describedby={`${id}-hint`}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="vol-switch-track" aria-hidden="true" />
      </label>
      <p id={`${id}-hint`} className="vol-hint">
        <Bi text={hint} />
      </p>
    </div>
  );
}
