import { confirmSignIn, signIn, signOut } from "aws-amplify/auth";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button, Note } from "../../ui";

export type Gate =
  | { kind: "checking" }
  | { kind: "signedOut"; note?: string }
  | { kind: "newPassword" }
  | { kind: "notOperator" }
  | { kind: "operator" };

function signInError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  switch (name) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return "That email and password don't match. Check them, or ask your administrator to reset your password.";
    case "PasswordResetRequiredException":
      return "Your administrator has reset this password. Ask them for a temporary one, then sign in with it.";
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return "Too many tries. Wait a few minutes, then sign in again.";
    case "InvalidPasswordException":
      return `That password isn't allowed. ${err instanceof Error ? err.message.replace(/^Password does not conform to policy: /, "") : ""}`;
    case "NetworkError":
      return "Can't reach the sign-in service. Check your connection, then try again.";
    default:
      return err instanceof Error && err.message
        ? `Sign-in failed: ${err.message}`
        : "Sign-in failed. Try again in a minute.";
  }
}

function SignInShell({ children }: { children: ReactNode }) {
  return (
    <main className="c-gate" aria-label="Sign in to the Sangram control room">
      <div className="c-gate-col">
        <h1 className="c-gate-title">Sangram control room</h1>
        {children}
      </div>
    </main>
  );
}

export function SignIn({ gate, onGate, afterSignIn }: { gate: Gate; onGate: (g: Gate) => void; afterSignIn: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function next(step: string) {
    if (step === "DONE") return afterSignIn();
    if (step === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") return onGate({ kind: "newPassword" });
    setError(
      `This account needs a sign-in step the console doesn't handle yet (${step.toLowerCase().replace(/_/g, " ")}). Ask your administrator.`,
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const out = await signIn({ username: email.trim(), password });
      await next(out.nextStep.signInStep);
    } catch (err) {
      if (err instanceof Error && err.name === "UserAlreadyAuthenticatedException") await afterSignIn();
      else setError(signInError(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitNew(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== repeat) {
      setError("The two passwords are different. Type the same one twice.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const out = await confirmSignIn({ challengeResponse: newPassword });
      await next(out.nextStep.signInStep);
    } catch (err) {
      setError(signInError(err));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    await signOut().catch(() => undefined);
    onGate({ kind: "signedOut", note: "Signed out." });
  }

  if (gate.kind === "checking") {
    return (
      <SignInShell>
        <p className="c-gate-lede">Checking whether you are signed in.</p>
      </SignInShell>
    );
  }

  if (gate.kind === "notOperator") {
    return (
      <SignInShell>
        <h2 className="c-gate-sub">This account isn't an operator</h2>
        <p className="c-gate-lede">
          You are signed in, but this account is not in the operators group, so it can't see reports or cases. If you
          should have access, ask your administrator to add you, then sign in again.
        </p>
        <div className="c-gate-actions">
          <Button onClick={leave}>Sign out</Button>
        </div>
      </SignInShell>
    );
  }

  if (gate.kind === "newPassword") {
    return (
      <SignInShell>
        <h2 className="c-gate-sub">Choose your own password</h2>
        <p className="c-gate-lede">
          Your administrator gave you a temporary password. Set one only you know before you open the console.
        </p>
        <form className="c-form" onSubmit={submitNew}>
          <label className="c-field">
            <span>New password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <label className="c-field">
            <span>Type it again</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
          </label>
          {error && <Note tone="danger" live>{error}</Note>}
          <div className="c-gate-actions">
            <Button variant="primary" type="submit" busy={busy} disabled={busy}>
              {busy ? "Saving your password" : "Save password and open the console"}
            </Button>
            <Button onClick={leave}>Cancel</Button>
          </div>
        </form>
      </SignInShell>
    );
  }

  return (
    <SignInShell>
      <p className="c-gate-lede">
        Where reports from the street turn into cases for shelter caretakers, volunteers and rescue teams. Sign in with
        the email your administrator set up for you.
      </p>
      <form className="c-form" onSubmit={submit}>
        <label className="c-field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="c-field">
          <span>Password</span>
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
          gate.kind === "signedOut" && gate.note && <Note live>{gate.note}</Note>
        )}
        <div className="c-gate-actions">
          <Button variant="primary" type="submit" busy={busy} disabled={busy}>
            {busy ? "Signing in" : "Sign in"}
          </Button>
        </div>
      </form>
      <p className="c-gate-foot">
        Operator accounts are created by an administrator. There is no sign-up here.
      </p>
    </SignInShell>
  );
}
