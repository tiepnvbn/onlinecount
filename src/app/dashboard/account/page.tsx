import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/auth-actions";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm, ProfileForm } from "./account-forms";

export const metadata = { title: "Account · OnlineCount" };

function formatDate(value?: string | null) {
  return value
    ? new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "—";
}

export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { count: siteCount } = await supabase
    .from("sites")
    .select("id", { count: "exact", head: true });

  const fullName = String(user.user_metadata?.full_name ?? "");

  return (
    <div className="space-y-8 py-10">
      <div>
        <Link href="/dashboard" className="text-sm text-zinc-500 hover:text-zinc-900">
          ← Back to your sites
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Your account</h1>
      </div>

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">Profile</h2>
        <dl className="mb-6 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-zinc-500">Email</dt>
            <dd className="font-medium break-all">{user.email}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Member since</dt>
            <dd className="font-medium">{formatDate(user.created_at)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Sites</dt>
            <dd className="font-medium">{siteCount ?? 0}</dd>
          </div>
        </dl>
        <ProfileForm fullName={fullName} />
      </div>

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">Change password</h2>
        <PasswordForm />
      </div>

      <div className="card flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Sign out</h2>
          <p className="text-sm text-zinc-500">Last signed in {formatDate(user.last_sign_in_at)}.</p>
        </div>
        <form action={logout}>
          <button className="btn btn-secondary">Log out</button>
        </form>
      </div>
    </div>
  );
}
