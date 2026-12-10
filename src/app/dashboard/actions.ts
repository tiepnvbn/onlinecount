"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; saved?: boolean } | undefined;

const THEMES = ["light", "dark"];
const POSITIONS = ["bottom-right", "bottom-left", "top-right", "top-left", "inline"];

/** "https://www.Example.com/path" -> "example.com"; empty -> null. */
function normalizeDomain(raw: FormDataEntryValue | null): string | null | undefined {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) return null;
  try {
    const host = new URL(value.includes("://") ? value : `https://${value}`).hostname;
    return host.replace(/^www\./, "");
  } catch {
    return undefined; // invalid
  }
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function createSite(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const domain = normalizeDomain(formData.get("domain"));
  if (!name) return { error: "Enter a name for the site." };
  if (domain === undefined) return { error: "That domain doesn't look valid." };

  const { data, error } = await supabase
    .from("sites")
    .insert({ owner_id: user.id, name, domain })
    .select("id")
    .single();
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  redirect(`/dashboard/sites/${data.id}`);
}

export async function updateSite(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const domain = normalizeDomain(formData.get("domain"));
  const theme = String(formData.get("theme") ?? "light");
  const position = String(formData.get("position") ?? "bottom-right");
  if (!name) return { error: "Enter a name for the site." };
  if (domain === undefined) return { error: "That domain doesn't look valid." };
  if (!THEMES.includes(theme) || !POSITIONS.includes(position)) {
    return { error: "Invalid widget option." };
  }

  // RLS makes sure users can only update their own sites.
  const { error } = await supabase
    .from("sites")
    .update({
      name,
      domain,
      theme,
      position,
      show_online: formData.get("show_online") === "on",
      show_total: formData.get("show_total") === "on",
    })
    .eq("id", id);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/sites/${id}`);
  revalidatePath("/dashboard");
  return { saved: true };
}

export async function deleteSite(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("sites").delete().eq("id", String(formData.get("id") ?? ""));
  revalidatePath("/dashboard");
  redirect("/dashboard");
}
