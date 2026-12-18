import { type FormEvent, useState } from "react";
import { Bi } from "../../ui";
import type { Backend, CodeDestination } from "./backend";
import { Action, Field, PasswordInput, Problem, Status, TextLink, Title } from "./bits";
import { authProblem, t } from "./copy";
import { focusFirstError, useTask } from "./hooks";
import { emailOk, indianMobile, passwordOk, showPhone, type Text } from "./profile";

const errName = (e: unknown) => (e instanceof Error ? e.name : "");

function EmailInput({ aria, value, onChange }: { aria: object; value: string; onChange: (v: string) => void }) {
  return (
    <input
      {...aria}
      className="vol-input"
      type="email"
      inputMode="email"
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function CodeInput({ aria, value, onChange }: { aria: object; value: string; onChange: (v: string) => void }) {
  return (
    <input
      {...aria}
      className="vol-input vol-code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
  );
}

export function SignUp({
  backend,
  onConfirm,
  onSignIn,
}: {
  backend: Backend;
  onConfirm: (email: string, phone: string, deliveryFailed: boolean) => void;
  onSignIn: (email?: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [checked, setChecked] = useState(false);
  const task = useTask(authProblem);

  const e164 = indianMobile(phone);
  const errors = {
    email: emailOk(email) ? null : t.invalid.email,
    phone: e164 ? null : t.invalid.phone,
    password: passwordOk(password) ? null : t.invalid.password,
  };
  const show = (k: keyof typeof errors) => (checked ? errors[k] : null);

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (errors.email || errors.phone || errors.password || !e164) {
      focusFirstError(ev.currentTarget as HTMLFormElement);
      return;
    }
    const user = email.trim().toLowerCase();
    void task.run(
      async () => {
        await backend.signUp(user, password, e164);
        onConfirm(user, e164, false);
      },
      (e) => {
        // Cognito has already created the user when the SMS fails, so the account is waiting for a code.
        if (errName(e) !== "CodeDeliveryFailureException") return false;
        onConfirm(user, e164, true);
        return true;
      },
    );
  }

  return (
    <form className="vol-stack vol-auth" onSubmit={submit} noValidate>
      <Title text={t.signUp.title} />
      <Field label={t.field.email} error={show("email")}>
        {(aria) => <EmailInput aria={aria} value={email} onChange={setEmail} />}
      </Field>
      <Field label={t.field.phone} hint={t.field.phoneHint} error={show("phone")}>
        {(aria) => (
          <div className="vol-phone">
            <span aria-hidden="true">+91</span>
            <input
              {...aria}
              className="vol-input"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        )}
      </Field>
      <Field label={t.field.password} hint={t.field.passwordHint} error={show("password")}>
        {(aria) => <PasswordInput aria={aria} value={password} onChange={setPassword} autoComplete="new-password" />}
      </Field>
      <Problem text={task.problem} />
      <div className="vol-actions">
        <Action variant="primary" type="submit" label={t.signUp.submit} busyLabel={t.signUp.busy} busy={task.busy} />
        <TextLink text={t.signUp.toSignIn} onClick={() => onSignIn(email.trim() || undefined)} />
      </div>
    </form>
  );
}

export function Confirm({
  backend,
  email,
  phone,
  deliveryFailed,
  onSignedIn,
  onSignIn,
}: {
  backend: Backend;
  email: string;
  phone: string | null;
  deliveryFailed: boolean;
  onSignedIn: () => void;
  onSignIn: (email: string, notice: Text) => void;
}) {
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState(false);
  const [resent, setResent] = useState(false);
  const task = useTask(authProblem);
  const resend = useTask(authProblem);
  const codeError = code.length === 6 ? null : t.invalid.code;

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (codeError) {
      focusFirstError(ev.currentTarget as HTMLFormElement);
      return;
    }
    void task.run(
      async () => {
        const next = await backend.confirmSignUp(email, code);
        if (next === "signed_in") onSignedIn();
        else onSignIn(email, t.signIn.afterConfirm);
      },
      (e) => {
        // confirmSignUp on an already-confirmed user fails with NotAuthorizedException.
        if (errName(e) !== "NotAuthorizedException") return false;
        onSignIn(email, t.confirm.alreadyConfirmed);
        return true;
      },
    );
  }

  function again() {
    setResent(false);
    void resend.run(async () => {
      await backend.resendCode(email);
      setResent(true);
    });
  }

  return (
    <form className="vol-stack vol-auth" onSubmit={submit} noValidate>
      <Title text={t.confirm.title} />
      {deliveryFailed ? (
        <div className="vol-stack-2">
          <Problem text={t.confirm.notDelivered(phone ? showPhone(phone) : null)} />
          <p>
            <Bi text={t.confirm.pilot} />
          </p>
        </div>
      ) : (
        <p>
          <Bi text={t.confirm.sent(phone ? showPhone(phone) : null)} />
        </p>
      )}
      <Field label={t.field.code} error={checked ? codeError : null}>
        {(aria) => <CodeInput aria={aria} value={code} onChange={setCode} />}
      </Field>
      <Problem text={task.problem} />
      <div className="vol-actions">
        <Action variant="primary" type="submit" label={t.confirm.submit} busyLabel={t.confirm.busy} busy={task.busy} />
        <Action label={t.confirm.resend} busyLabel={t.confirm.resending} busy={resend.busy} onClick={again} />
        {resent && <Status text={t.confirm.resent} />}
        <Problem text={resend.problem} />
      </div>
      {!deliveryFailed && (
        <p className="vol-quiet">
          <Bi text={t.confirm.pilot} />
        </p>
      )}
    </form>
  );
}

export function SignIn({
  backend,
  initialEmail,
  notice,
  onSignedIn,
  onConfirm,
  onForgot,
  onSignUp,
}: {
  backend: Backend;
  initialEmail?: string;
  notice?: Text;
  onSignedIn: () => void;
  onConfirm: (email: string) => void;
  onForgot: (email?: string) => void;
  onSignUp: () => void;
}) {
  const [email, setEmail] = useState(initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [checked, setChecked] = useState(false);
  const task = useTask(authProblem);
  const errors = {
    email: emailOk(email) ? null : t.invalid.email,
    password: password ? null : t.invalid.typePassword,
  };

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (errors.email || errors.password) {
      focusFirstError(ev.currentTarget as HTMLFormElement);
      return;
    }
    const user = email.trim().toLowerCase();
    void task.run(
      async () => {
        const next = await backend.signIn(user, password);
        if (next === "confirm") onConfirm(user);
        else onSignedIn();
      },
      (e) => {
        if (errName(e) === "UserNotConfirmedException") {
          onConfirm(user);
          return true;
        }
        if (errName(e) === "PasswordResetRequiredException") {
          onForgot(user);
          return true;
        }
        return false;
      },
    );
  }

  return (
    <form className="vol-stack vol-auth" onSubmit={submit} noValidate>
      <Title text={t.signIn.title} />
      {notice && <Status text={notice} tone="success" />}
      <Field label={t.field.email} error={checked ? errors.email : null}>
        {(aria) => <EmailInput aria={aria} value={email} onChange={setEmail} />}
      </Field>
      <Field label={t.field.password} error={checked ? errors.password : null}>
        {(aria) => (
          <PasswordInput aria={aria} value={password} onChange={setPassword} autoComplete="current-password" />
        )}
      </Field>
      <Problem text={task.problem} />
      <div className="vol-actions">
        <Action variant="primary" type="submit" label={t.signIn.submit} busyLabel={t.signIn.busy} busy={task.busy} />
        <TextLink text={t.signIn.forgot} onClick={() => onForgot(email.trim() || undefined)} />
        <TextLink text={t.signIn.toSignUp} onClick={onSignUp} />
      </div>
    </form>
  );
}

export function Forgot({
  backend,
  initialEmail,
  onSent,
  onBack,
}: {
  backend: Backend;
  initialEmail?: string;
  onSent: (email: string, d: CodeDestination) => void;
  onBack: (email?: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail ?? "");
  const [checked, setChecked] = useState(false);
  const task = useTask(authProblem);
  const error = emailOk(email) ? null : t.invalid.email;

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (error) {
      focusFirstError(ev.currentTarget as HTMLFormElement);
      return;
    }
    const user = email.trim().toLowerCase();
    void task.run(async () => onSent(user, await backend.resetPassword(user)));
  }

  return (
    <form className="vol-stack vol-auth" onSubmit={submit} noValidate>
      <Title text={t.forgot.title} />
      <p>
        <Bi text={t.forgot.body} />
      </p>
      <Field label={t.field.email} error={checked ? error : null}>
        {(aria) => <EmailInput aria={aria} value={email} onChange={setEmail} />}
      </Field>
      <Problem text={task.problem} />
      <div className="vol-actions">
        <Action variant="primary" type="submit" label={t.forgot.submit} busyLabel={t.forgot.busy} busy={task.busy} />
        <TextLink text={t.back} onClick={() => onBack(email.trim() || undefined)} />
      </div>
    </form>
  );
}

export function Reset({
  backend,
  email,
  destination,
  onSignedIn,
  onBack,
}: {
  backend: Backend;
  email: string;
  destination: CodeDestination;
  onSignedIn: () => void;
  onBack: () => void;
}) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [checked, setChecked] = useState(false);
  const task = useTask(authProblem);
  const errors = {
    code: code.length === 6 ? null : t.invalid.code,
    password: passwordOk(password) ? null : t.invalid.password,
  };

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setChecked(true);
    if (errors.code || errors.password) {
      focusFirstError(ev.currentTarget as HTMLFormElement);
      return;
    }
    void task.run(async () => {
      await backend.confirmResetPassword(email, code, password);
      await backend.signIn(email, password);
      onSignedIn();
    });
  }

  return (
    <form className="vol-stack vol-auth" onSubmit={submit} noValidate>
      <Title text={t.forgot.title} />
      <div className="vol-stack-2">
        <p>
          <Bi text={t.forgot.sent(destination)} />
        </p>
        <p className="vol-quiet">
          <Bi text={t.forgot.noAccount} />
        </p>
      </div>
      <Field label={t.field.code} error={checked ? errors.code : null}>
        {(aria) => <CodeInput aria={aria} value={code} onChange={setCode} />}
      </Field>
      <Field label={t.field.newPassword} hint={t.field.passwordHint} error={checked ? errors.password : null}>
        {(aria) => <PasswordInput aria={aria} value={password} onChange={setPassword} autoComplete="new-password" />}
      </Field>
      <Problem text={task.problem} />
      <div className="vol-actions">
        <Action
          variant="primary"
          type="submit"
          label={t.forgot.change}
          busyLabel={t.forgot.changing}
          busy={task.busy}
        />
        <TextLink text={t.back} onClick={onBack} />
      </div>
    </form>
  );
}
