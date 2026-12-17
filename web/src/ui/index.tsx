import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import "./ui.css";

export type Lang = "hi" | "en";
export type Pair = { hi: ReactNode; en: ReactNode };

export function Bi({
  text,
  lead = "hi",
  as: Tag = "span",
  className,
}: {
  text: Pair;
  lead?: Lang;
  as?: "span" | "p" | "h1" | "h2" | "h3" | "div";
  className?: string;
}) {
  const second: Lang = lead === "hi" ? "en" : "hi";
  return (
    <Tag className={["bi", className].filter(Boolean).join(" ")}>
      <span lang={lead}>{text[lead]}</span>
      <span lang={second} className="bi-second">
        {text[second]}
      </span>
    </Tag>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  block?: boolean;
  busy?: boolean;
};

export function Button({ variant = "secondary", block, busy, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-busy={busy || undefined}
      data-block={block || undefined}
      className={["btn", `btn-${variant}`, className].filter(Boolean).join(" ")}
    >
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "secondary",
  block,
  className,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: "primary" | "secondary" | "danger"; block?: boolean }) {
  return (
    <a
      {...rest}
      data-block={block || undefined}
      className={["btn", `btn-${variant}`, className].filter(Boolean).join(" ")}
    >
      {children}
    </a>
  );
}

export function Chip({
  pressed,
  onToggle,
  tone,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  tone?: "danger";
  children: ReactNode;
}) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} data-tone={tone} onClick={onToggle}>
      {children}
    </button>
  );
}

export function Screen({ wide, children, label }: { wide?: boolean; children: ReactNode; label?: string }) {
  return (
    <main className="screen" data-wide={wide || undefined} aria-label={label}>
      {children}
    </main>
  );
}

export function Note({ tone, children, live }: { tone?: "danger" | "success"; children: ReactNode; live?: boolean }) {
  return (
    <div className="note" data-tone={tone} role={live ? "status" : undefined} aria-live={live ? "polite" : undefined}>
      {children}
    </div>
  );
}
