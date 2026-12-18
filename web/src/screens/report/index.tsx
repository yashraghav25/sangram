import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, type ReportRequest, type ReportResponse } from "../../api/types";
import { Bi, LangToggle, Screen, useLang } from "../../ui";
import { DANGER, page } from "./copy";
import type { Photo } from "./photo";
import { type Draft, ReportForm, type SendState } from "./ReportForm";
import { type PhotoOutcome, Result } from "./Result";
import "./report.css";
import { source } from "./source";
import { type Point, useWhere } from "./where";

// Past this the report goes without the photo: someone may be freezing, and a
// slow upload on a weak connection must not hold up the location.
const UPLOAD_TIMEOUT_MS = 20_000;
const PREPARE_TIMEOUT_MS = 5_000;

function TopBar() {
  return (
    <header className="rp-top">
      <Bi text={page.brand} className="rp-brand" />
      <Link to="/volunteer" className="rp-top-link">
        <Bi text={page.volunteer} />
      </Link>
      <LangToggle />
    </header>
  );
}

function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(new DOMException("Photo timed out", "TimeoutError")), ms);
  const timedOut = new Promise<never>((_, reject) =>
    abort.signal.addEventListener("abort", () => reject(abort.signal.reason)),
  );
  return Promise.race([work(abort.signal), timedOut]).finally(() => clearTimeout(timer));
}

function isClientError(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status >= 400 && e.status < 500;
}

type Sent = { request: ReportRequest; response: ReportResponse; caseId: string | null; photo: PhotoOutcome };

export default function Report() {
  const { t } = useLang();
  const [draft, setDraft] = useState<Draft>({ people: 1, flags: [], landmark: "", photo: null });
  const [sendState, setSendState] = useState<SendState>({ kind: "idle" });
  const [sent, setSent] = useState<Sent | null>(null);
  // A retry after a failed send reuses the photo already uploaded for it.
  const uploaded = useRef<{ photo: Photo; id: string } | null>(null);
  const preparing = useRef<Promise<Photo | null> | null>(null);

  const photoUrl = draft.photo?.url;
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  const submit = async (point: Point) => {
    const request: ReportRequest = {
      lat: point.lat,
      lon: point.lon,
      people: draft.people,
      flags: draft.flags,
      landmark: draft.landmark.trim() || undefined,
    };
    let photo = draft.photo;
    let photoId: string | undefined;
    let photoOutcome: PhotoOutcome = "none";
    const pending = photo ? null : preparing.current;
    if (photo || pending) setSendState({ kind: "sending", step: "photo" });
    if (pending) photo = await withTimeout(() => pending, PREPARE_TIMEOUT_MS).catch(() => null);
    if (photo && uploaded.current?.photo === photo) {
      photoId = uploaded.current.id;
    } else if (photo) {
      try {
        const sending = photo;
        photoId = await withTimeout((signal) => source.photo(sending.blob, signal), UPLOAD_TIMEOUT_MS);
        uploaded.current = { photo, id: photoId };
      } catch {
        photoOutcome = "failed";
      }
    } else if (pending) {
      photoOutcome = "failed";
    }
    setSendState({ kind: "sending", step: "report" });
    try {
      let response: ReportResponse;
      try {
        response = await source.report(photoId ? { ...request, photo_id: photoId } : request);
        if (photoId) photoOutcome = "sent";
      } catch (e) {
        // A photo the backend will not take (expired, still processing) must
        // not cost the report itself, so try once more without it.
        if (!photoId || !isClientError(e)) throw e;
        response = await source.report(request);
        photoOutcome = "failed";
      }
      setSent({ request, response, caseId: response.case_id, photo: photoOutcome });
    } catch (e) {
      // 4xx means the request itself is wrong and retrying will not help;
      // anything else (offline, 5xx, a gateway page that is not JSON) might.
      if (isClientError(e)) {
        setSendState({ kind: "rejected", message: e.message });
      } else {
        setSendState({ kind: "failed" });
      }
    }
  };

  const { where, locate, pick } = useWhere((point) => {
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
    setSent({ ...sent, response, caseId: response.case_id ?? sent.caseId });
  }, [sent]);

  if (sent) {
    const danger = sent.request.flags?.some((f) => DANGER.includes(f)) ?? false;
    return (
      <Screen label={t(page.sent)}>
        <div className="rp-page">
          <TopBar />
          <Result
            response={sent.response}
            caseId={sent.caseId}
            danger={danger}
            photo={sent.photo}
            onStillThere={stillThere}
          />
        </div>
      </Screen>
    );
  }

  return (
    <Screen label={t(page.report)}>
      <div className="rp-page">
        <TopBar />
        <ReportForm
          draft={draft}
          onDraft={(update) => {
            setDraft(update);
            const stale = shownSendState.kind === "rejected" || shownSendState.kind === "needs-point";
            if (stale) setSendState({ kind: "idle" });
          }}
          where={where}
          onRetryLocation={() => {
            setSendState({ kind: "idle" });
            locate();
          }}
          onPhotoPreparing={(pending) => {
            preparing.current = pending;
            void pending.then(() => {
              if (preparing.current === pending) preparing.current = null;
            });
          }}
          onPick={(p) => {
            pick(p);
            if (shownSendState.kind === "needs-point") setSendState({ kind: "idle" });
          }}
          sendState={shownSendState}
          onSend={onSend}
        />
      </div>
    </Screen>
  );
}
