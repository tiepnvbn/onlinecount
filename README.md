# OnlineCount

An embeddable visitor counter for any website. Site owners sign up, add a site, and
paste one line of script. The widget shows **users online now** and/or **total visits**,
and each site chooses which to show.

```html
<script async src="https://your-app.vercel.app/embed.js" data-site="YOUR_SITE_KEY"></script>
```

**Stack:** Next.js 16 (App Router, TypeScript) on Vercel, with Supabase for Postgres and
authentication.

## How it works

- **Embed script** (`public/embed.js`): a small dependency-free script. It gives each
  browser an anonymous random id in `localStorage` (no cookies, no personal data) and
  sends a heartbeat to `/api/track` every 25 seconds. When the visitor closes the page it
  sends a beacon to `/api/leave`, so the online number drops right away.
- **Users online now** = distinct visitors who sent a heartbeat in the last 90 seconds.
  Several tabs from the same browser count as one visitor.
- **Total visits** = browser sessions. The first heartbeat of a tab session counts as a
  new visit; reloads and page changes in the same session don't.
- **Tracking API** (`src/app/api/track`): public, CORS-enabled, uses the Supabase service
  role through the `track_visit` SQL function. If the site has an allowed domain, requests
  from other origins are rejected.
- **Dashboard** (`/dashboard`): register/log in with email and password, add sites, copy
  the embed code, see online now, total visits and the last 7 days, and change widget
  settings (what to show, theme, position, allowed domain).
- **Visitor locations**: on Vercel, the tracking API reads Vercel's free IP geolocation
  headers (`x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city`) and
  stores only the country, region and city. IP addresses are never stored. The dashboard
  shows a world map shaded by visitors per country (online now or the last 30 days),
  plus the top countries and regions/cities of the last 30 days. Locally these headers are absent, so visits show as "Unknown".

### Embed options

| Attribute | Effect |
| --- | --- |
| `data-site` | Required. The site key from the dashboard. |
| `data-target="#id"` | Render inside this element instead of a floating badge. |
| `data-label-online="đang online"` | Text after the online number. |
| `data-label-total="lượt truy cập"` | Text after the total number. |
| `data-render="none"` | Count only, draw nothing. Listen to `window` event `onlinecount:update` (`event.detail = { online, total }`) to build your own UI. |

## Setup

You need free accounts on [Supabase](https://supabase.com) and [Vercel](https://vercel.com),
and Node.js 20.9 or later for local development.

### 1. Create the Supabase project

1. In Supabase, click **New project**, pick a name, a database password and a region
   close to your visitors.
2. Open **SQL Editor**, paste the contents of
   [`supabase/migrations/20261210000000_init.sql`](supabase/migrations/20261210000000_init.sql)
   and click **Run**. Then do the same, in order, for each later file in
   `supabase/migrations/` (for example `20261211000000_visitor_locations.sql`).
   (Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.)
3. Open **Project Settings > API** (called **API Keys** in newer dashboards) and copy:
   - the **Project URL**
   - the **anon** / **publishable** key
   - the **service_role** / **secret** key (keep this one private)

### 2. Run locally

```bash
cp .env.example .env.local   # then fill in the values from step 1
npm install
npm run dev
```

Open http://localhost:3000, sign up, add a site and copy the embed code into any HTML page
to test it.

By default Supabase asks new users to confirm their email. For local testing you can turn
that off in **Authentication > Sign In / Providers > Email > Confirm email**.

### 3. Deploy to Vercel

1. Push this repository to GitHub (already done if you're reading this there).
2. In Vercel, click **Add New > Project** and import the repository. The Next.js preset is
   detected automatically.
3. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role / secret key |
   | `NEXT_PUBLIC_APP_URL` | Your Vercel URL, e.g. `https://onlinecount.vercel.app` |

4. Click **Deploy**. If you set `NEXT_PUBLIC_APP_URL` after the first deploy, redeploy so
   the embed snippet uses it.
5. In Supabase, go to **Authentication > URL Configuration**, set **Site URL** to your
   Vercel URL and add `https://your-app.vercel.app/auth/confirm` to **Redirect URLs**, so
   the confirmation email links back to your app.

## Tests

`npm test` runs the tracking API against the real SQL migration in an in-memory Postgres
(PGlite), so it needs no Supabase project. It covers how visits and online visitors are
counted, the allowed domain, and what owners and browsers may read or change.

## Project layout

```
public/embed.js                     the widget that websites load
src/app/api/track/route.ts          heartbeat endpoint (public, CORS)
src/app/api/leave/route.ts          "visitor left" beacon endpoint
src/app/dashboard/                  site list, add site, site details and settings
src/app/login, src/app/signup       auth pages (Supabase email + password)
src/app/auth/confirm/route.ts       email confirmation callback
src/lib/supabase/server.ts          Supabase clients (user session and service role)
src/proxy.ts                        refreshes the session, protects /dashboard
supabase/migrations/                database schema, RLS policies and SQL functions
tests/                              tests, run with Vitest
```

## Limits and next steps

- Every heartbeat is one request to Vercel and one database call. Free tiers handle small
  and medium sites well. For very large traffic, consider Supabase Realtime Presence or a
  Redis store for the online set, and rate limiting on `/api/track`.
- The site key is public by design. The **allowed domain** setting stops other sites from
  using your key in a browser, but a script outside a browser could still fake heartbeats.
