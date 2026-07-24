import { createClient } from "@supabase/supabase-js";
import { retroactiveCOGSMatch } from "../app/lib/sync.server.js";

const SHOP = "the-trendy-homes-pk.myshopify.com";
const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
await sb.rpc("set_app_store", { store: SHOP });

console.log("Clearing stuck lock...");
const { data: cleared, error: clearErr } = await sb
  .from("stores")
  .update({ cogs_match_in_progress: false })
  .eq("store_id", SHOP)
  .select("store_id, cogs_match_in_progress");
console.log("cleared:", cleared, clearErr?.message ?? "");

console.log("\nRunning retroactiveCOGSMatch...");
const stats = await retroactiveCOGSMatch(sb, SHOP);
console.log("stats:", JSON.stringify(stats, null, 2));

const { count } = await sb
  .from("orders")
  .select("id", { count: "exact", head: true })
  .eq("store_id", SHOP)
  .eq("cogs_match_source", "none");
console.log("\nRemaining orders with cogs_match_source='none':", count);
