"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword, updateProfile } from "./actions";

export function ProfileForm({ fullName }: { fullName: string }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Display name</span>
        <input
          name="full_name"
          defaultValue={fullName}
          maxLength={100}
          placeholder="Your name"
          autoComplete="name"
          className="input"
        />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn btn-primary">
          {pending ? "Saving…" : "Save profile"}
        </button>
        {state?.saved && <span className="text-sm text-green-700">Saved</span>}
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Current password</span>
        <input
          name="current_password"
          type="password"
          required
          autoComplete="current-password"
          className="input"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">New password</span>
          <input
            name="new_password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Confirm new password</span>
          <input
            name="confirm_password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            className="input"
          />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn btn-primary">
          {pending ? "Updating…" : "Change password"}
        </button>
        {state?.saved && <span className="text-sm text-green-700">Password changed</span>}
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
