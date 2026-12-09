// Read-only health snapshot for the-trendy-homes: store row, sync freshness,
// Meta connections, CAPI delivery + visitor activity, Shopify session.
import { createClient } from "@supabase/supabase-js";

const SHOP = "the-trendy-homes-pk.myshopify.com";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const show = (label, { data, error, count }) => console.log(`\n== ${label}`, error ? `ERROR ${error.message}` : (count ?? ""), data ?? "");

const { data: stores, error: se } = await sb.from("stores").select("*");
if (se) console.log("stores error", se.message);
for (const s of stores ?? []) {
  const redacted = Object.fromEntries(Object.entries(s).map(([k, v]) =>
    [k, /token|secret|key/i.test(k) && v ? `<set, ${String(v).length} chars>` : v]));
  console.log("\n== store", s.store_id); console.log(redacted);
}

show("pixel connection", await sb.from("meta_pixel_connections")
  .select("store_id,status,status_reason,dataset_id,web_pixel_id,last_event_sent_at,updated_at").eq("store_id", SHOP));
show("latest orders (by created)", await sb.from("orders")
  .select("order_ref_number,order_date,transaction_date,order_status,updated_at").eq("store_id", SHOP)
  .order("transaction_date", { ascending: false }).limit(5));
show("latest order updates", await sb.from("orders")
  .select("order_ref_number,order_status,updated_at").eq("store_id", SHOP)
  .order("updated_at", { ascending: false }).limit(3));
show("latest ad_spend", await sb.from("ad_spend").select("spend_date,amount").eq("store_id", SHOP)
  .order("spend_date", { ascending: false }).limit(6));
show("latest CAPI deliveries", await sb.from("capi_delivery_log")
  .select("event_name,sent_at,status,error_msg").eq("store_id", SHOP).order("sent_at", { ascending: false }).limit(6));
show("capi retries pending", await sb.from("capi_retries").select("*", { count: "exact", head: true }).eq("store_id", SHOP));
show("latest visitor events", await sb.from("visitor_events").select("event_name,occurred_at").eq("store_id", SHOP)
  .order("occurred_at", { ascending: false }).limit(3));
const { data: sess, error: sessErr } = await sb.from("shopify_sessions").select("id,shop,isOnline,scope,expires").eq("shop", SHOP);
console.log("\n== shopify sessions", sessErr?.message ?? sess);
