"use client";

import { useActionState } from "react";
import { createSite } from "./actions";

export function NewSiteForm() {
  const [state, action, pending] = useActionState(createSite, undefined);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Name</span>
        <input name="name" required maxLength={100} placeholder="My blog" className="input" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Domain (optional)</span>
        <input name="domain" placeholder="example.com" className="input" />
      </label>
      <button disabled={pending} className="btn btn-primary">
        {pending ? "Adding…" : "Add site"}
      </button>
      {state?.error && <p className="text-sm text-red-600 sm:col-span-3">{state.error}</p>}
    </form>
  );
}
