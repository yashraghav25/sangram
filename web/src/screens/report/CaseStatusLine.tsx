import { useEffect, useState } from "react";
import { ApiError, type CaseStatusView } from "../../api/types";
import { Bi, Button, Note } from "../../ui";
import { status as copy, statusText } from "./copy";
import { source } from "./source";

function useCaseStatus(caseId: string | null) {
  const [view, setView] = useState<CaseStatusView | null>(null);
  const [failing, setFailing] = useState(false);

  useEffect(() => {
    if (!caseId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const v = await source.caseStatus(caseId);
          if (stopped) return;
          setView(v);
          setFailing(false);
          if (v.status === "closed") return;
        } catch (e) {
          if (stopped) return;
          // The workflow writes the case a moment after the report is accepted, so a
          // first 404 means "not started yet", not a failure; poll again sooner.
          if (e instanceof ApiError && e.status === 404) {
            timer = setTimeout(tick, 3000);
            return;
          }
          setFailing(true);
        }
      }
      timer = setTimeout(tick, source.pollMs);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [caseId]);

  return { view, failing };
}

type Recheck = "idle" | "sending" | "sent" | "failed";

export function CaseStatusLine({ caseId, onStillThere }: { caseId: string | null; onStillThere: () => Promise<void> }) {
  const { view, failing } = useCaseStatus(caseId);
  const [recheck, setRecheck] = useState<Recheck>("idle");

  if (!caseId) {
    return (
      <Note live>
        <span className="rp-status" data-state="joined">
          <Bi text={copy.joined} />
        </span>
      </Note>
    );
  }

  const state = view?.status ?? "open";
  const text = statusText(state, view?.current_tier ?? null, view?.outcome ?? null);
  const askRecheck = view?.recheck_due && state === "open" && recheck !== "sent";

  const stillThere = async () => {
    setRecheck("sending");
    try {
      await onStillThere();
      setRecheck("sent");
    } catch {
      setRecheck("failed");
    }
  };

  return (
    <div className="rp-stack">
      <Note live tone={state === "closed" ? "success" : undefined}>
        <span className="rp-status" data-state={state}>
          <Bi text={text} />
        </span>
      </Note>
      {failing && (
        <Note>
          <Bi text={copy.pollFailed} />
        </Note>
      )}
      {askRecheck && (
        <div className="rp-recheck">
          <Bi as="h2" text={copy.recheck} className="rp-label" />
          <Button block onClick={stillThere} busy={recheck === "sending"} disabled={recheck === "sending"}>
            <Bi text={recheck === "sending" ? copy.resending : copy.stillThere} />
          </Button>
          {recheck === "failed" && (
            <Note tone="danger" live>
              <Bi text={copy.resendFailed} />
            </Note>
          )}
        </div>
      )}
      {recheck === "sent" && (
        <Note live>
          <Bi text={copy.resent} />
        </Note>
      )}
    </div>
  );
}
