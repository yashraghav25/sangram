import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import type { CaseSummary, GapLetter, OutboxMessage } from "../../api/types";
import { Bi } from "../../ui";
import { KIND_WORDS, caseStatus, clock, day, tierOne } from "./words";

type Group = { caseId: string; latest: number; messages: OutboxMessage[] };

function responderUrl(m: OutboxMessage) {
  if (!m.claim) return null;
  return `${window.location.origin}/case/${encodeURIComponent(m.case_id)}#r=${encodeURIComponent(m.claim.responder_id)}&c=${m.claim.code}`;
}

export function OutboxView({ outbox, cases }: { outbox: OutboxMessage[]; cases: CaseSummary[] }) {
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

  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [hash, groups.length]);

  return (
    <main className="c-page" aria-label="Outbox">
      <div className="c-page-intro">
        <h1 className="c-page-h">Outbox</h1>
        <p className="c-lede">
          Every message the responder chain would have sent, newest first. Nothing here is sent automatically: call or
          forward each one yourself. A responder opens their link to see the case and take it.
        </p>
      </div>
      {groups.length === 0 ? (
        <p className="c-empty">
          The outbox is empty. When a report opens a case, each offer to a caretaker, volunteer or rescue team appears
          here for you to pass on.
        </p>
      ) : (
        <div className="c-outbox">
          <nav className="c-outbox-index" aria-label="Cases in the outbox">
            <ul>
              {groups.map((g) => (
                <li key={g.caseId}>
                  <a href={`#case-${g.caseId}`} aria-current={hash === `#case-${g.caseId}` ? "location" : undefined}>
                    {caseById.get(g.caseId)?.landmark || g.caseId}
                    <span className="c-outbox-index-n">
                      {g.messages.length} {g.messages.length === 1 ? "message" : "messages"}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="c-outbox-groups">
            {groups.map((g) => {
              const c = caseById.get(g.caseId);
              return (
                <section key={g.caseId} id={`case-${g.caseId}`} className="c-group" aria-labelledby={`h-${g.caseId}`}>
                  <h2 className="c-group-h" id={`h-${g.caseId}`}>
                    {c?.landmark || "Case without a landmark"}
                  </h2>
                  <p className="c-meta">
                    {c ? `${caseStatus(c)}. ` : ""}Case {g.caseId}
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
  const url = responderUrl(m);
  return (
    <li className="c-message">
      <div className="c-message-head">
        <p className="c-message-to">
          <span className="c-message-name">{m.to.name}</span>
          <span className="c-meta">
            {tierOne(m.to.tier)}
            {m.to.phone ? `, ${m.to.phone}` : ""}
          </span>
        </p>
        <p className="c-message-when">
          {KIND_WORDS[m.kind]}, {clock(m.created_at)} {day(m.created_at)}
        </p>
        <span className="c-sendstate" data-state={m.status}>
          {m.status === "not_sent" ? "Not sent" : "Queued for SMS, not sent yet"}
        </span>
      </div>
      {m.letter ? (
        <p className="c-message-text">{m.letter.subject}</p>
      ) : (
        <Bi lead="en" as="div" className="c-message-text" text={{ en: m.en, hi: m.hi }} />
      )}
      {url && <CopyLink url={url} who={m.to.name} />}
      {m.letter && <Letter letter={m.letter} />}
    </li>
  );
}

function CopyLink({ url, who }: { url: string; who: string }) {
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
    const t = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(t);
  }, [state]);
  return (
    <div className="c-link">
      <label className="c-link-label" htmlFor={id}>
        Link for {who} to open the case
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
          {state === "copied" ? "Copied" : "Copy link"}
        </button>
      </div>
      <span className="c-link-note" role="status">
        {state === "failed" ? "The browser blocked copying. The link is selected: press Ctrl+C." : ""}
      </span>
    </div>
  );
}

// Letters carry their own "Sources" block as plain text; the citations are
// shown as a linked list instead, so the duplicate block is cut.
function withoutSources(body: string) {
  return body.split(/\n(?:Sources|स्रोत)\n/)[0].trimEnd();
}

function Cited({ text, anchor }: { text: string; anchor: string }) {
  const parts = text.split(/(\[\d+\])/);
  return (
    <>
      {parts.map((p, i) => {
        const n = p.match(/^\[(\d+)\]$/)?.[1];
        return n ? (
          <a key={i} className="c-cite" href={`#${anchor}-${n}`} aria-label={`source ${n}`}>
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
  const anchor = `cite${useId().replace(/\W/g, "")}`;
  return (
    <details className="c-letter">
      <summary>Read the letter to {letter.addressee}</summary>
      <p className="c-meta">
        The reporter signs and sends this themselves. Sangram never sends it. Every claim in it is backed by a source
        below.
      </p>
      <div className="c-letter-body">
        <Cited text={withoutSources(letter.body_en)} anchor={anchor} />
      </div>
      <div className="c-letter-body" lang="hi">
        <Cited text={withoutSources(letter.body_hi)} anchor={anchor} />
      </div>
      <h3 className="c-letter-sources">Sources</h3>
      <ol className="c-citations">
        {letter.citations.map((c, i) => (
          <li key={c.url} id={`${anchor}-${i + 1}`}>
            <p>{c.claim}</p>
            <a href={c.url} target="_blank" rel="noreferrer">
              {c.source}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
