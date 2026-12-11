import { createAdminClient } from "@/lib/supabase/server";
import { corsHeaders, json, originAllowed, readLocation, readPayload } from "@/lib/tracking";

// A visitor counts as online if they sent a heartbeat within this window.
// The widget sends one every 25 seconds; background tabs may slow to one a minute.
const ONLINE_WINDOW_SECONDS = 90;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(request: Request) {
  const payload = await readPayload(request);
  if (!payload) return json({ error: "invalid_request" }, 400);

  const supabase = createAdminClient();

  // Check the domain restriction before recording anything.
  const { data: site, error: siteError } = await supabase
    .from("sites")
    .select("domain")
    .eq("site_key", payload.k)
    .maybeSingle();
  if (siteError) return json({ error: "server_error" }, 500);
  if (!site) return json({ error: "unknown_site" }, 404);
  if (!originAllowed(request, site.domain)) return json({ error: "origin_not_allowed" }, 403);

  const base = {
    p_site_key: payload.k,
    p_visitor_id: payload.v,
    p_new_visit: payload.n,
    p_online_secs: ONLINE_WINDOW_SECONDS,
  };
  const loc = readLocation(request);
  let { data, error } = await supabase.rpc("track_visit", {
    ...base,
    p_country: loc.country,
    p_region: loc.region,
    p_city: loc.city,
  });
  // Until the visitor_locations migration has run, the database only has the
  // old function. Keep counting without locations instead of failing.
  if (error?.code === "PGRST202") {
    ({ data, error } = await supabase.rpc("track_visit", base));
  }
  if (error || !data) return json({ error: "server_error" }, 500);

  const r = data as {
    show_online: boolean;
    show_total: boolean;
    theme: string;
    position: string;
    online: number;
    total: number;
  };

  return json({
    showOnline: r.show_online,
    showTotal: r.show_total,
    theme: r.theme,
    position: r.position,
    online: r.show_online ? r.online : null,
    total: r.show_total ? r.total : null,
  });
}
