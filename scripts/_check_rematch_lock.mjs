import { createClient } from "@supabase/supabase-js";

const SHOP = "the-trendy-homes-pk.myshopify.com";
const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
await sb.rpc("set_app_store", { store: SHOP });

const { data: store } = await sb
  .from("stores")
  .select("store_id, cogs_match_in_progress, cogs_match_started_at, last_postex_sync_at")
  .eq("store_id", SHOP)
  .single();
console.log(JSON.stringify(store, null, 2));
