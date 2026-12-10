"use client";

import { useActionState } from "react";
import { updateSite } from "../../actions";

type Site = {
  id: string;
  name: string;
  domain: string | null;
  show_online: boolean;
  show_total: boolean;
  theme: string;
  position: string;
};

export function SettingsForm({ site }: { site: Site }) {
  const [state, action, pending] = useActionState(updateSite, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={site.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Name</span>
          <input name="name" defaultValue={site.name} required maxLength={100} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Allowed domain</span>
          <input name="domain" defaultValue={site.domain ?? ""} placeholder="Any domain" className="input" />
          <span className="mt-1 block text-xs text-zinc-500">
            Subdomains are included. Leave empty to accept any website.
          </span>
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Show on the widget</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_online" defaultChecked={site.show_online} />
          Users online now
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_total" defaultChecked={site.show_total} />
          Total visits
        </label>
        <p className="text-xs text-zinc-500">
          Visits are counted either way; this only controls what visitors see.
        </p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Theme</span>
          <select name="theme" defaultValue={site.theme} className="input">
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Position</span>
          <select name="position" defaultValue={site.position} className="input">
            <option value="bottom-right">Floating, bottom right</option>
            <option value="bottom-left">Floating, bottom left</option>
            <option value="top-right">Floating, top right</option>
            <option value="top-left">Floating, top left</option>
            <option value="inline">Inline, where the script tag is placed</option>
          </select>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn btn-primary">
          {pending ? "Saving…" : "Save settings"}
        </button>
        {state?.saved && <span className="text-sm text-green-700">Saved</span>}
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
