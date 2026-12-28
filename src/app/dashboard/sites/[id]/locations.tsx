import { countryName, flag } from "@/lib/geo/names";
import type { createClient } from "@/lib/supabase/server";
import { type MapMode, WorldMap } from "./world-map";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const DAYS = 30;
const TOP = 10;

type Row = { label: string; country: string; count: number };

function top(map: Map<string, Row>) {
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, TOP);
}

function add(map: Map<string, Row>, key: string, label: string, country: string, n: number) {
  const row = map.get(key);
  if (row) row.count += n;
  else map.set(key, { label, country, count: n });
}

export async function loadLocations(supabase: Supabase, siteId: string, onlineWindowMs: number) {
  const now = Date.now();
  const onlineSince = new Date(now - onlineWindowMs).toISOString();
  const since = new Date(now - (DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const [{ data: daily, error }, { data: online }] = await Promise.all([
    supabase
      .from("site_daily_locations")
      .select("country, region, city, visits")
      .eq("site_id", siteId)
      .gte("day", since)
      .limit(10_000),
    supabase
      .from("site_visitors")
      .select("country")
      .eq("site_id", siteId)
      .gt("last_seen", onlineSince)
      .limit(10_000),
  ]);
  // The table is missing until the visitor_locations migration has run.
  if (error) return null;

  const countries = new Map<string, Row>();
  const places = new Map<string, Row>();
  for (const r of daily ?? []) {
    const n = Number(r.visits);
    add(countries, r.country, countryName(r.country), r.country, n);
    const place = [r.city, r.region].filter(Boolean).join(", ") || "Unknown";
    add(places, `${r.country}|${r.region}|${r.city}`, place, r.country, n);
  }

  const onlineNow = new Map<string, Row>();
  for (const r of (online ?? []) as { country: string | null }[]) {
    const c = r.country ?? "";
    add(onlineNow, c, countryName(c), c, 1);
  }

  const counts = (map: Map<string, Row>) =>
    Object.fromEntries([...map.values()].filter((r) => r.country).map((r) => [r.country, r.count]));

  return {
    countries: top(countries),
    places: top(places),
    online: top(onlineNow),
    onlineCounts: counts(onlineNow),
    recentCounts: counts(countries),
  };
}

function List({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-zinc-500">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={`${r.country}|${r.label}`} className="relative text-sm">
              <div
                className="absolute inset-y-0 left-0 rounded bg-zinc-100"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
              <div className="relative flex justify-between gap-2 px-2 py-0.5">
                <span className="truncate">
                  {flag(r.country)} {r.label}
                </span>
                <span className="font-medium tabular-nums">{r.count.toLocaleString()}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Locations({
  data,
  mapMode,
  basePath,
}: {
  basePath: string;
  data: Awaited<ReturnType<typeof loadLocations>>;
  mapMode: MapMode;
}) {
  return (
    <div className="card">
      <h2 className="mb-4 font-semibold">Visitor locations</h2>
      {!data ? (
        <p className="text-sm text-zinc-600">
          Location tracking is not set up yet. Run the{" "}
          <code>20261211000000_visitor_locations.sql</code> migration in the Supabase SQL Editor.
        </p>
      ) : (
        <div className="space-y-6">
          <WorldMap
            basePath={basePath}
            mode={mapMode}
            counts={mapMode === "online" ? data.onlineCounts : data.recentCounts}
            unit={mapMode === "online" ? "online" : "visits"}
          />
          <div className="grid gap-6 md:grid-cols-3">
            <List title="Online now" rows={data.online} empty="Nobody online right now." />
            <List
              title={`Countries, last ${DAYS} days`}
              rows={data.countries}
              empty="No visits yet."
            />
            <List
              title={`Regions and cities, last ${DAYS} days`}
              rows={data.places}
              empty="No visits yet."
            />
          </div>
        </div>
      )}
      <p className="mt-4 text-xs text-zinc-500">
        Approximate, based on the visitor&apos;s IP address. IP addresses are not stored.
      </p>
    </div>
  );
}
