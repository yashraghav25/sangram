import { useState } from "react";

export function useTask<P>(toProblem: (e: unknown) => P) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<P | null>(null);

  async function run(work: () => Promise<void>, onError?: (e: unknown) => boolean) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (e) {
      if (!onError?.(e)) setProblem(toProblem(e));
    } finally {
      setBusy(false);
    }
  }

  return { busy, problem, setProblem, run };
}

export function focusFirstError(form: HTMLFormElement | null) {
  setTimeout(() => {
    const first = form?.querySelector<HTMLElement>(".vol-error");
    if (!first) return;
    const field = first.id ? form?.querySelector<HTMLElement>(`[aria-describedby~="${first.id}"]`) : null;
    (field ?? first).focus({ preventScroll: true });
    first.scrollIntoView({ block: "center" });
  }, 0);
}
