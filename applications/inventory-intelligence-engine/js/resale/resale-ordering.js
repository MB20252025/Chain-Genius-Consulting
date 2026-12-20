/* Reseller replenishment: products bought for resale (owner brief 13 Dec 2026, section 2).
 *
 * A SEPARATE analysis. It reads the engine's finished-product results (R.fg) and the customer's purchase-order lines for
 * products (sheet 'Resale Purchase Orders', written by the portal when the business buys and sells finished products only). It
 * changes no engine result, no approved calculation and no material ordering rule: the engine never sees these lines, and the
 * material rule (mrpCalc, "order at safety stock", 7 Dec 2026) is untouched.
 *
 * The ordering rule is the bought-in product rule already reviewed in shadow (js/shadow/fg-buyby-shadow.js, revision 2, owner
 * approval 11 Dec 2026), which mirrors the approved material rule, with the reseller's own purchase orders supplying what the
 * shadow had to assume:
 *   - scope: finished products with no bill of materials (bought in);
 *   - act-by days = days until projected stock reaches the safety stock in use, minus the lead time; the engine's even daily
 *     demand (x.d), available stock (x.av) and safety stock (x.ssU);
 *   - open purchase orders count on their expected receipt dates: promised date + the supplier's median slip (received - promised)
 *     over orders received in the 182 days before the snapshot, floored at 0 (as for materials). An order already past its date
 *     counts from today and is listed separately as overdue, because the projection depends on it arriving;
 *   - lead time: measured from the business's own orders (median of received - ordered over the last 365 days: the product's own
 *     when it has 2 or more, otherwise the supplier's when it has 3 or more), else the supplier's stated lead time, else the
 *     engine's lead time. An assumed lead time is said on the row and caps data confidence at Medium;
 *   - suggested quantity = one review period of demand (default 1 month) + safety stock - available - open orders, rounded up;
 *     value = quantity x recorded cost, or null (never £0) when the cost is unknown. A suggestion only: nothing is ordered;
 *   - status thresholds as for materials: act-by today or passed = Act now; 1-7 days = Act this week; 8-14 = Monitor.
 * Supplier delivery (on-time share, median days late, short deliveries) and on-order reconciliation come from the same lines.
 * Missing inputs make a product Not assessed, with the reason. Nothing is estimated in their place. */
(function (G) {
  'use strict';
  const DAY = 864e5, DPM = 365 / 12, fin = v => typeof v === 'number' && isFinite(v);
  const median = a => { const s = a.filter(fin).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const toTime = v => { if (v == null || v === '') return null; if (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]') { const t = +v; return isFinite(t) ? t : null; }
    if (typeof v === 'number' && isFinite(v) && v > 20000 && v < 80000) return Math.round((v - 25569) * DAY); // an Excel serial date
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
  const num = v => (v == null || v === '' ? null : fin(+v) ? +v : null);
  const DONE = /^(received|closed|complete|completed|fully received|delivered|invoiced)$/i, VOID = /^(cancel.*|rejected|void|deleted)$/i;
  const daysToSS = (av, d, thr, rec) => { let stock = av, t = 0; for (const r of rec) { const tout = t + (stock - thr) / d; if (tout < r.t) return Math.max(t, tout); stock -= d * (r.t - t); t = r.t; stock += r.q; } return Math.max(t, t + (stock - thr) / d); };
  /* Stock-out before replenishment (19 Dec 2026). Day by day over the lead time (the earliest a NEW order could arrive), stock
     falls by the daily sales rate and rises when an open order arrives on its expected date (due date plus the supplier's usual
     lateness, as above). Days with no stock in that window cannot be fixed by ordering now: only by bringing an open order
     forward or finding stock elsewhere. Lost sales are counted, not back-ordered. When each of the last 3 months sold 30% or
     more above the plan, the recent rate is used, because the plan would understate the risk. Changes no status or quantity. */
  /* Sales in each of the last 3 months 40% or more below the 12-month plan (19 Dec 2026): the suggested quantity is still worked
     out from the plan, as approved, but the finding warns before buying for demand that has gone. */
  function salesShift(x) { const h = (x.h || []).filter(v => typeof v === 'number' && isFinite(v)), l3 = h.slice(-3);
    if (l3.length < 3 || !(x.m > 0)) return {}; const a = (l3[0] + l3[1] + l3[2]) / 3;
    return a <= 0.6 * x.m && l3.every(v => v < x.m) ? { salesFallen: true, recentMonthly: Math.round(a * 10) / 10 } : {}; }
  function gapProjection(x, rec, lt) {
    const h = (x.h || []).filter(v => typeof v === 'number' && isFinite(v)), last3 = h.slice(-3), plan = x.d, avg3 = last3.length === 3 ? (last3[0] + last3[1] + last3[2]) / 3 : null;
    const recent = avg3 != null && x.m > 0 && last3.every(v => v > x.m) && avg3 >= 1.3 * x.m ? avg3 / 30.4 : null;
    const useRecent = recent != null && recent > plan, d = useRecent ? recent : plan, H = Math.ceil(lt);
    if (!(d > 0) || !(H > 0) || !(typeof x.av === 'number' && isFinite(x.av))) return {};
    let st = x.av, out = 0, first = null, short = 0; const arr = rec.slice().sort((a, b) => a.t - b.t);
    for (let t = 0; t < H; t++) { for (const r of arr) if (r.t >= t && r.t < t + 1 && r.q != null) st += r.q;
      if (st >= d) { st -= d; continue; } out++; short += d - Math.max(st, 0); if (first == null) first = t; st = 0; }
    if (!out) return { gapDays: 0, rateBasis: useRecent ? 'recent' : 'plan' };
    const next = arr.find(r => r.t >= first);
    return { gapDays: out, gapFirstDay: first, gapUnits: Math.round(short), gapNextArrivalDay: next ? Math.round(next.t) : null, rateBasis: useRecent ? 'recent' : 'plan', gapRate: Math.round(d * 30.4 * 10) / 10,
      gapSalesGBP: typeof x.price === 'number' && x.price > 0 ? Math.round(short * x.price) : null };
  }
  /* Supplier links from the product list (owner approval 13 Dec 2026): a shop with no purchase orders still has supplier lead
     times in its supplier list, but nothing links a product to its supplier. A clearly named supplier column in the product
     list ("Supplier", "Supplier code", "Vendor"...) provides that link. It goes to its own sheet, read only by this module (the
     engine never reads it), and is used only when no purchase order measures the lead time. Every row says where its lead
     time came from; a supplier the supplier list does not know, or one without a stated lead time, is reported, never guessed. */
  const APPROVAL_SHEET = 'Resale Supplier Approval', SUPPLIER_SHEET = 'Resale Product Suppliers', SUPPLIER_COL = /^\s*(default |main |preferred |primary )?(supplier|vendor)( code| id| ref| reference| no\.?| number| name)?\s*$/i;
  const SHEET = 'Resale Purchase Orders', HEADER = ['PO_ID', 'Supplier_ID', 'SKU', 'Order_Date', 'Promised_Date', 'Received_Date', 'Ordered_Qty', 'Received_Qty', 'Unit_Cost_GBP', 'PO_Status'];

  /* the purchase-order lines as SCIE names them (from the matching), for products; Material_ID holds the product code */
  function lines(rows) {
    return (rows || []).map(r => ({ po: r.PO_ID == null ? '' : String(r.PO_ID).trim(), sup: r.Supplier_ID == null ? '' : String(r.Supplier_ID).trim(), sku: String(r.SKU != null ? r.SKU : r.Material_ID != null ? r.Material_ID : '').trim(),
      od: toTime(r.Order_Date), due: toTime(r.Promised_Date), rec: toTime(r.Received_Date), q: num(r.Ordered_Qty), rq: num(r.Received_Qty), cost: num(r.Unit_Cost_GBP), status: r.PO_Status == null ? '' : String(r.PO_Status).trim() }))
      .filter(l => l.sku);
  }
  // the customer's answer on an old open order, recorded on the matching screen (20 Dec 2026)
  const answerOf = st => /customer confirmed still coming/i.test(st || '') ? 'coming' : /customer unsure/i.test(st || '') ? 'unsure' : null;
  const state = l => VOID.test(l.status) ? 'cancelled' : DONE.test(l.status) || (!l.status && l.rec != null) ? 'received' : 'open';

  function analyse(res, poRows, opts) {
    opts = opts || {};
    /* the stock date: the engine's, else the one supplied, else the end of the last month of sales (said in the notes) */
    const lastM = (res.months || []).length ? +res.months[res.months.length - 1] : null, endM = lastM ? (() => { const d = new Date(lastM); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0); })() : null;
    const t0 = +res.snap > 0 ? +res.snap : toTime(opts.snapshot) != null ? toTime(opts.snapshot) : endM, snapNote = +res.snap > 0 ? null : toTime(opts.snapshot) != null ? 'the stock date you gave' : 'the last day of your latest month of sales (no stock date was supplied)';
    if (t0 == null) return { snapshot: null, products: 0, lines: 0, linesUnmatched: 0, openLines: 0, rows: [], suppliers: [], recon: [], intoExcess: [], overdue: [], findings: [], notAssessed: 'No stock date and no sales months: the reseller analysis needs one of them.' };
    const REV = Math.min(12, Math.max(0.25, opts.reviewMonths || 1)), stated = opts.supplierLead || {}, names = opts.supplierNames || {}, linked = opts.productSupplier || {};
    /* a product-list supplier value: the supplier's code, or (if not a code) its name in the supplier list */
    const byName = new Map(Object.entries(names).filter(([, v]) => v != null).map(([k, v]) => [String(v).trim().toLowerCase(), k]));
    const resolve = v => { if (v == null || String(v).trim() === '') return null; const t = String(v).trim(); return Object.prototype.hasOwnProperty.call(stated, t) || Object.prototype.hasOwnProperty.call(names, t) ? t : byName.get(t.toLowerCase()) || null; };
    const links = { fromProductList: 0, unknown: [], noLeadTime: [] };
    const said = id => { const v = stated[id]; return v == null || String(v).trim() === '' || !(+v >= 0) ? null : +v; }; // a blank stated lead time is missing, never 0 days
    const made = new Set(Object.values(res.bom || {}).flat().map(b => b && b.SKU).filter(Boolean));
    const fg = (res.fg || []).filter(x => !made.has(x.id)), byId = new Map(fg.map(x => [x.id, x]));
    const L = lines(poRows).map(l => Object.assign(l, { st: state(l) }));
    const known = L.filter(l => byId.has(l.sku)), unknown = L.filter(l => !byId.has(l.sku));
    const recd = known.filter(l => l.st === 'received' && l.rec != null);
    /* supplier slip (182 days, as for materials) and delivery performance (365 days) */
    const sup = {};
    for (const l of recd) { const s = sup[l.sup] || (sup[l.sup] = { id: l.sup, slip: [], late: 0, late3: 0, n: 0, short: 0, lt: [], ltR: [], ltP: [], qn: 0, sh: 0 }), age = (t0 - l.rec) / DAY;
      if (age < 0 || age > 365) continue;
      if (l.due != null) { const dl = Math.round((l.rec - l.due) / DAY); if (age <= 182) s.slip.push(dl); s.n++; if (dl > 0) s.late++; if (dl > 3) s.late3++; }
      if (l.q != null && l.rq != null && l.rq < l.q) s.short++;
      if (l.q != null && l.rq != null) { s.qn++; if (l.rq < l.q) s.sh++; } // every received line with both quantities (19 Dec 2026)
      if (l.od != null) { const d = Math.round((l.rec - l.od) / DAY); s.lt.push(d); (age <= 90 ? s.ltR : s.ltP).push(d); } }
    const p90 = a => { if (a.length < 8) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.ceil(0.9 * b.length) - 1]; };
    const suppliers = Object.values(sup).filter(s => s.n || s.lt.length).map(s => ({ id: s.id, name: names[s.id] || null, orders: s.n, onTimePct: s.n ? Math.round((s.n - s.late) / s.n * 100) : null, late3Pct: s.n ? Math.round(s.late3 / s.n * 100) : null,
      medianDaysLate: median(s.slip), slipUsed: Math.max(0, median(s.slip) || 0), shortPct: s.n ? Math.round(s.short / s.n * 100) : null, medianLeadDays: median(s.lt), statedLeadDays: said(s.id),
      // supplier performance from receipts (19 Dec 2026): how many lead times were measured, their spread, and the last 90 days against the 9 months before
      leadN: s.lt.length, p90LeadDays: p90(s.lt), recentN: s.ltR.length, recentMedianLeadDays: s.ltR.length >= 4 ? median(s.ltR) : null, priorN: s.ltP.length, priorMedianLeadDays: s.ltP.length >= 4 ? median(s.ltP) : null,
      qtyLines: s.qn, shortLines: s.sh }))
      .sort((a, b) => (a.late3Pct == null) - (b.late3Pct == null) || b.late3Pct - a.late3Pct);
    const supById = new Map(suppliers.map(s => [s.id, s]));
    /* the product's supplier: the one on its latest order */
    const lastSup = {}; known.slice().sort((a, b) => (a.od || 0) - (b.od || 0)).forEach(l => { if (l.sup) lastSup[l.sku] = l.sup; });
    const prodLT = {}; recd.forEach(l => { if (l.od != null && (t0 - l.rec) / DAY <= 365 && l.rec >= l.od) (prodLT[l.sku] || (prodLT[l.sku] = [])).push(Math.round((l.rec - l.od) / DAY)); });
    /* open orders: outstanding quantity on its expected date */
    const open = known.filter(l => l.st === 'open').map(l => { const out = l.q == null ? null : Math.max(0, l.q - (l.rq || 0)), s = supById.get(l.sup), slip = s ? s.slipUsed : 0;
      const exp = l.due != null ? l.due + slip * DAY : null;
      return Object.assign({}, l, { out, expected: exp, overdue: l.due != null && l.due < t0, daysOverdue: l.due != null && l.due < t0 ? Math.round((t0 - l.due) / DAY) : 0 }); })
      .filter(l => l.out == null || l.out > 0);
    const openBy = {}; open.forEach(l => (openBy[l.sku] || (openBy[l.sku] = [])).push(l));
    const lastCost = {}; known.slice().sort((a, b) => (a.od || 0) - (b.od || 0)).forEach(l => { if (l.cost != null && l.cost >= 0) lastCost[l.sku] = l.cost; });
    const costOf = x => (fin(x.cost) ? { v: x.cost, from: 'recorded cost' } : fin(lastCost[x.id]) ? { v: lastCost[x.id], from: 'latest purchase price' } : { v: null, from: null });
    const rows = fg.map(x => {
      const mine = openBy[x.id] || [], s = lastSup[x.id] ? supById.get(lastSup[x.id]) : null, pm = prodLT[x.id] || [];
      let lt = null, ltSource = null, assumed = false;
      if (pm.length >= 2) { lt = median(pm); ltSource = `measured from ${pm.length} of your orders for this product`; }
      else if (s && s.medianLeadDays != null && s.orders >= 3) { lt = s.medianLeadDays; ltSource = `measured from ${s.orders} orders from ${s.name || s.id}`; }
      else if (lastSup[x.id] && said(lastSup[x.id]) != null) { lt = said(lastSup[x.id]); ltSource = 'the supplier\'s stated lead time'; }
      else if (!lastSup[x.id] && linked[x.id] != null && String(linked[x.id]).trim() !== '') { const sid = resolve(linked[x.id]);
        if (sid && said(sid) != null) { lt = said(sid); ltSource = `${names[sid] || sid}'s stated lead time (supplier list), linked to this product by your product list`; links.fromProductList++; }
        else if (sid) links.noLeadTime.push(x.id); else links.unknown.push(x.id); }
      if (lt == null && fin(x.lt)) { lt = x.lt; ltSource = x.ltSrc || 'the engine\'s lead time'; assumed = /^Assumed/i.test(String(x.ltSrc || '')); }
      const badOpen = mine.filter(l => l.out == null || l.expected == null);
      const miss = [[x.d, 'no sales rate'], [lt, 'no lead time'], [x.av, 'available stock unknown'], [x.ssU, 'no safety stock recorded']].filter(q => !fin(q[0]) || (q[1] === 'no sales rate' && !(q[0] > 0))).map(q => q[1]);
      if (badOpen.length) miss.push(`${badOpen.length} open order${badOpen.length > 1 ? 's' : ''} without a quantity or due date`);
      const base = { id: x.id, name: x.name, supplier: lastSup[x.id] || null, av: fin(x.av) ? x.av : null, risk: x.cat || null, sev: fin(x.sev) ? x.sev : null, cls: x.cls || null, openOrders: mine.length, overdueOrders: mine.filter(l => l.overdue).length };
      if (miss.length) return Object.assign(base, { status: 'Not assessed', why: miss.join('; '), tier: null, qty: null, valueGBP: null, lt, ltSource, ltAssumed: assumed, conf: null });
      const rec = mine.map(l => ({ t: Math.max(0, (l.expected - t0) / DAY), q: l.out })).sort((a, b) => a.t - b.t), onOrder = rec.reduce((q, r) => q + r.q, 0);
      const ob = daysToSS(x.av, x.d, x.ssU, rec) - lt, net = Math.max(0, x.m * REV + x.ssU - x.av - onOrder), qty = net > 0 ? Math.ceil(net) : 0;
      const status = ob <= 0 ? 'Act now' : ob <= 7 ? 'Act this week' : ob <= 14 ? 'Monitor' : net <= 0 ? 'Covered' : 'Plan';
      const urgent = status === 'Act now' || status === 'Act this week' || status === 'Monitor';
      const lateFirst = urgent && !(qty > 0) ? rec.filter(r => r.t > ob + lt) : [];
      const action = !urgent ? (status === 'Covered' ? 'Open orders and stock cover the next review period' : 'No action yet') : qty > 0 ? 'Place a new order' : lateFirst.length ? 'Bring an open order forward' : 'Review: no new quantity needed';
      return Object.assign(base, { status, tier: urgent ? status : null, actByDays: Math.round(ob * 10) / 10, actByDate: new Date(t0 + Math.max(0, ob) * DAY).toISOString().slice(0, 10), onOrder, qty,
        valueGBP: qty > 0 ? (costOf(x).v != null ? Math.round(qty * costOf(x).v * 100) / 100 : null) : 0, costFrom: qty > 0 ? costOf(x).from : null, lt: Math.round(lt * 10) / 10, ltSource, ltAssumed: assumed, action,
        conf: assumed ? ({ High: 'Medium' }[x.conf] || x.conf || null) : (x.conf || null), reviewMonths: REV,
        wording: urgent ? (fin(x.sev) && x.sev >= 2 ? 'At risk: order now' : 'Reorder now to stay above safety stock') : null },
        gapProjection(x, rec, lt), salesShift(x),
        // what is at stake in the old-orders question: does the product run out within the lead time if its lines over 60 days late are not coming?
        mine.some(l => l.daysOverdue > 60 && answerOf(l.status) !== 'coming') ? { runsOutIfOldNotComing: (gapProjection(x, mine.filter(l => l.daysOverdue <= 60 || answerOf(l.status) === 'coming').map(l => ({ t: Math.max(0, (l.expected - t0) / DAY), q: l.out })), lt).gapDays || 0) > 0 } : {});
    });
    /* on-order in the stock list against outstanding open orders */
    const recon = fg.filter(x => fin(x.ooI)).map(x => { const po = (openBy[x.id] || []).reduce((q, l) => q + (l.out || 0), 0); return { id: x.id, name: x.name, stockList: x.ooI, openOrders: po, diff: x.ooI - po }; })
      .filter(r => Math.abs(r.diff) > Math.max(1, 0.05 * Math.max(r.stockList, r.openOrders)));
    const intoExcess = open.filter(l => { const x = byId.get(l.sku); return x && /excess|obsolete/i.test(String(x.cls || '')); })
      .map(l => { const x = byId.get(l.sku); return { po: l.po, id: l.sku, name: x.name, cls: x.cls, qty: l.out, valueGBP: l.out != null && fin(l.cost != null ? l.cost : x.cost) ? Math.round(l.out * (l.cost != null ? l.cost : x.cost) * 100) / 100 : null }; });
    const overdue = open.filter(l => l.overdue).map(l => ({ po: l.po, supplier: l.sup, supplierName: names[l.sup] || null, id: l.sku, name: (byId.get(l.sku) || {}).name || '', due: new Date(l.due).toISOString().slice(0, 10), daysOverdue: l.daysOverdue, qty: l.out, answer: answerOf(l.status),
      valueGBP: l.out != null && fin(l.cost != null ? l.cost : (byId.get(l.sku) || {}).cost) ? Math.round(l.out * (l.cost != null ? l.cost : byId.get(l.sku).cost) * 100) / 100 : null })).sort((a, b) => b.daysOverdue - a.daysOverdue);
    const confirmedNotComing = L.filter(l => /customer confirmed not coming/i.test(l.status)).length; // the customer's answer on the matching screen
    /* Sourcing (20 Dec 2026): which suppliers each product was bought from in the last 12 months, each supplier's share of that
       spend, and the product's yearly sales value at selling price. Used for supplier dependency and the exposure summary. */
    const yr = known.filter(l => l.od != null && (t0 - l.od) / DAY <= 365 && l.sup), srcOf = {}, spend = {};
    yr.forEach(l => { (srcOf[l.sku] || (srcOf[l.sku] = new Set())).add(l.sup); if (l.q != null && l.cost != null) spend[l.sup] = (spend[l.sup] || 0) + l.q * l.cost; });
    const spendAll = Object.values(spend).reduce((a, b) => a + b, 0);
    suppliers.forEach(s => { s.spend12 = spend[s.id] != null ? Math.round(spend[s.id]) : null; s.spendShare = spendAll > 0 && spend[s.id] != null ? Math.round(1000 * spend[s.id] / spendAll) / 10 : null; });
    rows.forEach(r => { const x = byId.get(r.id) || {}, src = srcOf[r.id]; r.sources = src ? src.size : 0; r.onlySupplier = src && src.size === 1 ? [...src][0] : null;
      r.salesYearGBP = fin(x.m) && fin(x.price) && x.price > 0 ? Math.round(x.m * 12 * x.price) : null; });
    /* Alternative suppliers (20 Dec 2026): a product's other suppliers, from the product list's alternative-supplier column(s) and
       from suppliers that delivered it more than 12 months ago. An alternative is counted as APPROVED (usable) only when the supplier
       list records it as approved, or it is listed as an alternative AND has supplied this product before; never when the supplier
       list marks it inactive or not approved, when it is also often late, or when SCIE cannot find it. Anything else is UNCONFIRMED:
       reported, never relied on. Nothing changes the reorder dates or quantities. */
    const altIn = opts.productAlternatives || {}, appr = opts.supplierApproved || {}, act = opts.supplierActive || {}, perf = new Map(suppliers.map(s => [s.id, s])), everOf = {};
    known.forEach(l => { if (l.sup) (everOf[l.sku] || (everOf[l.sku] = new Set())).add(l.sup); });
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), knownSup = id => has(names, id) || has(stated, id) || perf.has(id) || has(appr, id) || has(act, id) || Object.values(everOf).some(st => st.has(id));
    let altListed = 0;
    rows.forEach(r => { const main = r.onlySupplier || resolve(linked[r.id]), cand = new Map(), raw = altIn[r.id] || [];
      if (raw.length) altListed++;
      raw.forEach(v => { const t = String(v).trim(); if (t) cand.set(resolve(t) || t, 'listed'); });
      (everOf[r.id] || new Set()).forEach(k => { if (!(srcOf[r.id] && srcOf[r.id].has(k)) && !cand.has(k)) cand.set(k, 'history'); });
      if (main) cand.delete(main); if (srcOf[r.id]) srcOf[r.id].forEach(k => { if (cand.get(k) === 'history') cand.delete(k); });
      /* (20 Dec 2026, owner's decision) four kinds, and only two are DEPENDABLE:
           listed     named in the customer's product list, not yet verified
           previous   supplied this product before (over 12 months ago), not listed: evidence only
           verified   the customer's supplier list marks it approved, or it is listed AND has supplied this product before
           approved   recorded by the consultant after review (opts.consultantApproved: { sku: { supplier: { by, at, note } } })
         never dependable: not found, inactive or not approved in the customer's own supplier list (a consultant approval cannot
         override the customer's own data); often late: dependable only if the consultant approved it, and the reason is shown. */
      const ca = (opts.consultantApproved || {})[r.id] || {};
      r.alternatives = [...cand].map(([id, from]) => { const sp = perf.get(id), used = !!(everOf[r.id] && everOf[r.id].has(id)), c = ca[id], late = sp && sp.orders >= 5 && sp.late3Pct != null && sp.late3Pct >= 20; let status, reason;
        if (!knownSup(id)) { status = 'not usable'; reason = 'not found in your supplier list or orders'; }
        else if (act[id] === false) { status = 'not usable'; reason = 'marked inactive in your supplier list'; }
        else if (appr[id] === false) { status = 'not usable'; reason = 'not approved in your supplier list'; }
        else if (c) { status = 'approved'; reason = 'approved by Chain Genius after review' + (c.note ? `: ${c.note}` : '') + (late ? ` (note: ${sp.late3Pct}% of its orders were over 3 days late)` : ''); }
        else if (late) { status = 'not usable'; reason = `also often late (${sp.late3Pct}% of orders over 3 days late)`; }
        else if (appr[id] === true) { status = 'verified'; reason = 'approved in your supplier list' + (used ? ', and has supplied this product before' : ''); }
        else if (used && from === 'listed') { status = 'verified'; reason = 'listed as an alternative, and has supplied this product before'; }
        else if (from === 'listed') { status = 'listed'; reason = 'listed as an alternative, but not recorded as approved and has not supplied this product in your orders'; }
        else { status = 'previous'; reason = 'supplied this product more than 12 months ago; not listed as an alternative or recorded as approved'; }
        return { id, name: names[id] || null, from, status, reason, dependable: status === 'verified' || status === 'approved' }; });
      // a consultant approval of a supplier the data does not show for this product at all is still listed, so it is never lost
      Object.keys(ca).filter(id => id !== main && !cand.has(id)).forEach(id => { const ok = knownSup(id) && act[id] !== false && appr[id] !== false;
        r.alternatives.push({ id, name: names[id] || null, from: 'consultant', status: ok ? 'approved' : 'not usable', reason: ok ? 'approved by Chain Genius after review' + (ca[id].note ? `: ${ca[id].note}` : '') : (!knownSup(id) ? 'approved by Chain Genius, but not found in your supplier list or orders' : 'approved by Chain Genius, but your supplier list marks it inactive or not approved'), dependable: ok }); });
      r.altDependable = r.alternatives.filter(q => q.dependable).length; r.altApproved = r.altDependable; r.mainSupplierName = main ? (names[main] || null) : null; });
    const alternatives = { productsListed: altListed, withApproved: rows.filter(r => r.altDependable > 0).length, consultantApproved: rows.reduce((n, r) => n + r.alternatives.filter(q => q.status === 'approved').length, 0), approvalRecorded: Object.keys(appr).length, activeRecorded: Object.keys(act).length };
    const out = { alternatives, confirmedNotComing, links, sheet: SHEET, snapshot: new Date(t0).toISOString().slice(0, 10), snapshotFrom: snapNote, products: fg.length, lines: L.length, linesUnmatched: unknown.length, openLines: open.length, rows, suppliers, recon, intoExcess, overdue, reviewMonths: REV };
    out.findings = findings(out);
    return out;
  }

  const money = v => (v == null ? 'unknown (no cost recorded)' : '£' + Math.round(v).toLocaleString('en-GB'));
  const sum = (a, k) => { const v = a.map(x => x[k]); return v.some(x => x == null) ? null : v.reduce((p, q) => p + q, 0); };
  const list = (a, f, n) => a.slice(0, n || 8).map(f).join('; ') + (a.length > (n || 8) ? `; and ${a.length - (n || 8)} more` : '');
  function findings(o) {
    const F = [], urgent = o.rows.filter(r => r.status === 'Act now'), week = o.rows.filter(r => r.status === 'Act this week');
    const assumedN = o.rows.filter(r => r.ltAssumed).length, conf = a => (a.some(r => r.conf === 'Low') ? 'Low' : a.some(r => r.conf === 'Medium' || r.ltAssumed) ? 'Medium' : 'High');
    if (urgent.length) F.push({ id: 'RS-REORDER-NOW', tier: 'Act now', confidence: conf(urgent), title: (() => { const nw = urgent.filter(r => r.qty > 0).length, rest = urgent.length - nw; return rest ? `${urgent.length} product${urgent.length > 1 ? 's' : ''} will reach safety stock within the lead time: ${nw} need${nw === 1 ? 's' : ''} a new order, ${rest} depend${rest === 1 ? 's' : ''} on open orders arriving in time` : `Reorder now: ${urgent.length} product${urgent.length > 1 ? 's' : ''} will reach safety stock within the lead time`; })(),
      impact: `Suggested orders ${money(sum(urgent.filter(r => r.qty > 0), 'valueGBP'))}`, affected: list(urgent, r => `${r.id} ${r.name}`),
      why: 'Stock, counting open orders on their expected dates, reaches the safety level before a new order placed today could arrive.',
      action: 'Check each product and place or bring forward orders. The quantities are suggestions (one month of sales, plus safety stock, less stock and open orders); you decide what to order.',
      evidence: list(urgent, r => `${r.id}: act by ${r.actByDate}, lead time ${r.lt} days (${r.ltSource}), ${r.qty > 0 ? 'suggested ' + r.qty : r.action.toLowerCase()}${r.salesFallen ? ` (check first: sales have fallen to ${r.recentMonthly} a month)` : ''}`, 6),
      limits: (assumedN ? `${assumedN} products use an assumed lead time; their dates are less certain.` : 'Lead times come from your own orders or your suppliers\' stated lead times.') + (urgent.some(r => !(r.qty > 0)) ? ` ${urgent.filter(r => !(r.qty > 0)).length} of these need no new quantity: their open orders cover them only if they arrive in time.` : '') + (urgent.some(r => r.salesFallen) ? ` Check ${urgent.filter(r => r.salesFallen).length === 1 ? 'one product' : urgent.filter(r => r.salesFallen).length + ' products'} before ordering: sales in each of the last 3 months were 40% or more below the 12-month average the suggested quantity is based on.` : ''), items: urgent });
    if (week.length) F.push({ id: 'RS-REORDER-WEEK', tier: 'Act this week', confidence: conf(week), title: `Reorder this week: ${week.length} product${week.length > 1 ? 's' : ''}`,
      impact: `Suggested orders ${money(sum(week.filter(r => r.qty > 0), 'valueGBP'))}`, affected: list(week, r => `${r.id} ${r.name}`), why: 'The latest date to order without falling below safety stock is within 7 days.',
      action: 'Plan these orders this week.', evidence: list(week, r => `${r.id}: act by ${r.actByDate}`, 6), limits: '', items: week });
    /* Overdue lines (19 Dec 2026): a line a few weeks late is worth chasing; one months past its due date is more likely an order
       that will not come or was never closed in the system, and chasing it is the wrong advice. Both are counted by the reorder
       dates as arriving now (unchanged), so the old ones are reported as a check on those dates. */
    const lk = x => x.po + '\u0000' + x.id, exKey = new Set(o.intoExcess.map(lk));
    /* a past-due line for a product already in excess (20 Dec 2026) is reported once, under the open orders into excess, with the
       advice to reduce or cancel it rather than chase it; its value is not counted twice */
    const STALE = 60, overExcess = o.overdue.filter(x => (x.daysOverdue <= STALE || x.answer === 'coming') && exKey.has(lk(x))), recentOver = o.overdue.filter(x => (x.daysOverdue <= STALE || x.answer === 'coming') && !exKey.has(lk(x))), stale = o.overdue.filter(x => x.daysOverdue > STALE && x.answer !== 'coming'), unsure = stale.filter(x => x.answer === 'unsure');
    if (recentOver.length) { const v = sum(recentOver, 'valueGBP'); F.push({ id: 'RS-OVERDUE', tier: 'Act now', confidence: 'High', title: `${recentOver.length} purchase order line${recentOver.length > 1 ? 's are' : ' is'} past the due date`,
      impact: `Outstanding ${money(v)}`, affected: list(recentOver, x => `${x.po} (${x.id}, ${x.daysOverdue} days late)`),
      why: 'The reorder dates above assume these orders arrive now. If they do not, the products concerned may run short sooner.',
      action: 'Chase the supplier for a delivery date, or cancel and reorder elsewhere.', evidence: list(recentOver, x => `${x.po}: due ${x.due}, ${x.qty == null ? 'quantity unknown' : x.qty + ' outstanding'}${x.answer === 'coming' ? ` (${x.daysOverdue} days late; you confirmed it is still coming)` : ''}`, 6), limits: (overExcess.length ? `${overExcess.length} more past-due line${overExcess.length > 1 ? 's are' : ' is'} for products already holding excess stock: listed under the open orders for those products, to reduce or cancel rather than chase. ` : '') + 'Based on the status and dates in your purchase-order export.', items: recentOver }); }
    if (stale.length) { const prods = new Set(stale.map(x => x.id)), oldest = Math.max(...stale.map(x => x.daysOverdue));
      F.push({ id: 'RS-OVERDUE-OLD', tier: 'Act this week', status: 'Verify first', confidence: 'High', title: unsure.length === stale.length ? `${stale.length} old purchase order line${stale.length > 1 ? 's' : ''} you are unsure about: confirm whether ${stale.length > 1 ? 'they are' : 'it is'} still coming` : `${stale.length} purchase order line${stale.length > 1 ? 's are' : ' is'} more than ${STALE} days past due: check whether ${stale.length > 1 ? 'they are' : 'it is'} still coming${unsure.length ? ` (${unsure.length} marked unsure)` : ''}`,
        impact: `${prods.size} product${prods.size > 1 ? 's count' : ' counts'} ${stale.length > 1 ? 'these lines' : 'this line'} as stock on the way` + ((k => k ? `; if they are not coming, ${k} of them would run out within the lead time` : '')(o.rows.filter(r => r.runsOutIfOldNotComing && !(r.gapDays > 0)).length)), affected: list([...prods], id => id),
        why: (unsure.length ? `You marked ${unsure.length === stale.length ? 'these' : unsure.length + ' of these'} as unsure, so SCIE keeps ${unsure.length === 1 ? 'it' : 'them'} as stock on the way, as you asked; the results below depend on ${unsure.length === 1 ? 'it' : 'them'} arriving. ` : '') + `Orders this late (up to ${oldest} days) are usually not coming, or were received or cancelled without the order being closed. SCIE counts every open line as arriving now, so if these are not coming, the reorder dates for these products are later than they should be, and some products shown as covered are not.`,
        action: 'Confirm each line with the supplier or your records: close or cancel the ones that are not coming, then run the analysis again for reliable reorder dates.',
        evidence: list(stale, x => `${x.po}: due ${x.due}, ${x.daysOverdue} days past due, ${x.qty == null ? 'quantity unknown' : x.qty + ' outstanding'}`, 6),
        limits: `The value outstanding on these lines (${money(sum(stale, 'valueGBP'))}) is what your system records, not money at risk.` + (o.confirmedNotComing ? ` You confirmed ${o.confirmedNotComing} other old line${o.confirmedNotComing === 1 ? '' : 's'} as not coming; ${o.confirmedNotComing === 1 ? 'it is' : 'they are'} left out.` : ' You can confirm which are still coming on the matching screen, and SCIE will recalculate.'), items: stale }); }
    // lines more than 60 days past due are reported once, under "check whether they are still coming", not again here
    const oldKey = new Set(o.overdue.filter(x => x.daysOverdue > 60 && x.answer !== 'coming').map(x => x.po + '\u0000' + x.id)), ix = o.intoExcess.filter(x => !oldKey.has(x.po + '\u0000' + x.id)), ixOld = o.intoExcess.length - ix.length;
    if (ix.length) F.push({ id: 'RS-ORDER-INTO-EXCESS', tier: 'Act this week', confidence: 'Medium', title: (n => `Open orders for ${n} product${n > 1 ? 's' : ''} already holding excess stock`)(new Set(ix.map(x => x.id)).size),
      impact: `On order ${money(sum(ix, 'valueGBP'))} (an upper bound, not a loss)`, affected: list(ix, x => `${x.id} ${x.name} (${x.po})`),
      why: 'These products already hold more stock than their sales need; the open orders add to it.', action: 'Ask whether the orders can be reduced, delayed or cancelled.' + (overExcess.length ? ' Lines already past due are the easiest to cancel: do not chase them.' : ''),
      evidence: list(ix, x => `${x.po}: ${x.qty} of ${x.id} (${x.cls})${(d => d ? `, ${d.daysOverdue} days past due` : '')(o.overdue.find(q => lk(q) === lk(x)))}`, 6), limits: 'Excess is SCIE\'s finished-product classification; check for planned promotions or seasonal stock.' + (ixOld ? ` ${ixOld} more line${ixOld > 1 ? 's' : ''} for products in excess ${ixOld > 1 ? 'are' : 'is'} more than 60 days past due and listed under the lines to check.` : ''), items: ix });
    const poor = o.suppliers.filter(s => s.orders >= 5 && s.late3Pct != null && s.late3Pct >= 20);
    if (poor.length) F.push({ id: 'RS-SUPPLIER-LATE', tier: 'Monitor', confidence: poor.every(s => s.orders >= 10) ? 'High' : 'Medium', title: poor.length > 1 && poor.length === o.suppliers.filter(s => s.orders >= 5).length ? `All ${poor.length} suppliers with enough orders to judge deliver more than 3 days late on at least 1 order in 5` : `${poor.length} supplier${poor.length > 1 ? 's deliver' : ' delivers'} more than 3 days late on at least 1 order in 5`,
      impact: list(poor, s => `${s.name || s.id}: ${s.late3Pct}% of orders over 3 days late`), affected: list(poor, s => s.name || s.id), why: 'Late deliveries make stock run short between orders. SCIE already allows for each supplier\'s typical delay in the dates above.',
      action: 'Raise delivery performance with these suppliers, or hold more safety stock for their products.', evidence: list(poor, s => `${s.name || s.id}: ${s.orders} orders, median ${s.medianDaysLate} days late, lead time typically ${s.medianLeadDays} days${s.p90LeadDays != null ? ' (slowest 1 in 10: ' + s.p90LeadDays + ' or more)' : ''}${(d => d.length ? `; the only source for ${d.length} product${d.length > 1 ? 's' : ''}${d.every(r => r.salesYearGBP != null) ? ` (${money(d.reduce((q, r) => q + r.salesYearGBP, 0))} a year of sales)` : ''}${(k => k ? `, ${k} of them with a dependable alternative` : '')(d.filter(r => r.altApproved > 0).length)}` : '')(o.rows.filter(r => r.onlySupplier === s.id))}${s.spendShare != null ? `, ${s.spendShare}% of purchase spend` : ''}`), limits: 'Orders received in the last 12 months.', items: poor });
    /* Supplier dependency (20 Dec 2026): products that need ordering now, bought from only one supplier in the last 12 months,
       where that supplier is often late and its slowest deliveries take much longer than its typical one. The reorder date already
       uses the typical lead time; the risk is the slow tail, with no other supplier to turn to. */
    const lateSet = new Map(poor.map(s => [s.id, s])), dep0 = o.rows.filter(r => r.tier && r.tier !== 'Monitor' && r.onlySupplier && lateSet.has(r.onlySupplier)).map(r => { const s = lateSet.get(r.onlySupplier);
      return { r, s, extra: s.p90LeadDays != null && s.medianLeadDays != null ? Math.max(0, Math.round(s.p90LeadDays - s.medianLeadDays)) : null }; }).filter(x => x.extra == null || x.extra >= 3);
    const dep = dep0.filter(x => !(x.r.altApproved > 0)), covered = dep0.filter(x => x.r.altApproved > 0), LBL = { listed: 'listed, not verified', previous: 'a previous supplier, not verified' }, altTxt = r => (r.alternatives || []).length ? `; alternative${r.alternatives.length > 1 ? 's' : ''}: ${r.alternatives.map(q => `${q.name || q.id} (${LBL[q.status] || q.reason})`).join(', ')}` : '';
    if (dep.length) F.push({ id: 'RS-DEPENDENCY-RISK', tier: 'Act this week', confidence: dep.every(x => x.s.orders >= 10) ? 'High' : 'Medium',
      title: `${dep.length} product${dep.length > 1 ? 's' : ''} to order now ${dep.length > 1 ? 'depend' : 'depends'} on a single supplier that is often late`,
      impact: (v => v != null ? `${money(v)} a year of sales on these products` : 'No other supplier used in the last 12 months')(dep.every(x => x.r.salesYearGBP != null) ? dep.reduce((q, x) => q + x.r.salesYearGBP, 0) : null),
      affected: list(dep, x => `${x.r.id} ${x.r.name || ''}`.trim()),
      why: 'The order dates allow for each supplier\'s typical delay, but these suppliers\' slow deliveries take much longer, and these products have no other supplier in your orders of the last 12 months.',
      action: 'When ordering these, allow the extra days shown or ask the supplier to confirm a delivery date; where possible, find a second supplier for them.' + (dep.some(x => x.r.alternatives.some(q => q.status === 'listed' || q.status === 'previous')) ? ' Where an alternative is shown but not verified, check it is approved and can supply before relying on it.' : ''),
      evidence: list(dep, x => `${x.r.id}: only from ${x.s.name || x.s.id} (${x.s.late3Pct}% of orders over 3 days late)${x.extra != null ? `, allow about ${x.extra} more days for a slow delivery` : ''}${altTxt(x.r)}`, 6),
      limits: 'Based on the suppliers in your purchase orders' + (o.alternatives && o.alternatives.productsListed ? ' and the alternative suppliers in your product list' : '') + '; another supplier you use outside these would not be seen.'
        + (covered.length ? ` Not included: ${covered.length} product${covered.length > 1 ? 's' : ''} with a dependable alternative supplier (${list(covered, x => `${x.r.id}: ${x.r.alternatives.filter(q => q.dependable).map(q => `${q.name || q.id}, ${q.status === 'approved' ? 'approved by Chain Genius' : 'verified'}`).join('; ')}`, 4)}).` : ''), items: dep.map(x => ({ id: x.r.id, supplier: x.s.id, extraDays: x.extra, salesYearGBP: x.r.salesYearGBP })) });
    /* Listed alternatives that cannot be relied on (20 Dec 2026): a back-up supplier the business believes it has, but which its
       own supplier list marks inactive or not approved, which is also often late, or which SCIE cannot find. Information only. */
    const altBad = o.rows.map(r => ({ r, bad: (r.alternatives || []).filter(q => q.from === 'listed' && q.status === 'not usable') })).filter(x => x.bad.length);
    if (altBad.length) F.push({ id: 'RS-ALT-CHECK', tier: 'Monitor', confidence: 'High',
      title: `${altBad.length} product${altBad.length > 1 ? 's have' : ' has'} an alternative supplier listed that cannot be relied on`,
      impact: (k => k ? `${k} of these ${k > 1 ? 'products have' : 'product has'} no other dependable supplier` : 'Each also has another dependable supplier')(altBad.filter(x => !(x.r.altApproved > 0)).length),
      affected: list(altBad, x => `${x.r.id} ${x.r.name || ''}`.trim()),
      why: 'Your product list names these as back-up suppliers, but your own data says they could not be used as they stand. A back-up that cannot supply gives no protection if the main supplier fails.',
      action: 'Update the product list, or bring the supplier back into use (approval, activation or delivery performance) before relying on it.',
      evidence: list(altBad, x => `${x.r.id}: ${x.bad.map(q => `${q.name || q.id} (${q.reason})`).join(', ')}`, 6),
      limits: 'Uses the approval and active columns of your supplier list where present, and delivery performance over the last 12 months.', items: altBad.map(x => ({ id: x.r.id, alternatives: x.bad.map(q => ({ id: q.id, reason: q.reason })) })) });
    // stock-out before replenishment: not repeated for products the engine already reports as critical (FG-CRITICAL), which are
    // summarised instead, with how many an open order rescues inside the lead time (the engine's critical rule ignores open orders)
    const gaps = o.rows.filter(r => r.gapDays > 0 && r.sev !== 3 && r.status !== 'Not assessed'), crit = o.rows.filter(r => r.sev === 3 && r.status !== 'Not assessed');
    const rescued = crit.filter(r => r.gapDays === 0 && r.openOrders > 0);
    if (gaps.length) { const units = gaps.reduce((q, r) => q + r.gapUnits, 0), val = gaps.every(r => r.gapSalesGBP != null) ? gaps.reduce((q, r) => q + r.gapSalesGBP, 0) : null, withOpen = gaps.filter(r => r.gapNextArrivalDay != null);
      F.push({ id: 'RS-STOCKOUT-GAP', tier: 'Act now', confidence: gaps.some(r => r.conf === 'Low' || r.ltAssumed) ? 'Low' : gaps.every(r => r.conf === 'High') ? 'High' : 'Medium',
        title: `${gaps.length} product${gaps.length > 1 ? 's' : ''} will run out before any new order could arrive`,
        impact: `About ${units.toLocaleString('en-GB')} units of sales at risk${val != null ? ` (about ${money(val)} at selling price)` : ''}, over ${gaps.reduce((q, r) => q + r.gapDays, 0)} product-days without stock`,
        affected: list(gaps.slice().sort((a, b) => a.gapFirstDay - b.gapFirstDay), r => `${r.id} ${r.name || ''}`.trim()),
        why: 'At the current sales rate, stock reaches zero within the lead time, before an order placed today could be delivered.' + (withOpen.length ? ` For ${withOpen.length} of them an open order is due, but after the stock runs out.` : '') + (gaps.some(r => r.rateBasis === 'recent') ? ' Some are projected at their recent, higher sales rate.' : ''),
        action: withOpen.length ? 'Ask the supplier to bring the open orders forward or deliver part early, move stock from elsewhere, or buy locally to cover the gap. Order the rest now as well (see Reorder now).' : 'Find stock to cover the gap (another supplier, a local purchase or another site) and order now (see Reorder now).',
        evidence: list(gaps.slice().sort((a, b) => a.gapFirstDay - b.gapFirstDay), r => `${r.id}: runs out in about ${r.gapFirstDay} day${r.gapFirstDay === 1 ? '' : 's'}, ${r.gapDays} day${r.gapDays === 1 ? '' : 's'} without stock${r.gapNextArrivalDay != null ? `, next delivery expected in ${r.gapNextArrivalDay} days` : ', nothing on order'}, about ${r.gapUnits} units at ${r.gapRate} a month${r.rateBasis === 'recent' ? ' (recent rate)' : ''}`, 6),
        limits: 'Expected deliveries include each supplier\'s usual lateness. Unmet demand is counted as lost, not delayed.' + (rescued.length ? ` Separately, ${rescued.length} of the ${crit.length} products SCIE's priority findings report as critical have an open order arriving before they run out.` : ''),
        items: gaps.map(r => ({ id: r.id, firstDay: r.gapFirstDay, days: r.gapDays, units: r.gapUnits, salesGBP: r.gapSalesGBP, nextArrivalDay: r.gapNextArrivalDay, rate: r.rateBasis })) }); }
    else if (rescued.length) F.push({ id: 'RS-CRITICAL-COVERED', tier: 'Monitor', confidence: 'Medium', title: `${rescued.length} of the ${crit.length} products reported as critical have an open order arriving before they run out`,
      impact: 'These need the open order to arrive on time rather than a new order', affected: list(rescued, r => `${r.id} ${r.name || ''}`.trim()),
      why: 'SCIE\'s priority findings judge critical stock without open orders. Counting the orders and their expected dates, these products do not run out within the lead time.',
      action: 'Confirm these deliveries with the supplier instead of placing duplicate orders.', evidence: list(rescued, r => `${r.id}: ${r.openOrders} open order${r.openOrders > 1 ? 's' : ''}`, 6), limits: 'Expected dates include the supplier\'s usual lateness.', items: rescued.map(r => r.id) });
    /* Supplier performance from purchase orders and goods received (19 Dec 2026). Each finding appears only when it changes what
       the business should do; none changes the reorder calculation above, which stays as approved. */
    const assessed = o.rows.filter(r => r.actByDays != null), nm = s => s.name || s.id;
    const byStated = s => assessed.filter(r => /stated lead time/.test(String(r.ltSource || '')) && (r.supplier === s.id || String(r.ltSource).startsWith(nm(s) + "'s")));
    // 1. products planned on a stated lead time the supplier's own deliveries do not meet
    const slow = o.suppliers.filter(s => s.statedLeadDays != null && s.leadN >= 5 && s.medianLeadDays >= s.statedLeadDays + 3 && s.medianLeadDays >= 1.25 * s.statedLeadDays)
      .map(s => ({ s, rows: byStated(s).map(r => ({ r, gap: s.medianLeadDays - r.lt, by: r.actByDays - (s.medianLeadDays - r.lt) })).filter(x => x.gap > 0) })).filter(x => x.rows.length);
    if (slow.length) { const all = slow.flatMap(x => x.rows), soon = all.filter(x => x.by <= 7);
      F.push({ id: 'RS-LEADTIME-STATED', tier: soon.length ? 'Act this week' : 'Monitor', confidence: slow.every(x => x.s.leadN >= 10) ? 'High' : 'Medium',
        title: `${all.length} product${all.length > 1 ? 's are' : ' is'} planned on a stated lead time that ${slow.length > 1 ? 'the suppliers\' own deliveries do' : nm(slow[0].s) + '\'s own deliveries do'} not meet`,
        impact: soon.length ? `${soon.length} would need ordering within a week if the measured lead time holds` : 'Reorder dates are later than your delivery history supports',
        affected: list(all, x => `${x.r.id} ${x.r.name}`), why: 'These products have not been ordered recently, so SCIE plans them on the supplier\'s stated lead time. Your goods received show that supplier takes longer.',
        action: 'Plan these products on the measured lead time (update the supplier\'s lead time in your supplier list), and check the earliest ones now.',
        evidence: list(slow, x => `${nm(x.s)}: stated ${x.s.statedLeadDays} days, measured median ${x.s.medianLeadDays} days over ${x.s.leadN} deliveries`, 6),
        limits: 'Measured from orders received in the last 12 months. A product may come from a different route than the supplier\'s other products.', items: all.map(x => ({ id: x.r.id, supplier: x.r.supplier, statedDays: x.r.lt, measuredDays: x.r.lt + x.gap, actByIfMeasured: Math.round(x.by * 10) / 10 })) }); }
    // 2. lead times getting longer: the last 90 days against the 9 months before
    const rising = o.suppliers.filter(s => s.recentMedianLeadDays != null && s.priorMedianLeadDays != null && s.recentMedianLeadDays - s.priorMedianLeadDays >= 5 && s.recentMedianLeadDays >= 1.3 * s.priorMedianLeadDays)
      .map(s => ({ s, rows: assessed.filter(r => r.supplier === s.id && r.lt < s.recentMedianLeadDays && r.actByDays - (s.recentMedianLeadDays - r.lt) <= 7) }));
    if (rising.length) { const hit = rising.flatMap(x => x.rows);
      F.push({ id: 'RS-LEADTIME-RISING', tier: hit.length ? 'Act this week' : 'Monitor', confidence: rising.every(x => x.s.recentN >= 8) ? 'High' : 'Medium',
        title: `${rising.length > 1 ? rising.length + ' suppliers are' : nm(rising[0].s) + ' is'} taking longer to deliver than before`,
        impact: hit.length ? `${hit.length} product${hit.length > 1 ? 's' : ''} would need ordering within a week if the recent lead time continues` : 'Reorder dates use the 12-month lead time and may become too late',
        affected: hit.length ? list(hit, r => `${r.id} ${r.name}`) : list(rising, x => nm(x.s)), why: 'SCIE plans on the median lead time of the last 12 months. Recent deliveries have taken noticeably longer, so recent orders may arrive later than planned.',
        action: hit.length ? 'Order these products earlier than the dates shown, and ask the supplier whether the delay will last.' : 'Ask the supplier whether the delay will last; if it does, order earlier.',
        evidence: list(rising, x => `${nm(x.s)}: median ${x.s.recentMedianLeadDays} days in the last 90 days (${x.s.recentN} deliveries) against ${x.s.priorMedianLeadDays} days before (${x.s.priorN})`, 6),
        limits: 'A short run of slow deliveries can be temporary; confidence is lower with fewer recent deliveries.', items: rising.map(x => ({ supplier: x.s.id, recent: x.s.recentMedianLeadDays, before: x.s.priorMedianLeadDays, products: x.rows.map(r => r.id) })) }); }
    // 3. short deliveries
    const short = o.suppliers.filter(s => s.qtyLines >= 5 && s.shortLines / s.qtyLines >= 0.2);
    if (short.length) F.push({ id: 'RS-SUPPLIER-SHORT', tier: 'Monitor', confidence: short.every(s => s.qtyLines >= 10) ? 'High' : 'Medium',
      title: `${short.length > 1 ? short.length + ' suppliers deliver' : nm(short[0]) + ' delivers'} less than ordered on at least 1 order in 5`,
      impact: list(short, s => `${nm(s)}: ${Math.round(100 * s.shortLines / s.qtyLines)}% of deliveries short`), affected: list(short, nm),
      why: 'A short delivery leaves less stock than planned until the balance arrives or is reordered.', action: 'Check whether the balance is still coming; raise short deliveries with the supplier.',
      evidence: list(short, s => `${nm(s)}: ${s.shortLines} of ${s.qtyLines} received order lines short`, 6), limits: 'Orders received in the last 12 months with both quantities recorded.', items: short });
    // 4. unpredictable lead times on products that already need watching
    const lateIds = new Set(o.suppliers.filter(s => s.orders >= 5 && s.late3Pct != null && s.late3Pct >= 20).map(s => s.id)); // already reported as late, with their spread: not repeated
    const varied = o.suppliers.filter(s => s.leadN >= 12 && !lateIds.has(s.id) && s.p90LeadDays != null && s.medianLeadDays != null && s.p90LeadDays - s.medianLeadDays >= Math.max(7, 0.5 * s.medianLeadDays))
      .map(s => ({ s, rows: assessed.filter(r => r.supplier === s.id && r.tier) })).filter(x => x.rows.length);
    if (varied.length) F.push({ id: 'RS-LEADTIME-VARIABLE', tier: 'Monitor', confidence: varied.every(x => x.s.leadN >= 15) ? 'High' : 'Medium',
      title: `Delivery times vary widely for ${varied.length > 1 ? varied.length + ' suppliers' : nm(varied[0].s)}, on products already close to reordering`,
      impact: list(varied, x => `${nm(x.s)}: typically ${x.s.medianLeadDays} days, 1 delivery in 10 takes ${x.s.p90LeadDays} or more`), affected: list(varied.flatMap(x => x.rows), r => `${r.id} ${r.name}`),
      why: 'Reorder dates use the typical lead time. When a slow delivery comes, safety stock has to cover the difference.', action: 'Check that safety stock for these products covers the slower deliveries, or order them a little earlier.',
      evidence: list(varied, x => `${nm(x.s)}: ${x.s.leadN} deliveries measured, median ${x.s.medianLeadDays} days, slowest 10% ${x.s.p90LeadDays} days or more`, 6), limits: 'Lead times measured from order date to goods received, last 12 months.', items: varied.map(x => x.s) });
    if (o.recon.length) F.push({ id: 'RS-ONORDER-RECON', tier: 'Monitor', status: 'Verify first', confidence: 'Medium', title: `Stock on order disagrees with your open purchase orders for ${o.recon.length} product${o.recon.length > 1 ? 's' : ''}`,
      impact: 'Check before relying on the reorder dates', affected: list(o.recon, r => `${r.id} ${r.name}`), why: 'Your stock list and your purchase orders give different quantities on order. The reorder dates use the purchase orders.',
      action: 'Check which figure is right and correct the other.', evidence: list(o.recon, r => `${r.id}: stock list ${r.stockList}, open orders ${r.openOrders}`, 6), limits: '', items: o.recon });
    const RANK = { 'Act now': 0, 'Act this week': 1, Monitor: 2 }; // stable: findings of one tier keep their order
    return F.map((f, i) => [f, i]).sort((a, b) => (RANK[a[0].tier] ?? 3) - (RANK[b[0].tier] ?? 3) || a[1] - b[1]).map(x => x[0]);
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TONE = { 'Act now': 'red', 'Act this week': 'orange', Monitor: 'blue' }, CK = { High: 'high', Medium: 'medium', Low: 'low' };
  /* the report section, in SCIE's own report markup and styles */
  function reportHtml(o, n) {
    const row = (l, v) => (v ? `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>` : '');
    const fl = o.findings.length ? `<ol class="scie-findings">${o.findings.map((x, i) => `<li class="scie-finding" data-tier="${TONE[x.tier] || 'blue'}"><details open><summary><span class="scie-frank">R${i + 1}</span><span class="scie-ftier">${esc(x.tier)}</span>${x.status ? `<span class="scie-fstatus" data-status="verify">${esc(x.status)}</span>` : ''}<span class="scie-fconf" data-conf="${CK[x.confidence] || 'na'}">Data confidence: ${esc(x.confidence)}</span><span class="scie-ftitle">${esc(x.title)}</span><span class="scie-fimpact">${esc(x.impact)}</span></summary>
      <dl class="scie-fdl">${row('Affected', x.affected)}${row('Why it matters', x.why)}${row('What to do', x.action)}${row('Evidence', x.evidence)}${row('Limitations', x.limits)}</dl></details></li>`).join('')}</ol>`
      : '<p>No product needs reordering within its lead time, and no purchase order needs attention.</p>';
    const act = o.rows.filter(r => r.tier).sort((a, b) => a.actByDays - b.actByDays);
    const tbl = act.length ? `<div class="w"><table class="scie-table"><thead><tr><th>Product</th><th>Status</th><th>Act by</th><th>Available</th><th>On order</th><th>Lead time (days)</th><th>Suggested qty</th><th>Value</th></tr></thead><tbody>${act.map(r => `<tr><td>${esc(r.id)} ${esc(r.name)}</td><td>${esc(r.status)}</td><td>${esc(r.actByDate)}</td><td>${r.av == null ? '–' : esc(Math.round(r.av))}</td><td>${esc(r.onOrder)}</td><td>${esc(r.lt)}${r.ltAssumed ? ' (assumed)' : ''}</td><td>${esc(r.qty)}</td><td>${r.valueGBP == null ? 'unknown' : esc(money(r.valueGBP))}</td></tr>`).join('')}</tbody></table></div>` : '';
    const sup = o.suppliers.length ? `<h3 class="scie-subhead">Supplier deliveries (last 12 months)</h3><div class="w"><table class="scie-table"><thead><tr><th>Supplier</th><th>Orders received</th><th>On or before due date</th><th>Over 3 days late</th><th>Median days late</th><th>Short deliveries</th><th>Lead time: measured / stated (days)</th><th>Slowest 1 in 10 (days)</th><th>Last 90 days (days)</th></tr></thead><tbody>${o.suppliers.map(s => `<tr><td>${esc(s.name || s.id)}</td><td>${s.orders}</td><td>${s.onTimePct == null ? '–' : s.onTimePct + '%'}</td><td>${s.late3Pct == null ? '–' : s.late3Pct + '%'}</td><td>${s.medianDaysLate == null ? '–' : s.medianDaysLate}</td><td>${s.qtyLines ? Math.round(100 * s.shortLines / s.qtyLines) + '%' : s.shortPct == null ? '–' : s.shortPct + '%'}</td><td>${s.medianLeadDays == null ? '–' : Math.round(s.medianLeadDays)} / ${s.statedLeadDays == null ? '–' : s.statedLeadDays}</td><td>${s.p90LeadDays == null ? '–' : s.p90LeadDays}</td><td>${s.recentMedianLeadDays == null ? '–' : Math.round(s.recentMedianLeadDays) + ' (' + s.recentN + ')'}</td></tr>`).join('')}</tbody></table></div>` : '';
    const na = o.rows.filter(r => r.status === 'Not assessed');
    return `<section class="scie-report-sec scie-resale"><h2 class="scie-report-h">${esc(n)}. Reordering products you buy in</h2>
      <p>This section uses ${o.lines ? 'your purchase orders' : 'your sales, stock and supplier lead times'} for products you buy and resell. For each product it works out the latest date to order so that stock, counting your open orders on their expected delivery dates, stays above safety stock. SCIE suggests; you decide. It places no orders.</p>
      <p class="scie-note">${o.lines ? `${o.products} products assessed from ${o.lines} purchase-order lines (${o.openLines} still open${o.confirmedNotComing ? `; ${o.confirmedNotComing} old line${o.confirmedNotComing === 1 ? '' : 's'} you confirmed as not coming ${o.confirmedNotComing === 1 ? 'is' : 'are'} treated as cancelled` : ''}).` : `${o.products} products assessed. No purchase orders were supplied, so lead times are not measured and supplier reliability cannot be shown.`}${o.links && o.links.fromProductList ? ` For ${o.links.fromProductList} products the lead time is the supplier's stated lead time from your supplier list, linked by the supplier named in your product list.` : ''}${o.links && o.links.unknown.length ? ` ${o.links.unknown.length} products name a supplier your supplier list does not have (${esc(list(o.links.unknown.map(id => ({ id })), r => r.id, 5))}): their lead time is assumed.` : ''}${o.links && o.links.noLeadTime.length ? ` ${o.links.noLeadTime.length} products' supplier has no stated lead time: their lead time is assumed.` : ''} Suggested quantities cover ${o.reviewMonths === 1 ? 'one month' : o.reviewMonths + ' months'} of sales plus safety stock, less stock and open orders. Expected delivery dates add each supplier's typical delay over the last six months.${o.linesUnmatched ? ` ${o.linesUnmatched} lines name products not in your product list and are left out.` : ''}${na.length ? ` ${na.length} products could not be assessed: ${esc(list(na, r => `${r.id} (${r.why})`, 5))}.` : ''}</p>
      ${fl}${act.length ? `<h3 class="scie-subhead">Products to reorder</h3>${tbl}` : ''}${sup}</section>`;
  }

  /* split a finished-products-only business's purchase orders out of the engine's sheet: the engine reads purchase orders for
     materials, so these lines go to their own sheet, read only by this module */
  function split(prepared) {
    const po = prepared && prepared['Purchase Orders'];
    return po && po.rows && po.rows.length ? { header: HEADER, rows: po.rows.map(r => { const o = {}; HEADER.forEach(h => { o[h] = h === 'SKU' ? r.Material_ID : r[h]; }); return o; }) } : null;
  }
  /* the product list's supplier column, and its alternative-supplier columns (20 Dec 2026), if clearly named so:
     { column, alternatives: [columns], rows: [{ SKU, Supplier, Alternatives }] }. Several alternatives in one cell are separated by
     ; , or |. Nothing is asked of the customer: a list without these columns gives what it gave before. */
  const ALT_COL = /^\s*(((alternative|alternate|alt\.?|secondary|second|backup|back-up|back up|other|additional|approved alternative|reserve)\s+(supplier|vendor)s?)|((supplier|vendor)\s*(2|3|4|5|two|three|b|c)))(\s*(code|id|ref|reference|no\.?|number|name)s?)?\s*$/i;
  function productSuppliers(rows, skuCol) {
    const hs = rows && rows.length ? Object.keys(rows[0]) : [], col = hs.find(h => SUPPLIER_COL.test(h) && h !== skuCol), alts = hs.filter(h => ALT_COL.test(h) && h !== skuCol && h !== col);
    if ((!col && !alts.length) || !skuCol) return null;
    const blank = v => v == null || String(v).trim() === '';
    const out = rows.filter(r => !blank(r[skuCol])).map(r => { const o = { SKU: String(r[skuCol]).trim(), Supplier: col && !blank(r[col]) ? String(r[col]).trim() : '' };
      if (alts.length) o.Alternatives = [...new Set(alts.flatMap(a => blank(r[a]) ? [] : String(r[a]).split(/[;,|]+/).map(t => t.trim()).filter(Boolean)))].filter(t => t !== o.Supplier).join('; ');
      return o; }).filter(o => o.Supplier || o.Alternatives);
    return out.length ? { column: col || null, alternatives: alts, rows: out } : null;
  }
  /* the supplier list's approval column, if it has one clearly named so (20 Dec 2026): { column, rows: [{ Supplier, Approved: 'Y'|'N' }] }.
     Values not clearly yes or no are left out (unknown), never guessed. */
  const APPROVED_COL = /^\s*(approved|approval|approval status|approved supplier|approved vendor|approved\s*\(?y\/n\)?|on approved (supplier |vendor )?list|asl|asl status|approved list)\s*$/i;
  const YES = /^\s*(y|yes|true|1|approved|active|on list)\s*$/i, NO = /^\s*(n|no|false|0|not approved|unapproved|rejected|suspended|blocked|removed|on hold|off list)\s*$/i;
  function supplierApprovals(rows, idCol) {
    const hs = rows && rows.length ? Object.keys(rows[0]) : [], col = hs.find(h => APPROVED_COL.test(h) && h !== idCol); if (!col || !idCol) return null;
    const out = rows.filter(r => r[idCol] != null && String(r[idCol]).trim() !== '' && r[col] != null && (YES.test(String(r[col])) || NO.test(String(r[col]))))
      .map(r => ({ Supplier: String(r[idCol]).trim(), Approved: YES.test(String(r[col])) ? 'Y' : 'N' }));
    return out.length ? { column: col, rows: out } : null;
  }
  /* the options for analyse() from a prepared workbook (the report and the read-only checks use the same reading) */
  function optionsFromBook(book, X) {
    const js = n => (book.Sheets[n] ? X.utils.sheet_to_json(book.Sheets[n], { defval: null }) : []), o = { supplierLead: {}, supplierNames: {}, productSupplier: {}, productAlternatives: {}, supplierApproved: {}, supplierActive: {} };
    js('Suppliers').forEach(r => { if (r.Supplier_ID == null) return; const id = String(r.Supplier_ID).trim(); o.supplierLead[id] = r.Standard_Lead_Time_Days; o.supplierNames[id] = r.Supplier_Name;
      if (r.Active_YN != null && YES.test(String(r.Active_YN))) o.supplierActive[id] = true; else if (r.Active_YN != null && NO.test(String(r.Active_YN))) o.supplierActive[id] = false; });
    js(SUPPLIER_SHEET).forEach(r => { if (r.SKU == null) return; const k = String(r.SKU).trim(); if (r.Supplier != null && String(r.Supplier).trim() !== '') o.productSupplier[k] = r.Supplier;
      if (r.Alternatives != null && String(r.Alternatives).trim() !== '') o.productAlternatives[k] = String(r.Alternatives).split(/[;,|]+/).map(t => t.trim()).filter(Boolean); });
    js(APPROVAL_SHEET).forEach(r => { if (r.Supplier != null) o.supplierApproved[String(r.Supplier).trim()] = String(r.Approved).trim().toUpperCase() === 'Y'; });
    return o;
  }
  G.CGResale = Object.freeze({ analyse, reportHtml, split, lines, productSuppliers, supplierApprovals, optionsFromBook, SHEET, HEADER, SUPPLIER_SHEET, APPROVAL_SHEET });
})(typeof window !== 'undefined' ? window : globalThis);
