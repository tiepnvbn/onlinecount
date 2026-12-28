"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AccountState = { error?: string; saved?: boolean } | undefined;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/** Saves the display name in the user's Supabase auth metadata. */
export async function updateProfile(_: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase } = await requireUser();
  const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 100);

  const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { saved: true };
}

export async function changePassword(_: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, user } = await requireUser();
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (next.length < 6) return { error: "The new password must be at least 6 characters." };
  if (next !== confirm) return { error: "The new passwords don't match." };

  // Check the current password before changing it.
  const { error: authError } = await supabase.auth.signInWithPassword({
    email: user.email ?? "",
    password: current,
  });
  if (authError) return { error: "Your current password is incorrect." };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: error.message };
  return { saved: true };
}
