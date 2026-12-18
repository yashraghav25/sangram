import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Bi, Button, Note, useLang } from "../../ui";
import { type ApiProblem, t } from "./copy";
import type { Text } from "./profile";

export function Title({ text }: { text: Text }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Each step replaces the whole view, so move focus to its heading for screen readers.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className="vol-title">
      <Bi text={text} />
    </h1>
  );
}

type Aria = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: Text;
  hint?: Text;
  error?: Text | null;
  children: (aria: Aria) => ReactNode;
}) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ");
  return (
    <div className="vol-field">
      <label htmlFor={id} className="vol-label">
        <Bi text={label} />
      </label>
      {hint && (
        <p id={`${id}-hint`} className="vol-hint">
          <Bi text={hint} />
        </p>
      )}
      {children({ id, "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={`${id}-err`} className="vol-error" tabIndex={-1}>
          <Bi text={error} />
        </p>
      )}
    </div>
  );
}

export function Problem({ text }: { text: Text | null }) {
  if (!text) return null;
  return (
    <div role="alert">
      <Note tone="danger">
        <Bi text={text} />
      </Note>
    </div>
  );
}

export function ApiProblemNote({ problem, onSignIn }: { problem: ApiProblem | null; onSignIn?: () => void }) {
  if (!problem) return null;
  return (
    <div role="alert" className="vol-stack-2">
      <Note tone="danger">
        <Bi text={problem.text} />
      </Note>
      {problem.serverMessage && (
        <p lang="en" className="vol-server">
          {problem.serverMessage}
        </p>
      )}
      {problem.signInAgain && onSignIn && (
        <Button onClick={onSignIn}>
          <Bi text={t.signInAgain} />
        </Button>
      )}
    </div>
  );
}

export function Status({ text, tone }: { text: Text; tone?: "success" }) {
  return (
    <Note tone={tone} live>
      <Bi text={text} />
    </Note>
  );
}

export function Action({
  label,
  busyLabel,
  busy,
  variant = "secondary",
  type = "button",
  onClick,
  disabled,
}: {
  label: Text;
  busyLabel: Text;
  busy: boolean;
  variant?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <Button variant={variant} block type={type} busy={busy} disabled={busy || disabled} onClick={onClick}>
      <Bi text={busy ? busyLabel : label} />
    </Button>
  );
}

export function TextLink({ text, onClick }: { text: Text; onClick: () => void }) {
  return (
    <button type="button" className="vol-link" onClick={onClick}>
      <Bi text={text} />
    </button>
  );
}

export function PasswordInput({
  aria,
  value,
  onChange,
  autoComplete,
}: {
  aria: Aria;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  const [shown, setShown] = useState(false);
  const { lang } = useLang();
  return (
    <div className="vol-password">
      <input
        {...aria}
        className="vol-input"
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="vol-reveal"
        aria-label={t.field.showPassword[lang]}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        {(shown ? t.field.hide : t.field.show)[lang]}
      </button>
    </div>
  );
}
