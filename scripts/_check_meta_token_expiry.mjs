// Read-only: asks Meta's debug_token for the real expiry of each store's
// stored ads token (prints dates/validity only, never the token).
import { createClient } from "@supabase/supabase-js";
import { decryptSecret } from "../app/lib/crypto.server.js";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data } = await sb.from("stores").select("store_id,meta_access_token,meta_token_expires_at").neq("is_demo", true).not("meta_access_token", "is", null);
const appToken = `${process.env.META_APP_ID}|${process.env.META_APP_SECRET}`;
const d = (s) => (s ? new Date(s * 1000).toISOString() : s === 0 ? "never" : null);
for (const s of data ?? []) {
  let tok = s.meta_access_token;
  try { tok = decryptSecret(tok) ?? tok; } catch {}
  const r = await fetch(`https://graph.facebook.com/v24.0/debug_token?${new URLSearchParams({ input_token: tok, access_token: appToken })}`);
  const j = (await r.json()).data ?? {};
  console.log(s.store_id, { db_expires: s.meta_token_expires_at, is_valid: j.is_valid, type: j.type, issued_at: d(j.issued_at), expires_at: d(j.expires_at), data_access_expires_at: d(j.data_access_expires_at), same_user: j.user_id ? String(j.user_id).slice(-4) : null, scopes: j.scopes, error: j.error?.message });
}
