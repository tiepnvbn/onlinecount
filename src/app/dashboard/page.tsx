import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/auth-actions";
import { createClient } from "@/lib/supabase/server";
import { NewSiteForm } from "./new-site-form";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: sites } = await supabase
    .from("sites")
    .select("id, name, domain, total_visits, show_online, show_total")
    .order("created_at", { ascending: true });

  return (
    <div className="space-y-8 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Your sites</h1>
          <p className="text-sm text-zinc-500">
            Signed in as {user.email} ·{" "}
            <Link href="/dashboard/account" className="link">
              Account settings
            </Link>
          </p>
        </div>
        <form action={logout}>
          <button className="btn btn-secondary">Log out</button>
        </form>
      </div>

      {sites && sites.length > 0 ? (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {sites.map((s) => (
            <li key={s.id}>
              <Link
                href={`/dashboard/sites/${s.id}`}
                className="flex items-center justify-between px-5 py-4 hover:bg-zinc-50"
              >
                <div>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-sm text-zinc-500">{s.domain ?? "Any domain"}</div>
                </div>
                <div className="text-right text-sm text-zinc-600">
                  {Number(s.total_visits).toLocaleString()} visits
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-zinc-600">You haven&apos;t added a site yet.</p>
      )}

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">Add a site</h2>
        <NewSiteForm />
      </div>
    </div>
  );
}
