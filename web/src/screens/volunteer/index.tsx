import { useEffect, useState } from "react";
import type { VolunteerProfile } from "../../api/types";
import { Bi, Button, Note, Screen } from "../../ui";
import { Confirm, Forgot, Reset, SignIn, SignUp } from "./Account";
import { type Backend, type CodeDestination, cognitoBackend } from "./backend";
import { Status, TextLink, Title } from "./bits";
import { apiProblem, t } from "./copy";
import { ProfileForm } from "./ProfileForm";
import { ProfileView } from "./ProfileView";
import type { Text } from "./profile";
import "./volunteer.css";

// import.meta.env.DEV is replaced with false in production builds, so the fixtures are never bundled there.
const DEMO = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");
const loadBackend: () => Promise<Backend> = DEMO
  ? () => import("./fixtures").then((m) => m.demoBackend)
  : () => Promise.resolve(cognitoBackend);

type View =
  | { name: "checking" }
  | { name: "intro" }
  | { name: "signup" }
  | { name: "confirm"; email: string; phone: string | null; deliveryFailed: boolean }
  | { name: "signin"; email?: string; notice?: Text }
  | { name: "forgot"; email?: string }
  | { name: "reset"; email: string; destination: CodeDestination }
  | { name: "loading" }
  | { name: "load-failed"; problem: Text; signInAgain: boolean }
  | { name: "form"; existing: VolunteerProfile | null; notice?: Text }
  | { name: "profile"; profile: VolunteerProfile; notice?: Text };

const SIGNED_IN: View["name"][] = ["loading", "load-failed", "form", "profile"];

export default function Volunteer() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [view, setView] = useState<View>({ name: "checking" });
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function loadProfile(b: Backend) {
    setView({ name: "loading" });
    try {
      const profile = await b.myProfile();
      setView(profile ? { name: "profile", profile } : { name: "form", existing: null });
    } catch (e) {
      const p = apiProblem(e);
      setView({ name: "load-failed", problem: p.text, signInAgain: !!p.signInAgain });
    }
  }

  useEffect(() => {
    let live = true;
    void (async () => {
      const b = await loadBackend();
      const user = await b.currentUser();
      if (!live) return;
      setBackend(b);
      if (user) await loadProfile(b);
      else setView({ name: "intro" });
    })();
    return () => {
      live = false;
    };
  }, []);

  async function signOut() {
    if (!backend) return;
    setSigningOut(true);
    setSignOutFailed(false);
    try {
      await backend.signOut();
      setView({ name: "signin", notice: t.signIn.signedOut });
    } catch {
      setSignOutFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  const signedIn = SIGNED_IN.includes(view.name);

  return (
    <Screen label="Sangram volunteers">
      <div className="vol">
        {DEMO && (
          <details className="vol-demo">
            <summary>
              <Bi text={t.demo} />
            </summary>
            <p lang="en" className="vol-demo-hint">
              Sign in as approved@demo.test, pending@demo.test or new@demo.test with winter-night-1. Code 123456 (000000
              expires). A phone ending 0000 fails SMS delivery; organisation name server-400 or server-500 makes the
              save fail.
            </p>
          </details>
        )}
        {backend ? <Body backend={backend} view={view} setView={setView} loadProfile={loadProfile} /> : <Checking />}
        {backend && signedIn && (
          <footer className="vol-footer">
            {signOutFailed && (
              <Note tone="danger">
                <Bi text={{ hi: "साइन आउट नहीं हो पाया। फिर कोशिश करें।", en: "Signing out did not work. Try again." }} />
              </Note>
            )}
            <Button block onClick={signOut} disabled={signingOut} busy={signingOut}>
              <Bi text={signingOut ? t.signingOut : t.signOut} />
            </Button>
          </footer>
        )}
      </div>
    </Screen>
  );
}

function Checking() {
  return (
    <div className="vol-stack">
      <Status text={t.checking} />
    </div>
  );
}

function Body({
  backend,
  view,
  setView,
  loadProfile,
}: {
  backend: Backend;
  view: View;
  setView: (v: View) => void;
  loadProfile: (b: Backend) => Promise<void>;
}) {
  const afterSignIn = () => void loadProfile(backend);
  const toSignIn = () => setView({ name: "signin" });

  switch (view.name) {
    case "checking":
      return <Checking />;
    case "intro":
      return <Intro onCreate={() => setView({ name: "signup" })} onSignIn={toSignIn} />;
    case "signup":
      return (
        <SignUp
          backend={backend}
          onConfirm={(email, phone, deliveryFailed) => setView({ name: "confirm", email, phone, deliveryFailed })}
          onSignIn={(email) => setView({ name: "signin", email })}
        />
      );
    case "confirm":
      return (
        <Confirm
          key={view.email}
          backend={backend}
          email={view.email}
          phone={view.phone}
          deliveryFailed={view.deliveryFailed}
          onSignedIn={afterSignIn}
          onSignIn={(email, notice) => setView({ name: "signin", email, notice })}
        />
      );
    case "signin":
      return (
        <SignIn
          backend={backend}
          initialEmail={view.email}
          notice={view.notice}
          onSignedIn={afterSignIn}
          onConfirm={(email) => setView({ name: "confirm", email, phone: null, deliveryFailed: false })}
          onForgot={(email) => setView({ name: "forgot", email })}
          onSignUp={() => setView({ name: "signup" })}
        />
      );
    case "forgot":
      return (
        <Forgot
          backend={backend}
          initialEmail={view.email}
          onSent={(email, destination) => setView({ name: "reset", email, destination })}
          onBack={(email) => setView({ name: "signin", email })}
        />
      );
    case "reset":
      return (
        <Reset
          backend={backend}
          email={view.email}
          destination={view.destination}
          onSignedIn={afterSignIn}
          onBack={() => setView({ name: "forgot", email: view.email })}
        />
      );
    case "loading":
      return (
        <div className="vol-stack">
          <Status text={t.loadingProfile} />
        </div>
      );
    case "load-failed":
      return (
        <div className="vol-stack">
          <Title text={{ hi: "प्रोफ़ाइल नहीं खुल पाई", en: "Your profile did not load" }} />
          <div role="alert">
            <Note tone="danger">
              <Bi text={view.problem} />
            </Note>
          </div>
          <div className="vol-actions">
            {view.signInAgain ? (
              <Button variant="primary" block onClick={toSignIn}>
                <Bi text={{ hi: "फिर से साइन इन करें", en: "Sign in again" }} />
              </Button>
            ) : (
              <Button variant="primary" block onClick={afterSignIn}>
                <Bi text={t.tryAgain} />
              </Button>
            )}
          </div>
        </div>
      );
    case "form":
      return (
        <ProfileForm
          key={view.existing?.updated_at ?? "new"}
          existing={view.existing}
          notice={view.notice}
          save={(p) => backend.saveProfile(p)}
          onSaved={(profile) =>
            setView({ name: "profile", profile, notice: view.existing ? t.view.changesSaved : t.view.sentForApproval })
          }
          onCancel={view.existing ? () => setView({ name: "profile", profile: view.existing! }) : undefined}
          onSignIn={toSignIn}
        />
      );
    case "profile":
      return (
        <ProfileView
          profile={view.profile}
          notice={view.notice}
          remove={() => backend.deleteProfile()}
          onEdit={() => setView({ name: "form", existing: view.profile })}
          onDeleted={() => setView({ name: "form", existing: null, notice: t.form.deleted })}
          onSignIn={toSignIn}
        />
      );
  }
}

function Intro({ onCreate, onSignIn }: { onCreate: () => void; onSignIn: () => void }) {
  return (
    <div className="vol-stack vol-intro">
      <Title text={t.intro.title} />
      <p className="vol-lead">
        <Bi text={t.intro.lead} />
      </p>
      <p>
        <Bi text={t.intro.doing} />
      </p>
      <section className="vol-approval" aria-labelledby="vol-approval-title">
        <h2 id="vol-approval-title">
          <Bi text={t.intro.approvalTitle} />
        </h2>
        <p>
          <Bi text={t.intro.approval} />
        </p>
        <p>
          <Bi text={t.intro.why} />
        </p>
      </section>
      <section aria-labelledby="vol-steps-title">
        <h2 id="vol-steps-title">
          <Bi text={t.intro.stepsTitle} />
        </h2>
        <ol className="vol-steps">
          {t.intro.steps.map((s) => (
            <li key={s.en}>
              <Bi text={s} />
            </li>
          ))}
        </ol>
      </section>
      <div className="vol-actions">
        <Button variant="primary" block onClick={onCreate}>
          <Bi text={t.intro.create} />
        </Button>
        <TextLink text={t.intro.haveAccount} onClick={onSignIn} />
      </div>
    </div>
  );
}
