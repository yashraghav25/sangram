import { type FormEvent, useId, useMemo, useState } from "react";
import { ApiError, type VolunteerRecord } from "../../api/types";
import { Button, type Lang, Note, type Pair, useLang } from "../../ui";
import type { Source } from "./data";
import { EMAIL_WORDS, LANGUAGE_WORDS, OFFER_WORDS, ORG_WORDS, count, hours, list } from "./words";

const MAX_REASON = 200;

const W = {
  title: { en: "Volunteers", hi: "स्वयंसेवक" },
  rule: {
    en: "Volunteers are offered cases in their own area and hours, never reports about a woman or children. Blocking someone stops all future offers to them.",
    hi: "स्वयंसेवकों को सिर्फ़ उनके इलाक़े और समय के केस भेजे जाते हैं, किसी महिला या बच्चों वाली सूचना कभी नहीं। ब्लॉक करने पर उन्हें आगे कोई अनुरोध नहीं जाता।",
  },
  colWho: { en: "Volunteer", hi: "स्वयंसेवक" },
  colWhere: { en: "Area and hours", hi: "इलाक़ा और समय" },
  colOffer: { en: "Can offer", hi: "क्या दे सकते हैं" },
  colReach: { en: "How offers reach them", hi: "अनुरोध कैसे पहुँचते हैं" },
  colCases: { en: "Cases taken", hi: "लिए गए केस" },
  colState: { en: "Status", hi: "स्थिति" },
  nothing: { en: "Nothing listed", hi: "कुछ नहीं बताया" },
  noPhone: { en: "No verified phone", hi: "फ़ोन सत्यापित नहीं" },
  outboxOnly: { en: "Offers wait in the outbox for you", hi: "अनुरोध आपके संदेशों में रुकेंगे" },
  active: { en: "Active", hi: "सक्रिय" },
  blocked: { en: "Blocked", hi: "ब्लॉक" },
  block: { en: "Block", hi: "ब्लॉक करें" },
  blocking: { en: "Blocking", hi: "ब्लॉक हो रहा है" },
  unblock: { en: "Unblock", hi: "ब्लॉक हटाएँ" },
  unblocking: { en: "Unblocking", hi: "ब्लॉक हट रहा है" },
  cancel: { en: "Cancel", hi: "रद्द करें" },
  reasonHint: { en: "Up to 200 characters.", hi: "ज़्यादा से ज़्यादा 200 अक्षर।" },
  needReason: { en: "Write a short reason first.", hi: "पहले छोटा-सा कारण लिखें।" },
} satisfies Record<string, Pair<string>>;

type Action = "block" | "unblock";

function failure(err: unknown, action: Action): Pair<string> {
  const doing: Pair<string> =
    action === "block" ? { en: "block them", hi: "ब्लॉक करना" } : { en: "unblock them", hi: "ब्लॉक हटाना" };
  if (err instanceof ApiError) {
    if (err.status === 404)
      return {
        en: "This volunteer has deleted their profile. Refresh the list.",
        hi: "इस स्वयंसेवक ने अपनी प्रोफ़ाइल मिटा दी है। सूची ताज़ा करें।",
      };
    if (err.status === 401 || err.status === 403)
      return {
        en: `Sangram refused to ${doing.en}. Sign in again with an operator account.`,
        hi: `संग्राम ने ${doing.hi} नहीं होने दिया। ऑपरेटर खाते से फिर साइन इन करें।`,
      };
    return { en: `Couldn't ${doing.en}: ${err.message}`, hi: `${doing.hi} नहीं हो सका: ${err.message}` };
  }
  return {
    en: `Couldn't reach Sangram to ${doing.en}. Check your connection and try again.`,
    hi: `${doing.hi} नहीं हो सका, संग्राम से संपर्क नहीं हुआ। कनेक्शन जाँचें और फिर कोशिश करें।`,
  };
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
  const { lang, t } = useLang();
  const sorted = useMemo(
    () => [...volunteers].sort((a, b) => Number(a.blocked) - Number(b.blocked) || a.name.localeCompare(b.name)),
    [volunteers],
  );
  const blocked = sorted.filter((v) => v.blocked).length;
  const summary =
    lang === "hi"
      ? `${count.format(sorted.length)} स्वयंसेवक${blocked ? `, ${blocked} ब्लॉक` : ""}`
      : `${count.format(sorted.length)} ${sorted.length === 1 ? "volunteer" : "volunteers"}${blocked ? `, ${blocked} blocked` : ""}`;

  return (
    <main className="c-page" aria-label={t(W.title)}>
      <div className="c-page-intro">
        <div className="c-page-row">
          <h1 className="c-page-h">{t(W.title)}</h1>
          {sorted.length > 0 && <p className="c-meta">{summary}</p>}
        </div>
        <p className="c-lede">{t(W.rule)}</p>
      </div>
      {sorted.length === 0 ? (
        <p className="c-empty">
          {lang === "hi"
            ? `अभी किसी स्वयंसेवक ने साइन अप नहीं किया। लोगों को ${window.location.origin}/volunteer भेजें ताकि वे जुड़ सकें।`
            : `No volunteers have signed up yet. Share ${window.location.origin}/volunteer so people can sign up.`}
        </p>
      ) : (
        <table className="c-vols">
          <thead>
            <tr>
              <th scope="col">{t(W.colWho)}</th>
              <th scope="col">{t(W.colWhere)}</th>
              <th scope="col">{t(W.colOffer)}</th>
              <th scope="col">{t(W.colReach)}</th>
              <th scope="col" className="c-vol-num">
                {t(W.colCases)}
              </th>
              <th scope="col">{t(W.colState)}</th>
            </tr>
          </thead>
          {sorted.map((v) => (
            <VolunteerRow key={v.id} v={v} source={source} onChanged={onChanged} refresh={refresh} />
          ))}
        </table>
      )}
    </main>
  );
}

function reach(v: VolunteerRecord, lang: Lang): { phone: string; email: string; outboxOnly: boolean } {
  const hi = lang === "hi";
  const phone = v.phone
    ? `${v.phone}, ${v.sms_alerts ? (hi ? "SMS से अनुरोध चालू" : "SMS offers on") : hi ? "SMS बंद" : "no SMS"}`
    : W.noPhone[lang];
  return { phone, email: EMAIL_WORDS[v.email_alerts][lang], outboxOnly: !v.sms_alerts && v.email_alerts !== "on" };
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
  const { lang, t } = useLang();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone?: "danger" | "success"; text: Pair<string> } | null>(null);
  const id = useId();

  async function block(e: FormEvent) {
    e.preventDefault();
    // The server collapses runs of whitespace before checking the length, so do the same here.
    const why = reason.split(/\s+/).filter(Boolean).join(" ");
    if (!why) {
      setNote({ tone: "danger", text: W.needReason });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      onChanged(await source.blockVolunteer(v.id, why));
      setAsking(false);
      setReason("");
      setNote({
        tone: "success",
        text: {
          en: `Blocked. ${v.name} gets no more offers.`,
          hi: `ब्लॉक हो गया। ${v.name} को अब कोई अनुरोध नहीं जाएगा।`,
        },
      });
    } catch (err) {
      setNote({ tone: "danger", text: failure(err, "block") });
    } finally {
      setBusy(false);
    }
  }

  async function unblock() {
    setBusy(true);
    setNote(null);
    try {
      await source.unblockVolunteer(v.id);
      onChanged({ ...v, blocked: false });
      setNote({
        tone: "success",
        text: {
          en: `Unblocked. ${v.name} can be offered cases again.`,
          hi: `ब्लॉक हट गया। ${v.name} को फिर से केस भेजे जा सकते हैं।`,
        },
      });
      refresh();
    } catch (err) {
      setNote({ tone: "danger", text: failure(err, "unblock") });
    } finally {
      setBusy(false);
    }
  }

  const km = count.format(v.area.radius_m / 1000);
  const where = `${v.area.lat.toFixed(4)}, ${v.area.lon.toFixed(4)}`;
  const offers = (v.can_offer ?? []).map((o) => OFFER_WORDS[o][lang]);
  const langs = (v.languages ?? []).map((l) => LANGUAGE_WORDS[l][lang]);
  const r = reach(v, lang);
  const org = `${ORG_WORDS[v.org_type][lang]}${v.org ? `, ` : ""}`;

  return (
    <tbody className="c-vol" data-blocked={v.blocked || undefined}>
      <tr>
        <th scope="row" className="c-vol-who">
          <span className="c-vol-name" lang="en">
            {v.name}
          </span>
          <span className="c-meta">
            {org}
            {v.org && <span lang="en">{v.org}</span>}
          </span>
          {langs.length > 0 && (
            <span className="c-meta">{lang === "hi" ? `${list(langs, lang)} बोलते हैं` : `Speaks ${list(langs, lang)}`}</span>
          )}
        </th>
        <td>
          <span className="c-cell-line">
            {lang === "hi" ? `${where} से ${km} किमी के अंदर` : `Within ${km} km of ${where}`}
          </span>
          <span className="c-cell-line c-meta">{hours(v.hours.start, v.hours.end, lang)}</span>
        </td>
        <td>{offers.length ? list(offers, lang) : <span className="c-meta">{t(W.nothing)}</span>}</td>
        <td>
          <span className="c-cell-line">{r.phone}</span>
          <span className="c-cell-line" data-email={v.email_alerts}>
            {r.email}
          </span>
          {r.outboxOnly && !v.blocked && <span className="c-cell-line c-meta">{t(W.outboxOnly)}</span>}
        </td>
        <td className="c-vol-num">
          <span className="c-vol-cases">{count.format(v.cases_taken)}</span>
        </td>
        <td className="c-vol-act">
          <span className="c-vol-state">{v.blocked ? t(W.blocked) : t(W.active)}</span>
          {v.blocked ? (
            <button type="button" className="c-textbtn" onClick={unblock} disabled={busy}>
              {busy ? t(W.unblocking) : t(W.unblock)}
            </button>
          ) : (
            !asking && (
              <button
                type="button"
                className="c-textbtn"
                onClick={() => {
                  setAsking(true);
                  setNote(null);
                }}
              >
                {t(W.block)}
              </button>
            )
          )}
        </td>
      </tr>
      {(asking || note) && (
        <tr className="c-vol-more">
          <td colSpan={6}>
            {asking && !v.blocked && (
              <form className="c-blockform" onSubmit={block} noValidate>
                <label className="c-field" htmlFor={id}>
                  <span>
                    {lang === "hi" ? (
                      <>
                        <span lang="en">{v.name}</span> को क्यों ब्लॉक कर रहे हैं?
                      </>
                    ) : (
                      `Why are you blocking ${v.name}?`
                    )}{" "}
                    {t(W.reasonHint)}
                  </span>
                  <input
                    id={id}
                    required
                    maxLength={MAX_REASON}
                    value={reason}
                    autoFocus
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (note?.tone === "danger") setNote(null);
                    }}
                  />
                </label>
                <Button variant="danger" type="submit" busy={busy} disabled={busy}>
                  {busy ? t(W.blocking) : t(W.block)}
                </Button>
                <Button
                  onClick={() => {
                    setAsking(false);
                    setReason("");
                    setNote(null);
                  }}
                  disabled={busy}
                >
                  {t(W.cancel)}
                </Button>
              </form>
            )}
            {note && (
              <Note tone={note.tone} live>
                {t(note.text)}
              </Note>
            )}
          </td>
        </tr>
      )}
    </tbody>
  );
}
