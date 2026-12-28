"use client";

import Link from "next/link";
import { useState } from "react";
import { Plate, ZoneLabel } from "./plate";
import { useTurnstile } from "./turnstile";
import { authClient } from "../../lib/auth-client";
import { forgetSession } from "../../lib/store-remote";

const SAID = {
  INVALID_TOKEN: "That link has expired or was already used. Ask for a new one.",
  INVALID_EMAIL: "That does not look like an email address.",
  PASSWORD_TOO_SHORT: "A password needs at least eight characters.",
};

function said(error) {
  if (error.status === 429) return "Too many tries. Wait a minute, then try again.";
  return SAID[error.code] || error.message || "That did not work.";
}

function Frame({ label, children }) {
  return (
    <div className="board__inner page--narrow">
      <div className="play__head">
        <ZoneLabel>{label}</ZoneLabel>
      </div>
      <Plate className="auth" hangKey={label}>
        {children}
      </Plate>
    </div>
  );
}

// Runs one auth call and keeps the three things both forms show about it.
function useAsk(call) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await call().catch(() => ({ error: { message: "The board did not answer. Try again." } }));
    if (result.error) setError(said(result.error));
    else setDone(true);
    setBusy(false);
  };
  return { busy, error, done, submit };
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const turnstile = useTurnstile();
  const { busy, error, done, submit } = useAsk(async () => {
    const result = await authClient.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
      fetchOptions: { headers: turnstile.headers },
    });
    if (result.error) turnstile.reset(); // a token works once
    return result;
  });

  return (
    <Frame label="Forgot your password">
      {done ? (
        // the same words whether or not the account exists, so this page cannot
        // be used to find out who has one
        <div className="auth__form" role="status">
          <p className="chalk chalk--tight">
            If there is an account on {email}, a link is on its way. It works once, for an hour.
          </p>
          <p className="chalk chalk--tight auth__swap">
            <Link href="/sign-in">Back to sign in</Link>
          </p>
        </div>
      ) : (
        <form className="auth__form" onSubmit={submit}>
          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="field__input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              spellCheck={false}
            />
          </label>
          {turnstile.widget}
          {error && (
            <p className="auth__error" role="alert">
              {error}
            </p>
          )}
          <button className="key" type="submit" disabled={busy || !turnstile.ready}>
            {busy ? "One moment" : "Send me a link"}
          </button>
          <p className="chalk chalk--tight auth__swap">
            Remembered it? <Link href="/sign-in">Sign in</Link>.
          </p>
        </form>
      )}
    </Frame>
  );
}

export function ResetForm({ token }) {
  const [password, setPassword] = useState("");
  const { busy, error, done, submit } = useAsk(async () => {
    const result = await authClient.resetPassword({ newPassword: password, token });
    // every session was just closed, this browser's included
    if (!result.error) forgetSession();
    return result;
  });

  if (!token || done) {
    return (
      <Frame label="Choose a new password">
        <div className="auth__form" role="status">
          <p className="chalk chalk--tight">
            {done
              ? "Your password is changed, and every device has been signed out."
              : SAID.INVALID_TOKEN}
          </p>
          <p className="chalk chalk--tight auth__swap">
            {done ? (
              <Link href="/sign-in">Sign in</Link>
            ) : (
              <Link href="/forgot-password">Send me a new link</Link>
            )}
          </p>
        </div>
      </Frame>
    );
  }

  return (
    <Frame label="Choose a new password">
      <form className="auth__form" onSubmit={submit}>
        <label className="field">
          <span className="field__label">New password</span>
          <input
            className="field__input"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="At least eight characters"
          />
        </label>
        {error && (
          <p className="auth__error" role="alert">
            {error}
          </p>
        )}
        <button className="key" type="submit" disabled={busy}>
          {busy ? "One moment" : "Change it"}
        </button>
        <p className="chalk chalk--tight auth__swap">
          Link not working? <Link href="/forgot-password">Send me a new one</Link>.
        </p>
      </form>
    </Frame>
  );
}
