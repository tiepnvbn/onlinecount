"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/auth-actions";

type Props = {
  mode: "login" | "signup";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  next?: string;
  initialError?: string;
};

export function AuthForm({ mode, action, next, initialError }: Props) {
  const [state, formAction, pending] = useActionState(
    action,
    initialError ? { error: initialError } : undefined,
  );
  const isLogin = mode === "login";

  return (
    <div className="mx-auto w-full max-w-sm py-16">
      <h1 className="mb-6 text-2xl font-semibold">
        {isLogin ? "Log in" : "Create your account"}
      </h1>
      <form action={formAction} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input name="email" type="email" required autoComplete="email" className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={isLogin ? "current-password" : "new-password"}
            className="input"
          />
        </label>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.message && <p className="text-sm text-green-700">{state.message}</p>}
        <button type="submit" disabled={pending} className="btn btn-primary w-full">
          {pending ? "Please wait…" : isLogin ? "Log in" : "Sign up"}
        </button>
      </form>
      <p className="mt-6 text-sm text-zinc-500">
        {isLogin ? (
          <>No account yet? <Link className="link" href="/signup">Sign up</Link></>
        ) : (
          <>Already registered? <Link className="link" href="/login">Log in</Link></>
        )}
      </p>
    </div>
  );
}
