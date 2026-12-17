import { useCallback, useEffect, useRef, useState } from "react";
import { type LocateFailure, source } from "./source";

export type Point = { lat: number; lon: number };

export type Where =
  | { kind: "locating" }
  | { kind: "found"; point: Point; accuracy: number | null; picked: boolean }
  | { kind: "failed"; reason: LocateFailure };

export function useWhere(onFix: (p: Point) => void) {
  const [where, setWhere] = useState<Where>({ kind: "locating" });
  const [hadFix, setHadFix] = useState(false);
  // A slow fix must not overwrite a spot the person has since picked on the map.
  const attempt = useRef(0);
  const latestOnFix = useRef(onFix);
  useEffect(() => {
    latestOnFix.current = onFix;
  });

  const start = useCallback(() => {
    const n = ++attempt.current;
    source.locate().then(
      ({ lat, lon, accuracy }) => {
        if (n !== attempt.current) return;
        setWhere({ kind: "found", point: { lat, lon }, accuracy, picked: false });
        setHadFix(true);
        latestOnFix.current({ lat, lon });
      },
      (reason: unknown) => {
        if (n !== attempt.current) return;
        setWhere({ kind: "failed", reason: reason === "denied" || reason === "unsupported" ? reason : "unavailable" });
      },
    );
  }, []);

  const locate = useCallback(() => {
    setWhere({ kind: "locating" });
    start();
  }, [start]);

  const pick = useCallback((point: Point) => {
    attempt.current += 1;
    setWhere({ kind: "found", point, accuracy: null, picked: true });
  }, []);

  useEffect(start, [start]);

  return { where, hadFix, locate, pick };
}
