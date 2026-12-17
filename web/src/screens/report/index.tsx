import { useCallback, useState } from "react";
import { ApiError, type ReportRequest, type ReportResponse } from "../../api/types";
import { Link } from "react-router-dom";
import { Bi, Screen } from "../../ui";
import { send as sendCopy } from "./copy";
import { type Draft, ReportForm, type SendState } from "./ReportForm";
import { Result } from "./Result";
import "./report.css";
import { source } from "./source";
import { type Point, useWhere } from "./where";

function Footer() {
  return (
    <footer className="rp-footer">
      <Link to="/volunteer">
        <Bi text={sendCopy.volunteer} />
      </Link>
    </footer>
  );
}

type Sent = { request: ReportRequest; response: ReportResponse; caseId: string | null };

export default function Report() {
  const [draft, setDraft] = useState<Draft>({ people: 1, flags: [], landmark: "" });
  const [sendState, setSendState] = useState<SendState>({ kind: "idle" });
  const [sent, setSent] = useState<Sent | null>(null);

  const submit = async (point: Point) => {
    const request: ReportRequest = {
      lat: point.lat,
      lon: point.lon,
      people: draft.people,
      flags: draft.flags,
      landmark: draft.landmark.trim() || undefined,
    };
    setSendState({ kind: "sending" });
    try {
      const response = await source.report(request);
      setSent({ request, response, caseId: response.case_id });
    } catch (e) {
      // 4xx means the request itself is wrong and retrying will not help;
      // anything else (offline, 5xx, a gateway page that is not JSON) might.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setSendState({ kind: "rejected", message: e.message });
      } else {
        setSendState({ kind: "failed" });
      }
    }
  };

  const { where, hadFix, locate, pick } = useWhere((point) => {
    if (sendState.kind === "queued") void submit(point);
  });

  const onSend = () => {
    if (where.kind === "found") void submit(where.point);
    else if (where.kind === "locating") setSendState({ kind: "queued" });
    else setSendState({ kind: "needs-point" });
  };

  const shownSendState: SendState =
    sendState.kind === "queued" && where.kind === "failed" ? { kind: "needs-point" } : sendState;

  // Re-sending the same report lands within the same hotspot, so the backend
  // returns no new case while the first one is still hot; keep polling that one.
  const stillThere = useCallback(async () => {
    if (!sent) return;
    const response = await source.report(sent.request);
    setSent({ request: sent.request, response, caseId: response.case_id ?? sent.caseId });
  }, [sent]);

  if (sent) {
    const danger = sent.request.flags?.some((f) => f === "unresponsive" || f === "injured") ?? false;
    return (
      <Screen label="रिपोर्ट भेजी गई / Report sent">
        <Result response={sent.response} caseId={sent.caseId} danger={danger} onStillThere={stillThere} />
        <Footer />
      </Screen>
    );
  }

  return (
    <Screen label="ठंड में बाहर किसी की ख़बर दें / Report someone out in the cold">
      <ReportForm
        draft={draft}
        onDraft={(update) => {
          setDraft(update);
          const stale = shownSendState.kind === "rejected" || shownSendState.kind === "needs-point";
          if (stale) setSendState({ kind: "idle" });
        }}
        where={where}
        hadFix={hadFix}
        onRetryLocation={() => {
          setSendState({ kind: "idle" });
          locate();
        }}
        onPick={(p) => {
          pick(p);
          if (shownSendState.kind === "needs-point") setSendState({ kind: "idle" });
        }}
        sendState={shownSendState}
        onSend={onSend}
      />
      <Footer />
    </Screen>
  );
}
