// One-off: 2026-12-07 ad spend was captured mid-day (17:02 PKT) just before
// the production outage and never finalized. Re-pull the closed day from Meta.
import { createClient } from "@supabase/supabase-js";
import { fetchSpendInStoreCurrency } from "../app/lib/meta.server.js";
import { decryptMaybe } from "../app/lib/crypto.server.js";
const SHOP = "the-trendy-homes-pk.myshopify.com", DAY = "2026-12-07";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: s } = await sb.from("stores").select("*").eq("store_id", SHOP).single();
const amount = await fetchSpendInStoreCurrency({
  accessToken: decryptMaybe(s.meta_access_token), adAccountId: s.meta_ad_account_id,
  sinceDate: DAY, untilDate: DAY, accountCurrency: s.meta_ad_account_currency, storeCurrency: s.currency,
});
console.log("Meta final spend for", DAY, "=", amount);
if (!(amount >= 2026.25)) throw new Error("unexpected: final spend lower than the mid-day capture — not writing");
const { error } = await sb.from("ad_spend").upsert(
  { store_id: SHOP, spend_date: DAY, amount, source: "meta", updated_at: new Date().toISOString() },
  { onConflict: "store_id,spend_date" });
console.log(error ? `upsert failed: ${error.message}` : "upserted");
