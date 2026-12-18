import { confirmSignIn, signIn, signOut } from "aws-amplify/auth";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button, type Lang, LangToggle, Note, type Pair, useLang } from "../../ui";

export type Gate =
  | { kind: "checking" }
  | { kind: "signedOut"; note?: Pair<string> }
  | { kind: "newPassword" }
  | { kind: "notOperator" }
  | { kind: "operator" };

const W = {
  title: { en: "Sangram control room", hi: "संग्राम कंट्रोल रूम" },
  checking: { en: "Checking whether you are signed in.", hi: "देख रहे हैं कि आप साइन इन हैं या नहीं।" },
  notOperatorH: { en: "This account isn't an operator", hi: "यह खाता ऑपरेटर का नहीं है" },
  notOperator: {
    en: "You are signed in, but this account is not in the operators group, so it can't see reports or cases. If you should have access, ask your administrator to add you, then sign in again.",
    hi: "आप साइन इन हैं, पर यह खाता ऑपरेटर समूह में नहीं है, इसलिए सूचनाएँ और केस नहीं दिखेंगे। अगर आपको पहुँच मिलनी चाहिए, तो अपने एडमिन से जुड़वाएँ और फिर से साइन इन करें।",
  },
  signOut: { en: "Sign out", hi: "साइन आउट" },
  signedOut: { en: "Signed out.", hi: "साइन आउट हो गया।" },
  newH: { en: "Choose your own password", hi: "अपना पासवर्ड चुनें" },
  newLede: {
    en: "Your administrator gave you a temporary password. Set one only you know before you open the console.",
    hi: "एडमिन ने आपको अस्थायी पासवर्ड दिया है। कंसोल खोलने से पहले ऐसा पासवर्ड रखें जो सिर्फ़ आप जानें।",
  },
  newPassword: { en: "New password", hi: "नया पासवर्ड" },
  again: { en: "Type it again", hi: "उसे दोबारा लिखें" },
  differ: {
    en: "The two passwords are different. Type the same one twice.",
    hi: "दोनों पासवर्ड अलग हैं। एक ही पासवर्ड दो बार लिखें।",
  },
  saving: { en: "Saving your password", hi: "पासवर्ड सहेजा जा रहा है" },
  save: { en: "Save password and open the console", hi: "पासवर्ड सहेजें और कंसोल खोलें" },
  cancel: { en: "Cancel", hi: "रद्द करें" },
  lede: {
    en: "Where reports from the street turn into cases for shelter caretakers, volunteers and rescue teams. Sign in with the email your administrator set up for you.",
    hi: "यहाँ सड़क से आई सूचनाएँ रैन बसेरों के केयरटेकर, स्वयंसेवकों और रेस्क्यू टीमों के लिए केस बनती हैं। एडमिन ने जो ईमेल आपके लिए बनाया है, उससे साइन इन करें।",
  },
  email: { en: "Email", hi: "ईमेल" },
  password: { en: "Password", hi: "पासवर्ड" },
  signingIn: { en: "Signing in", hi: "साइन इन हो रहा है" },
  signIn: { en: "Sign in", hi: "साइन इन करें" },
  foot: {
    en: "Operator accounts are created by an administrator. There is no sign-up here.",
    hi: "ऑपरेटर खाते एडमिन बनाते हैं। यहाँ नया खाता नहीं बनता।",
  },
} satisfies Record<string, Pair<string>>;

function signInError(err: unknown, lang: Lang): string {
  const hi = lang === "hi";
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : "";
  switch (name) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return hi
        ? "ईमेल और पासवर्ड मेल नहीं खाते। उन्हें जाँचें, या एडमिन से पासवर्ड बदलवाएँ।"
        : "That email and password don't match. Check them, or ask your administrator to reset your password.";
    case "PasswordResetRequiredException":
      return hi
        ? "एडमिन ने यह पासवर्ड रीसेट किया है। उनसे अस्थायी पासवर्ड लें, फिर उससे साइन इन करें।"
        : "Your administrator has reset this password. Ask them for a temporary one, then sign in with it.";
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return hi
        ? "बहुत बार कोशिश हुई। कुछ मिनट रुकें, फिर साइन इन करें।"
        : "Too many tries. Wait a few minutes, then sign in again.";
    case "InvalidPasswordException": {
      const why = message.replace(/^Password does not conform to policy: /, "");
      return hi ? `यह पासवर्ड नहीं चलेगा। ${why}` : `That password isn't allowed. ${why}`;
    }
    case "NetworkError":
      return hi
        ? "साइन-इन सेवा से संपर्क नहीं हो रहा। कनेक्शन जाँचें, फिर कोशिश करें।"
        : "Can't reach the sign-in service. Check your connection, then try again.";
    default:
      if (message) return hi ? `साइन इन नहीं हुआ: ${message}` : `Sign-in failed: ${message}`;
      return hi ? "साइन इन नहीं हुआ। एक मिनट बाद कोशिश करें।" : "Sign-in failed. Try again in a minute.";
  }
}

function SignInShell({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return (
    <main className="c-gate" aria-label={t(W.title)}>
      <div className="c-gate-col">
        <div className="c-gate-top">
          <h1 className="c-gate-title">{t(W.title)}</h1>
          <LangToggle />
        </div>
        {children}
      </div>
    </main>
  );
}

type Problem = { kind: "error"; err: unknown } | { kind: "differ" } | { kind: "step"; step: string };

export function SignIn({ gate, onGate, afterSignIn }: { gate: Gate; onGate: (g: Gate) => void; afterSignIn: () => Promise<void> }) {
  const { lang, t } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  // Kept as the cause rather than a sentence so switching language rewrites the error too.
  const error =
    problem === null
      ? null
      : problem.kind === "differ"
        ? t(W.differ)
        : problem.kind === "step"
          ? lang === "hi"
            ? `इस खाते को साइन-इन का एक ऐसा चरण चाहिए जो कंसोल अभी नहीं संभालता (${problem.step})। अपने एडमिन से पूछें।`
            : `This account needs a sign-in step the console doesn't handle yet (${problem.step}). Ask your administrator.`
          : signInError(problem.err, lang);

  async function next(step: string) {
    if (step === "DONE") return afterSignIn();
    if (step === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") return onGate({ kind: "newPassword" });
    setProblem({ kind: "step", step: step.toLowerCase().replace(/_/g, " ") });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      const out = await signIn({ username: email.trim(), password });
      await next(out.nextStep.signInStep);
    } catch (err) {
      if (err instanceof Error && err.name === "UserAlreadyAuthenticatedException") await afterSignIn();
      else setProblem({ kind: "error", err });
    } finally {
      setBusy(false);
    }
  }

  async function submitNew(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== repeat) {
      setProblem({ kind: "differ" });
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const out = await confirmSignIn({ challengeResponse: newPassword });
      await next(out.nextStep.signInStep);
    } catch (err) {
      setProblem({ kind: "error", err });
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    await signOut().catch(() => undefined);
    onGate({ kind: "signedOut", note: W.signedOut });
  }

  if (gate.kind === "checking") {
    return (
      <SignInShell>
        <p className="c-gate-lede">{t(W.checking)}</p>
      </SignInShell>
    );
  }

  if (gate.kind === "notOperator") {
    return (
      <SignInShell>
        <h2 className="c-gate-sub">{t(W.notOperatorH)}</h2>
        <p className="c-gate-lede">{t(W.notOperator)}</p>
        <div className="c-gate-actions">
          <Button onClick={leave}>{t(W.signOut)}</Button>
        </div>
      </SignInShell>
    );
  }

  if (gate.kind === "newPassword") {
    return (
      <SignInShell>
        <h2 className="c-gate-sub">{t(W.newH)}</h2>
        <p className="c-gate-lede">{t(W.newLede)}</p>
        <form className="c-form" onSubmit={submitNew}>
          <label className="c-field">
            <span>{t(W.newPassword)}</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <label className="c-field">
            <span>{t(W.again)}</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
          </label>
          {error && (
            <Note tone="danger" live>
              {error}
            </Note>
          )}
          <div className="c-gate-actions">
            <Button variant="primary" type="submit" busy={busy} disabled={busy}>
              {busy ? t(W.saving) : t(W.save)}
            </Button>
            <Button onClick={leave}>{t(W.cancel)}</Button>
          </div>
        </form>
      </SignInShell>
    );
  }

  return (
    <SignInShell>
      <p className="c-gate-lede">{t(W.lede)}</p>
      <form className="c-form" onSubmit={submit}>
        <label className="c-field">
          <span>{t(W.email)}</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="c-field">
          <span>{t(W.password)}</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error ? (
          <Note tone="danger" live>
            {error}
          </Note>
        ) : (
          gate.kind === "signedOut" && gate.note && <Note live>{t(gate.note)}</Note>
        )}
        <div className="c-gate-actions">
          <Button variant="primary" type="submit" busy={busy} disabled={busy}>
            {busy ? t(W.signingIn) : t(W.signIn)}
          </Button>
        </div>
      </form>
      <p className="c-gate-foot">{t(W.foot)}</p>
    </SignInShell>
  );
}
