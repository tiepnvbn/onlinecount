import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { addSite, createDb } from "./db";

let db: PGlite;
beforeAll(async () => { db = await createDb(); });
afterAll(() => db.close());

/** Runs one statement the way Supabase does for a browser: as a limited role, with the signed-in user's id. */
const as = (role: "anon" | "authenticated", uid: string, sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [uid]);
    await tx.exec(`set local role ${role}`);
    return tx.query(sql, params);
  });

test("owners see their own sites only", async () => {
  const mine = await addSite(db);
  await addSite(db);
  const { rows } = await as("authenticated", mine.owner, "select id from public.sites");
  expect(rows).toEqual([{ id: mine.id }]);
});

test("owners see where their own visitors are from, not other owners' visitors", async () => {
  const mine = await addSite(db);
  const other = await addSite(db);
  for (const site of [mine, other])
    await db.query("select public.track_visit($1, 'visitor-1', true, 90, 'VN')", [site.key]);
  const { rows } = await as("authenticated", mine.owner, "select site_id from public.site_daily_locations");
  expect(rows).toEqual([{ site_id: mine.id }]);
});

test("a signed-out visitor sees no sites", async () => {
  await addSite(db);
  expect((await as("anon", "", "select id from public.sites")).rows).toEqual([]);
});

test("owners can rename a site but not change its counter", async () => {
  const mine = await addSite(db);
  const update = (set: string) =>
    as("authenticated", mine.owner, `update public.sites set ${set} where id = $1`, [mine.id]);
  expect((await update("name = 'New'")).affectedRows).toBe(1);
  await expect(update("total_visits = 999")).rejects.toThrow(/permission denied/);
});

test("browsers cannot call the counting functions directly", async () => {
  const mine = await addSite(db);
  for (const role of ["anon", "authenticated"] as const) {
    await expect(as(role, mine.owner, "select public.track_visit($1, 'visitor-1', true)", [mine.key]))
      .rejects.toThrow(/permission denied/);
    await expect(as(role, mine.owner, "select public.leave_site($1, 'visitor-1')", [mine.key]))
      .rejects.toThrow(/permission denied/);
  }
});
