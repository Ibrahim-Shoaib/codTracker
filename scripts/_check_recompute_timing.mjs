import { createClient } from "@supabase/supabase-js";

const SHOP = "the-trendy-homes-pk.myshopify.com";
const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
await sb.rpc("set_app_store", { store: SHOP });

const { data: order } = await sb
  .from("orders")
  .select("id, order_ref_number, transaction_date, created_at, updated_at, cogs_match_source, line_items")
  .eq("store_id", SHOP)
  .eq("order_ref_number", "9897")
  .single();
console.log("Order 9897:", JSON.stringify(order, null, 2));

const { data: cost } = await sb
  .from("product_costs")
  .select("*")
  .eq("store_id", SHOP)
  .eq("shopify_variant_id", "48929939456316");
console.log("\nCost row for variant 48929939456316:", JSON.stringify(cost, null, 2));
