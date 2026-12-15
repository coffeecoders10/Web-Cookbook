"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, signup } from "@/lib/actions/auth";
import styles from "./auth-form.module.css";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const [state, action, pending] = useActionState(isSignup ? signup : login, null);

  return (
    <form action={action} className={styles.form}>
      {isSignup && (
        <div>
          <label className="label" htmlFor="fullName">Full name</label>
          <input className="field" id="fullName" name="fullName" autoComplete="name" required maxLength={120} defaultValue={state?.values.fullName} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="username">Username</label>
        <input
          className="field"
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={30}
          defaultValue={state?.values.username}
          aria-describedby={isSignup ? "username-help" : undefined}
        />
        {isSignup && <p id="username-help" className={styles.help}>3–30 letters, numbers or underscores.</p>}
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input
          className="field"
          id="password"
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
          minLength={isSignup ? 8 : undefined}
          aria-describedby={isSignup ? "password-help" : undefined}
        />
        {isSignup && <p id="password-help" className={styles.help}>At least 8 characters. Keep it safe: it can’t be reset from here yet.</p>}
      </div>

      {state?.error && <p className="error" role="alert">{state.error}</p>}

      <button type="submit" className="button" disabled={pending}>
        {isSignup ? (pending ? "Creating your cookbook…" : "Create cookbook") : pending ? "Signing in…" : "Sign in"}
      </button>

      <p className={styles.switch}>
        {isSignup ? "Already have one? " : "New here? "}
        <Link href={isSignup ? "/login" : "/signup"}>{isSignup ? "Sign in" : "Start a cookbook"}</Link>
      </p>
    </form>
  );
}
