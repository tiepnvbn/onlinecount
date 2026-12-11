import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteSite } from "../../actions";
import { CopyButton } from "./copy-button";
import { Locations, loadLocations } from "./locations";
import { SettingsForm } from "./settings-form";

const ONLINE_WINDOW_MS = 90_000;

async function appUrl() {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function loadStats(supabase: Supabase, siteId: string) {
  const now = Date.now();
  const since = new Date(now - ONLINE_WINDOW_MS).toISOString();
  const dayOf = (msAgo: number) => new Date(now - msAgo).toISOString().slice(0, 10);
  const [{ count: online }, { data: daily }] = await Promise.all([
    supabase
      .from("site_visitors")
      .select("visitor_id", { count: "exact", head: true })
      .eq("site_id", siteId)
      .gt("last_seen", since),
    supabase
      .from("site_daily_visits")
      .select("day, visits")
      .eq("site_id", siteId)
      .gte("day", dayOf(6 * 86_400_000))
      .order("day", { ascending: true }),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = dayOf((6 - i) * 86_400_000);
    return { day, visits: Number(daily?.find((d) => d.day === day)?.visits ?? 0) };
  });
  return { online: online ?? 0, days, max: Math.max(1, ...days.map((d) => d.visits)) };
}

export default async function SitePage({
  params,
  searchParams,
}: PageProps<"/dashboard/sites/[id]">) {
  const { id } = await params;
  const mapMode = (await searchParams).map === "30d" ? "30d" : "online";
  const supabase = await createClient();

  const { data: site } = await supabase.from("sites").select("*").eq("id", id).maybeSingle();
  if (!site) notFound();

  const [{ online, days, max }, locations] = await Promise.all([
    loadStats(supabase, id),
    loadLocations(supabase, id, ONLINE_WINDOW_MS),
  ]);

  const snippet = `<script async src="${await appUrl()}/embed.js" data-site="${site.site_key}"></script>`;
  return (
    <div className="space-y-6 py-10">
      <div>
        <Link href="/dashboard" className="text-sm text-zinc-500 hover:text-zinc-900">
          ← All sites
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{site.name}</h1>
        <p className="text-sm text-zinc-500">{site.domain ?? "Accepts any domain"}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <div className="text-sm text-zinc-500">Online now</div>
          <div className="mt-1 flex items-center gap-2 text-3xl font-bold">
            <span className="inline-block h-3 w-3 rounded-full bg-green-500" />
            {online.toLocaleString()}
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-zinc-500">Total visits</div>
          <div className="mt-1 text-3xl font-bold">{Number(site.total_visits).toLocaleString()}</div>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold">Visits, last 7 days (UTC)</h2>
        <div className="flex h-32 items-end gap-2">
          {days.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs text-zinc-600">{d.visits}</span>
              <div
                className="w-full rounded-t bg-zinc-800"
                style={{ height: `${(d.visits / max) * 80}px`, minHeight: 2 }}
              />
              <span className="text-xs text-zinc-500">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
      </div>

      <Locations data={locations} mapMode={mapMode} basePath={`/dashboard/sites/${id}`} />

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Embed code</h2>
          <CopyButton text={snippet} />
        </div>
        <p className="text-sm text-zinc-600">
          Paste this before <code>&lt;/body&gt;</code> on every page you want to count.
        </p>
        <pre className="overflow-x-auto rounded-md bg-zinc-900 p-4 text-sm text-zinc-100">{snippet}</pre>
        <details className="text-sm text-zinc-600">
          <summary className="cursor-pointer font-medium text-zinc-900">More options</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <code>data-target=&quot;#my-counter&quot;</code> shows the counter inside that element
              instead of a floating badge.
            </li>
            <li>
              <code>data-label-online=&quot;đang online&quot;</code> and{" "}
              <code>data-label-total=&quot;lượt truy cập&quot;</code> change the labels.
            </li>
            <li>
              <code>data-render=&quot;none&quot;</code> counts without drawing anything. Listen for the{" "}
              <code>onlinecount:update</code> window event to build your own display.
            </li>
          </ul>
        </details>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold">Widget settings</h2>
        <SettingsForm site={site} />
      </div>

      <div className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Delete site</h2>
          <p className="text-sm text-zinc-600">Removes the site and all its counts.</p>
        </div>
        <form action={deleteSite}>
          <input type="hidden" name="id" value={site.id} />
          <button className="btn btn-danger">Delete</button>
        </form>
      </div>
    </div>
  );
}
