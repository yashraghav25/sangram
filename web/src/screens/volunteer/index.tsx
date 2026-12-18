import { useEffect, useState } from "react";
import type { VolunteerProfile } from "../../api/types";
import { Bi, Button, LangToggle, Note, Screen, useLang } from "../../ui";
import { Confirm, Forgot, Reset, SignIn, SignUp } from "./Account";
import { type Backend, type CodeDestination, cognitoBackend } from "./backend";
import { Status, Title } from "./bits";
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
  const [account, setAccount] = useState<string | null>(null);
  const { lang } = useLang();

  async function loadProfile(b: Backend) {
    setView({ name: "loading" });
    try {
      const [user, profile] = await Promise.all([b.currentUser(), b.myProfile()]);
      setAccount(user);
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
    <Screen label={t.screen[lang]}>
      <div className="vol">
        <header className="vol-top">
          <p className="vol-brand">
            <span lang="en">Sangram</span> <Bi text={t.role} />
          </p>
          <LangToggle />
        </header>
        {DEMO && (
          <details className="vol-demo">
            <summary>
              <Bi text={t.demo} />
            </summary>
            <p lang="en" className="vol-demo-hint">
              Password winter-night-1 for on@, pending@, off@, blocked@ and new@demo.test (email alerts on, waiting for
              confirmation, off, offers stopped, no profile yet). off@ has an unverified email, so turning email alerts
              on fails. Code 123456 (000000 expires); a phone ending 0000 fails SMS delivery; organisation name
              server-400 or server-500 makes the save fail.
            </p>
          </details>
        )}
        {backend ? (
          <Body backend={backend} account={account} view={view} setView={setView} loadProfile={loadProfile} />
        ) : (
          <Checking />
        )}
        {backend && signedIn && (
          <footer className="vol-footer">
            {signOutFailed && (
              <Note tone="danger">
                <Bi text={t.signOutFailed} />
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
  account,
  view,
  setView,
  loadProfile,
}: {
  backend: Backend;
  account: string | null;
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
          <Title text={t.loadFailed} />
          <div role="alert">
            <Note tone="danger">
              <Bi text={view.problem} />
            </Note>
          </div>
          <div className="vol-actions">
            {view.signInAgain ? (
              <Button variant="primary" block onClick={toSignIn}>
                <Bi text={t.signInAgain} />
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
          account={account}
          notice={view.notice}
          save={(p) => backend.saveProfile(p)}
          onSaved={(profile) =>
            setView({ name: "profile", profile, notice: view.existing ? t.view.changesSaved : t.view.created })
          }
          onCancel={view.existing ? () => setView({ name: "profile", profile: view.existing! }) : undefined}
          onSignIn={toSignIn}
        />
      );
    case "profile":
      return (
        <ProfileView
          profile={view.profile}
          account={account}
          notice={view.notice}
          onRefresh={afterSignIn}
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
    <div className="vol-intro">
      <Title text={t.intro.title} />
      <p className="vol-lead">
        <Bi text={t.intro.body} />
      </p>
      <p className="vol-rule">
        <Bi text={t.intro.safety} />
      </p>
      <div className="vol-actions vol-bottom">
        <Button variant="primary" block onClick={onCreate}>
          <Bi text={t.intro.create} />
        </Button>
        <Button block onClick={onSignIn}>
          <Bi text={t.intro.signIn} />
        </Button>
      </div>
    </div>
  );
}
