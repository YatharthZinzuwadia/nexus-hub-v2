/**
 * INCOMING WEBHOOKS: POST /api/hooks/<token>
 * The address other services call to set off an automation. The secret token
 * in it is the only key, and the database function decides everything else.
 */

import { createClient } from "@supabase/supabase-js";

/** Same limit as automation_hook() */
const MAX_BYTES = 65_536;

const STATUS: Record<string, number> = { ok: 200, skipped: 200, unknown: 404, too_big: 413, busy: 429 };

/** JSON, GitHub's form-encoded JSON, or plain form fields. Null if it's none of them. */
function readPayload(body: string, type: string): unknown {
  if (!body.trim()) return {};
  try {
    if (!type.includes("x-www-form-urlencoded")) return JSON.parse(body);
    const form = new URLSearchParams(body);
    const inner = form.get("payload");
    return inner ? JSON.parse(inner) : Object.fromEntries(form);
  } catch {
    return null;
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) return Response.json({ result: "unknown" }, { status: 404 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return Response.json({ result: "too_big" }, { status: 413 });

  const body = await request.text();
  if (body.length > MAX_BYTES) return Response.json({ result: "too_big" }, { status: 413 });
  const payload = readPayload(body, request.headers.get("content-type") ?? "");
  if (payload === null || typeof payload !== "object") return Response.json({ result: "not_json" }, { status: 400 });

  // No cookies here: whoever calls is nobody we know
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("automation_hook", { p_token: token, p_payload: payload });
  if (error) return Response.json({ result: "unavailable" }, { status: 503 });
  return Response.json({ result: data }, { status: STATUS[data as string] ?? 200 });
}
