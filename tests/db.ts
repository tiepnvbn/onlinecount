import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

/** The parts of Supabase that the migrations expect to exist. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

const folder = new URL("../supabase/migrations/", import.meta.url);
const migrations = readdirSync(folder).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => readFileSync(new URL(f, folder), "utf8"));

export async function createDb() {
  const db = await PGlite.create();
  await db.exec(SUPABASE);
  for (const sql of migrations) await db.exec(sql);
  return db;
}

export async function addSite(db: PGlite, options: { domain?: string; showOnline?: boolean } = {}) {
  const user = await db.query<{ id: string }>(
    "insert into auth.users values (gen_random_uuid()) returning id");
  const owner = user.rows[0].id;
  const site = await db.query<{ id: string; site_key: string }>(
    `insert into public.sites (owner_id, name, domain, show_online)
     values ($1, 'Test', $2, $3) returning id, site_key`,
    [owner, options.domain ?? null, options.showOnline ?? true]);
  return { id: site.rows[0].id, key: site.rows[0].site_key, owner };
}

/** Answers the few Supabase calls the tracking API makes, as the service role, from the test database. */
export function supabaseOver(db: PGlite) {
  async function run<T>(sql: string, params: unknown[]) {
    try {
      const rows = await db.transaction(async (tx) => {
        await tx.exec("set local role service_role");
        return (await tx.query<T>(sql, params)).rows;
      });
      return { data: rows[0] ?? null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
  return {
    from: (table: string) => ({
      select: (column: string) => ({
        eq: (key: string, value: string) => ({
          maybeSingle: () => run(`select ${column} from public.${table} where ${key} = $1`, [value]),
        }),
      }),
    }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      const named = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ");
      const { data, error } = await run<{ r: unknown }>(
        `select public.${name}(${named}) as r`, Object.values(args));
      return { data: data?.r ?? null, error };
    },
  };
}
