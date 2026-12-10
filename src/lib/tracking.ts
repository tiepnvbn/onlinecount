export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

const SITE_KEY_RE = /^[a-f0-9]{16,64}$/;
const VISITOR_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export type TrackPayload = { k: string; v: string; n: boolean };

/**
 * The widget sends a text/plain body (no CORS preflight, works with
 * navigator.sendBeacon). Parse and validate it here.
 */
export async function readPayload(request: Request): Promise<TrackPayload | null> {
  try {
    const text = await request.text();
    if (text.length > 1024) return null;
    const data = JSON.parse(text) as Partial<TrackPayload>;
    if (typeof data.k !== "string" || !SITE_KEY_RE.test(data.k)) return null;
    if (typeof data.v !== "string" || !VISITOR_ID_RE.test(data.v)) return null;
    return { k: data.k, v: data.v, n: data.n === true };
  } catch {
    return null;
  }
}

/** True when the request's Origin is the site's domain or a subdomain of it. */
export function originAllowed(request: Request, domain: string | null): boolean {
  if (!domain) return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const d = domain.toLowerCase().replace(/^www\./, "");
  return host === d || host.endsWith("." + d);
}

export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { ...corsHeaders, "Cache-Control": "no-store" },
  });
}
