import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import type { CaseSummary, GapLetter, OutboxMessage } from "../../api/types";
import { type Lang, type Pair, useLang } from "../../ui";
import { KIND_WORDS, caseStatus, clock, day, tierOne } from "./words";

type Group = { caseId: string; latest: number; messages: OutboxMessage[] };

const W = {
  title: { en: "Outbox", hi: "संदेश" },
  lede: {
    en: "Volunteers with email alerts on get their offers by email automatically. Pass on everything marked Not sent yourself: call, or forward it with the responder's link.",
    hi: "जिन स्वयंसेवकों के ईमेल अलर्ट चालू हैं, उन्हें अनुरोध अपने-आप ईमेल हो जाते हैं। जिन पर “नहीं भेजा गया” लिखा है, उन्हें आप ख़ुद पहुँचाएँ: फ़ोन करें, या मदद करने वाले के लिंक के साथ आगे भेजें।",
  },
  empty: {
    en: "The outbox is empty. When a report opens a case, each offer to a caretaker, volunteer or rescue team appears here.",
    hi: "अभी कोई संदेश नहीं। जब किसी सूचना से केस खुलेगा, तो केयरटेकर, स्वयंसेवक या रेस्क्यू टीम को भेजा हर अनुरोध यहाँ दिखेगा।",
  },
  index: { en: "Cases in the outbox", hi: "संदेशों वाले केस" },
  noLandmark: { en: "Case without a landmark", hi: "बिना पहचान चिह्न का केस" },
  case: { en: "Case", hi: "केस" },
  failedHint: {
    en: "The email didn't go through. Call them, or forward the message and link yourself.",
    hi: "ईमेल नहीं पहुँचा। उन्हें फ़ोन करें, या संदेश और लिंक ख़ुद भेजें।",
  },
  copy: { en: "Copy link", hi: "लिंक कॉपी करें" },
  copied: { en: "Copied", hi: "कॉपी हो गया" },
  copyBlocked: {
    en: "The browser blocked copying. The link is selected: press Ctrl+C.",
    hi: "ब्राउज़र ने कॉपी करने से रोका। लिंक चुना हुआ है: Ctrl+C दबाएँ।",
  },
  letterNote: {
    en: "The reporter signs and sends this themselves. Sangram never sends it. Every claim in it is backed by a source below.",
    hi: "सूचना देने वाले इसे ख़ुद हस्ताक्षर करके भेजते हैं। संग्राम इसे कभी नहीं भेजता। इसकी हर बात के नीचे स्रोत दिया है।",
  },
  sources: { en: "Sources", hi: "स्रोत" },
} satisfies Record<string, Pair<string>>;

type SendState = "emailed" | "emailFailed" | "texted" | "smsFailed" | "queued" | "notSent";

const SEND_WORDS: Record<SendState, Pair<string>> = {
  emailed: { en: "Emailed", hi: "ईमेल हो गया" },
  emailFailed: { en: "Email failed", hi: "ईमेल नहीं गया" },
  texted: { en: "Texted", hi: "SMS हो गया" },
  smsFailed: { en: "SMS failed", hi: "SMS नहीं गया" },
  queued: { en: "Waiting to send", hi: "भेजा जाना बाकी" },
  notSent: { en: "Not sent", hi: "नहीं भेजा गया" },
};

const CHANNEL_WORDS: Record<OutboxMessage["to"]["channel"], Pair<string>> = {
  email: { en: "by email", hi: "ईमेल से" },
  sms: { en: "by SMS", hi: "SMS से" },
  outbox: { en: "pass it on yourself", hi: "आपको ख़ुद पहुँचाना है" },
};

function sendState(m: OutboxMessage): SendState {
  const email = m.to.channel === "email";
  if (m.status === "sent") return email ? "emailed" : "texted";
  if (m.status === "failed") return email ? "emailFailed" : "smsFailed";
  if (m.status === "queued") return "queued";
  return "notSent";
}

function responderUrl(m: OutboxMessage) {
  if (!m.claim) return null;
  return `${window.location.origin}/case/${encodeURIComponent(m.case_id)}#r=${encodeURIComponent(m.claim.responder_id)}&c=${m.claim.code}`;
}

// The backend stores only the letter's first Hindi line ("सेवा में,") as the
// message's `hi`, so the Hindi subject is read from the letter body instead.
function letterSubject(letter: GapLetter, lang: Lang) {
  if (lang === "en") return letter.subject;
  const line = letter.body_hi.split("\n").find((l) => l.startsWith("विषय:"));
  return line ? line.replace(/^विषय:\s*/, "") : letter.subject;
}

function recipient(m: OutboxMessage, lang: Lang) {
  return m.to.tier === "reporter" ? tierOne("reporter", lang) : m.to.name;
}

export function OutboxView({ outbox, cases }: { outbox: OutboxMessage[]; cases: CaseSummary[] }) {
  const { lang, t } = useLang();
  const { hash } = useLocation();
  const caseById = useMemo(() => new Map(cases.map((c) => [c.case_id, c])), [cases]);
  const groups = useMemo(() => {
    const by = new Map<string, Group>();
    for (const m of outbox) {
      const g = by.get(m.case_id) ?? { caseId: m.case_id, latest: 0, messages: [] };
      g.messages.push(m);
      g.latest = Math.max(g.latest, Date.parse(m.created_at));
      by.set(m.case_id, g);
    }
    for (const g of by.values()) g.messages.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return [...by.values()].sort((a, b) => b.latest - a.latest);
  }, [outbox]);

  const tally = useMemo(() => {
    const n: Record<SendState, number> = { emailed: 0, emailFailed: 0, texted: 0, smsFailed: 0, queued: 0, notSent: 0 };
    for (const m of outbox) n[sendState(m)] += 1;
    return (Object.keys(n) as SendState[]).filter((k) => n[k] > 0).map((k) => [k, n[k]] as const);
  }, [outbox]);

  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [hash, groups.length]);

  return (
    <main className="c-page c-split" aria-label={t(W.title)}>
      <div className="c-page-intro">
        <div className="c-page-row">
          <h1 className="c-page-h">{t(W.title)}</h1>
          {tally.length > 0 && (
            <ul className="c-tally">
              {tally.map(([k, n]) => (
                <li key={k} data-state={k}>
                  <span className="c-tally-n">{n}</span> {t(SEND_WORDS[k])}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="c-lede">{t(W.lede)}</p>
      </div>
      {groups.length === 0 ? (
        <p className="c-empty">{t(W.empty)}</p>
      ) : (
        <div className="c-outbox">
          <nav className="c-outbox-index" aria-label={t(W.index)}>
            <ul>
              {groups.map((g) => {
                const landmark = caseById.get(g.caseId)?.landmark;
                const n = g.messages.length;
                return (
                  <li key={g.caseId}>
                    <a href={`#case-${g.caseId}`} aria-current={hash === `#case-${g.caseId}` ? "location" : undefined}>
                      <span lang="en">{landmark || g.caseId}</span>
                      <span className="c-outbox-index-n">
                        {n} {lang === "hi" ? "संदेश" : n === 1 ? "message" : "messages"}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="c-outbox-groups">
            {groups.map((g) => {
              const c = caseById.get(g.caseId);
              return (
                <section key={g.caseId} id={`case-${g.caseId}`} className="c-group" aria-labelledby={`h-${g.caseId}`}>
                  <h2 className="c-group-h" id={`h-${g.caseId}`}>
                    {c?.landmark ? <span lang="en">{c.landmark}</span> : t(W.noLandmark)}
                  </h2>
                  <p className="c-meta">
                    {c ? `${caseStatus(c, lang)}${lang === "hi" ? "।" : "."} ` : ""}
                    {t(W.case)} {g.caseId}
                  </p>
                  <ul className="c-messages">
                    {g.messages.map((m, i) => (
                      <Message key={`${m.created_at}-${m.to.id}-${i}`} m={m} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}

function Message({ m }: { m: OutboxMessage }) {
  const { lang, t } = useLang();
  const url = responderUrl(m);
  const state = sendState(m);
  const who = recipient(m, lang);
  return (
    <li className="c-message">
      <div className="c-message-head">
        <p className="c-message-to">
          <span className="c-message-name">{who}</span>
          <span className="c-meta">
            {[m.to.tier === "reporter" ? null : tierOne(m.to.tier, lang), m.to.phone, t(CHANNEL_WORDS[m.to.channel])]
              .filter(Boolean)
              .join(", ")}
          </span>
        </p>
        <p className="c-message-when">
          {t(KIND_WORDS[m.kind])}, {clock(m.created_at, lang)} {day(m.created_at, lang)}
        </p>
        <span className="c-sendstate" data-state={state}>
          {t(SEND_WORDS[state])}
        </span>
      </div>
      <p className="c-message-text" lang={lang}>
        {m.letter ? letterSubject(m.letter, lang) : m[lang]}
      </p>
      {state === "emailFailed" && <p className="c-failed">{t(W.failedHint)}</p>}
      {url && <CopyLink url={url} who={who} />}
      {m.letter && <Letter letter={m.letter} />}
    </li>
  );
}

function CopyLink({ url, who }: { url: string; who: string }) {
  const { lang, t } = useLang();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      field.current?.select();
      setState("failed");
    }
  }
  useEffect(() => {
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);
  return (
    <div className="c-link">
      <label className="c-link-label" htmlFor={id}>
        {lang === "hi" ? `${who} के लिए केस खोलने का लिंक` : `Link for ${who} to open the case`}
      </label>
      <div className="c-link-row">
        <input
          ref={field}
          id={id}
          className="c-link-field"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button type="button" className="c-textbtn c-copy" onClick={copy}>
          {state === "copied" ? t(W.copied) : t(W.copy)}
        </button>
      </div>
      {state === "failed" && (
        <span className="c-link-note" role="status">
          {t(W.copyBlocked)}
        </span>
      )}
    </div>
  );
}

// Letters carry their own "Sources" block as plain text; the citations are
// shown as a linked list instead, so the duplicate block is cut.
function withoutSources(body: string) {
  return body.split(/\n(?:Sources|स्रोत)\n/)[0].trimEnd();
}

function Cited({ text, anchor }: { text: string; anchor: string }) {
  const { t } = useLang();
  const parts = text.split(/(\[\d+\])/);
  return (
    <>
      {parts.map((p, i) => {
        const n = p.match(/^\[(\d+)\]$/)?.[1];
        return n ? (
          <a key={i} className="c-cite" href={`#${anchor}-${n}`} aria-label={`${t(W.sources)} ${n}`}>
            [{n}]
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        );
      })}
    </>
  );
}

function Letter({ letter }: { letter: GapLetter }) {
  const { lang, t } = useLang();
  const anchor = `cite${useId().replace(/\W/g, "")}`;
  return (
    <details className="c-letter">
      <summary>
        {lang === "hi" ? (
          <>
            <span lang="en">{letter.addressee}</span> के नाम पत्र पढ़ें
          </>
        ) : (
          `Read the letter to ${letter.addressee}`
        )}
      </summary>
      <p className="c-meta">{t(W.letterNote)}</p>
      <div className="c-letter-body" lang={lang}>
        <Cited text={withoutSources(lang === "hi" ? letter.body_hi : letter.body_en)} anchor={anchor} />
      </div>
      <h3 className="c-letter-sources">{t(W.sources)}</h3>
      <ol className="c-citations">
        {letter.citations.map((c, i) => (
          <li key={c.url} id={`${anchor}-${i + 1}`}>
            <p lang="en">{c.claim}</p>
            <a href={c.url} target="_blank" rel="noreferrer" lang="en">
              {c.source}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
