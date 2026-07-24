import { createClient } from "@supabase/supabase-js";

const SHOP = "the-trendy-homes-pk.myshopify.com";
const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
await sb.rpc("set_app_store", { store: SHOP });

const { data: orders, count } = await sb
  .from("orders")
  .select("id, order_ref_number, transaction_date, invoice_payment, cogs_total, cogs_matched, cogs_match_source, line_items, order_detail", { count: "exact" })
  .eq("store_id", SHOP)
  .eq("cogs_match_source", "none")
  .order("transaction_date", { ascending: false });

console.log(`Total orders with cogs_match_source='none': ${count}\n`);

for (const o of orders ?? []) {
  const lineItems = o.line_items ?? o.order_detail ?? [];
  const itemTitles = (Array.isArray(lineItems) ? lineItems : []).map((it) => {
    return `${it.title ?? it.product_title ?? it.name ?? "?"} / ${it.variant_title ?? "?"} (sku=${it.sku ?? "none"}, product_id=${it.product_id ?? it.shopify_product_id ?? "?"}, variant_id=${it.variant_id ?? it.shopify_variant_id ?? "?"})`;
  });
  console.log(`Order ${o.order_ref_number ?? o.id} | ${o.transaction_date} | rev=${o.invoice_payment} | cogs_total=${o.cogs_total}`);
  if (itemTitles.length) {
    for (const t of itemTitles) console.log(`   - ${t}`);
  } else {
    console.log(`   (raw line_items: ${JSON.stringify(lineItems).slice(0, 300)})`);
  }
}

console.log("\n═══ CHECKING product_costs FOR THESE VARIANT/PRODUCT IDS ═══\n");
const variantIds = new Set();
const productIds = new Set();
for (const o of orders ?? []) {
  const lineItems = o.line_items ?? o.order_detail ?? [];
  for (const it of (Array.isArray(lineItems) ? lineItems : [])) {
    if (it.variant_id) variantIds.add(String(it.variant_id));
    if (it.product_id) productIds.add(String(it.product_id));
  }
}
console.log("Distinct product_ids in missing orders:", [...productIds]);

const { data: costs, error: costErr } = await sb
  .from("product_costs")
  .select("shopify_product_id, shopify_variant_id, sku, product_title, variant_title, unit_cost")
  .eq("store_id", SHOP)
  .in("shopify_product_id", [...productIds]);

console.log("product_costs rows matching these product_ids:", costs?.length, costErr?.message ?? "");
for (const c of costs ?? []) console.log(" ", JSON.stringify(c));

const { count: totalCosts } = await sb
  .from("product_costs")
  .select("shopify_product_id", { count: "exact", head: true })
  .eq("store_id", SHOP);
console.log("\nTotal product_costs rows for store:", totalCosts);
