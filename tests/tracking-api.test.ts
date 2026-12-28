import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { POST as leave } from "@/app/api/leave/route";
import { POST as track } from "@/app/api/track/route";
import { addSite, createDb, supabaseOver } from "./db";

let db: PGlite;
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => supabaseOver(db) }));

beforeAll(async () => { db = await createDb(); });
afterAll(() => db.close());

const ANN = "visitor-ann";
const BOB = "visitor-bob";

function request(body: unknown, origin?: string) {
  return new Request("https://onlinecount.test/api", {
    method: "POST",
    headers: origin ? { origin } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
async function beat(k: string, v: string, n = false, origin?: string) {
  const res = await track(request({ k, v, n }, origin));
  return { status: res.status, body: await res.json() };
}
const counts = async (...args: Parameters<typeof beat>) => {
  const { body } = await beat(...args);
  return { online: body.online, total: body.total };
};
const seenAgo = (site: string, visitor: string, ago: string) =>
  db.query("update public.site_visitors set last_seen = now() - $3::interval where site_id = $1 and visitor_id = $2",
    [site, visitor, ago]);

test("a visit is counted once, however many heartbeats follow", async () => {
  const site = await addSite(db);
  expect(await counts(site.key, ANN, true)).toEqual({ online: 1, total: 1 });
  expect(await counts(site.key, ANN)).toEqual({ online: 1, total: 1 });
  expect(await counts(site.key, BOB, true)).toEqual({ online: 2, total: 2 });
});

test("a returning visitor adds a visit but is one person online", async () => {
  const site = await addSite(db);
  await beat(site.key, ANN, true);
  expect(await counts(site.key, ANN, true)).toEqual({ online: 1, total: 2 });
});

test("visits are also kept per day", async () => {
  const site = await addSite(db);
  await beat(site.key, ANN, true);
  await beat(site.key, BOB, true);
  await beat(site.key, BOB);
  const { rows } = await db.query<{ visits: number }>(
    "select visits::int from public.site_daily_visits where site_id = $1", [site.id]);
  expect(rows).toEqual([{ visits: 2 }]);
});

test("visits are also kept per place, with the city name decoded", async () => {
  const site = await addSite(db);
  const heartbeat = (v: string, n: boolean) => {
    const req = request({ k: site.key, v, n });
    req.headers.set("x-vercel-ip-country", "VN");
    req.headers.set("x-vercel-ip-country-region", "HN");
    req.headers.set("x-vercel-ip-city", "H%C3%A0%20N%E1%BB%99i");
    return track(req);
  };
  await heartbeat(ANN, true);
  await heartbeat(ANN, false);
  await heartbeat(BOB, true);
  const { rows } = await db.query(
    "select country, region, city, visits::int from public.site_daily_locations where site_id = $1", [site.id]);
  expect(rows).toEqual([{ country: "VN", region: "HN", city: "Hà Nội", visits: 2 }]);
});

test("a visitor stays online between heartbeats and drops off after 90 seconds", async () => {
  const site = await addSite(db);
  await beat(site.key, ANN, true);
  await seenAgo(site.id, ANN, "80 seconds");
  expect((await counts(site.key, BOB, true)).online).toBe(2);
  await seenAgo(site.id, ANN, "100 seconds");
  expect((await counts(site.key, BOB)).online).toBe(1);
});

test("visitors gone for over 10 minutes are deleted", async () => {
  const site = await addSite(db);
  await beat(site.key, ANN, true);
  await seenAgo(site.id, ANN, "11 minutes");
  await beat(site.key, BOB, true);
  const { rows } = await db.query("select visitor_id from public.site_visitors where site_id = $1", [site.id]);
  expect(rows).toEqual([{ visitor_id: BOB }]);
});

test("leaving takes only that visitor off that site, and keeps the total", async () => {
  const site = await addSite(db);
  const other = await addSite(db);
  await beat(site.key, ANN, true);
  await beat(site.key, BOB, true);
  await beat(other.key, ANN, true);
  const res = await leave(request({ k: site.key, v: ANN, n: false }));
  expect(res.status).toBe(204);
  expect(await counts(site.key, "visitor-cat", true)).toEqual({ online: 2, total: 3 });
  expect(await counts(other.key, BOB, true)).toEqual({ online: 2, total: 2 });
});

test("sites do not share counts", async () => {
  const a = await addSite(db);
  const b = await addSite(db);
  await beat(a.key, ANN, true);
  expect(await counts(b.key, BOB, true)).toEqual({ online: 1, total: 1 });
});

test("a number the owner hides is not sent", async () => {
  const site = await addSite(db, { showOnline: false });
  expect(await counts(site.key, ANN, true)).toEqual({ online: null, total: 1 });
});

test("another website cannot add to a site limited to its own domain", async () => {
  const site = await addSite(db, { domain: "example.com" });
  expect(await beat(site.key, ANN, true, "https://evil.com"))
    .toEqual({ status: 403, body: { error: "origin_not_allowed" } });
  expect(await counts(site.key, BOB, true, "https://www.example.com")).toEqual({ online: 1, total: 1 });
});

test("an unknown site key is refused", async () => {
  expect((await beat("0".repeat(32), ANN, true)).status).toBe(404);
});

test("a malformed heartbeat is refused, and a malformed leave is ignored", async () => {
  expect((await track(request("not json"))).status).toBe(400);
  expect((await leave(request("not json"))).status).toBe(204);
});
