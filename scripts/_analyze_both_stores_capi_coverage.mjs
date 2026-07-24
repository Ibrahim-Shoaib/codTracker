// Throwaway analysis (2026-07-13): ad-tracking health for both real stores +
// order-by-order CAPI coverage: every Shopify order (30d, Admin API) vs
// order_attribution.capi_sent_at (authoritative) + capi_delivery_log.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const SHOPS = ['the-trendy-homes-pk.myshopify.com', '0rq01u-da.myshopify.com'];
const D30 = new Date(Date.now() - 30 * 864e5).toISOString();
const D7 = new Date(Date.now() - 7 * 864e5).toISOString();

async function fetchAllShopifyOrders(shop, token) {
  const orders = [];
  let url = `https://${shop}/admin/api/2025-10/orders.json?status=any&limit=250&created_at_min=${encodeURIComponent(D30)}&fields=id,name,created_at,total_price,currency,financial_status,cancelled_at,source_name,landing_site,note_attributes,customer`;
  while (url) {
    const res = await fetch(url, { headers: { 'X-Shopify-Access-Token': token } });
    if (!res.ok) throw new Error(`${shop} orders.json ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    orders.push(...(j.orders ?? []));
    const link = res.headers.get('link');
    const m = link && link.match(/<([^>]+)>;\s*rel="next"/);
    url = m ? m[1] : null;
  }
  return orders;
}

for (const shop of SHOPS) {
  console.log(`\n\n########## ${shop} ##########`);

  // connection health
  const { data: conns } = await sb.from('meta_pixel_connections').select('status,status_reason,dataset_id,web_pixel_id,last_event_sent_at,connected_at,last_health_check').eq('store_id', shop);
  console.log('connection:', JSON.stringify(conns?.[0] ?? null));

  // offline token
  const { data: sess } = await sb.from('shopify_sessions').select('accessToken,expires').eq('shop', shop).eq('isOnline', false).limit(1);
  const token = sess?.[0]?.accessToken;
  if (!token) { console.log('NO offline session token — cannot pull Shopify orders'); continue; }

  let orders;
  try { orders = await fetchAllShopifyOrders(shop, token); }
  catch (e) { console.log('Shopify fetch failed:', e.message); continue; }
  console.log(`Shopify orders last 30d: ${orders.length}`);

  // attribution rows
  const { data: attrs } = await sb.from('order_attribution').select('shopify_order_id,channel,visitor_id,capi_sent_at,attributed_at').eq('store_id', shop).limit(10000);
  const attrMap = new Map((attrs ?? []).map(a => [String(a.shopify_order_id), a]));

  // delivery log purchase event_ids (subject to 500-row cap)
  const { data: logs } = await sb.from('capi_delivery_log').select('event_id,event_name,status,sent_at,error_msg').eq('store_id', shop).limit(2000);
  const logByEventId = new Map();
  for (const l of logs ?? []) {
    const prev = logByEventId.get(l.event_id);
    if (!prev || l.status === 'sent') logByEventId.set(l.event_id, l);
  }

  let sent = 0, viaLogOnly = 0;
  const missSent = [], noAttr = [], chan = {}, cancelled = [];
  for (const o of orders) {
    if (o.cancelled_at) cancelled.push(o);
    const a = attrMap.get(String(o.id));
    const log = logByEventId.get(`purchase:${shop}:${o.id}`);
    if (a) chan[a.channel] = (chan[a.channel] ?? 0) + 1;
    if (a?.capi_sent_at) { sent++; continue; }
    if (log?.status === 'sent') { viaLogOnly++; continue; }
    if (a) missSent.push({ o, a, log });
    else noAttr.push({ o, log });
  }
  console.log(`\nCAPI Purchase coverage: sent(attr)=${sent}  sent(log-only)=${viaLogOnly}  attr-but-not-sent=${missSent.length}  no-attr-row=${noAttr.length}  total=${orders.length} (cancelled among them: ${cancelled.length})`);
  console.log('channel attribution:', chan);

  const show = (list, label) => {
    if (!list.length) return;
    console.log(`-- ${label} (${list.length}, first 20):`);
    for (const { o, a, log } of list.slice(0, 20))
      console.log(`   ${o.name}  id=${o.id}  ${o.created_at}  ${o.total_price} ${o.currency}  src=${o.source_name}  cancelled=${!!o.cancelled_at}  attrChannel=${a?.channel ?? '-'}  log=${log ? log.status + (log.error_msg ? ':' + String(log.error_msg).slice(0, 80) : '') : 'none'}`);
    const byDay = {};
    for (const { o } of list) { const d = o.created_at.slice(0, 10); byDay[d] = (byDay[d] ?? 0) + 1; }
    console.log('   by day:', JSON.stringify(byDay));
  };
  show(missSent, 'attributed but capi_sent_at NULL & no sent log');
  show(noAttr, 'NO attribution row & no sent log');

  // delivery log summary 7d
  const lc = {};
  for (const l of (logs ?? []).filter(l => l.sent_at >= D7)) { const k = `${l.event_name}/${l.status}`; lc[k] = (lc[k] ?? 0) + 1; }
  console.log('capi_delivery_log 7d:', lc);
  const fails = (logs ?? []).filter(l => l.status !== 'sent' && l.sent_at >= D7).slice(0, 5);
  for (const f of fails) console.log(`   non-sent: ${f.event_name} ${f.status} ${f.sent_at} ${String(f.error_msg).slice(0, 140)}`);

  const { count: rc } = await sb.from('capi_retries').select('*', { count: 'exact', head: true }).eq('store_id', shop);
  console.log('capi_retries pending:', rc);

  // visitor_events 7d
  const { data: ve } = await sb.from('visitor_events').select('event_name').eq('store_id', shop).gte('occurred_at', D7).limit(10000);
  const vc = {};
  for (const v of ve ?? []) vc[v.event_name] = (vc[v.event_name] ?? 0) + 1;
  console.log(`visitor_events 7d (${ve?.length ?? 0}):`, vc);

  // EMQ
  const { data: emq } = await sb.from('emq_snapshots').select('captured_at,overall_emq,per_event').eq('store_id', shop).order('captured_at', { ascending: false }).limit(1);
  if (emq?.length) console.log(`EMQ proxy ${emq[0].captured_at}: overall=${emq[0].overall_emq} per_event=${JSON.stringify(emq[0].per_event)}`);
}
console.log('\nDONE');
