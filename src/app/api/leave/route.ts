import { createAdminClient } from "@/lib/supabase/server";
import { corsHeaders, readPayload } from "@/lib/tracking";

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

// Sent with navigator.sendBeacon when the visitor leaves the page.
export async function POST(request: Request) {
  const payload = await readPayload(request);
  if (payload) {
    await createAdminClient().rpc("leave_site", {
      p_site_key: payload.k,
      p_visitor_id: payload.v,
    });
  }
  return new Response(null, { status: 204, headers: corsHeaders });
}
