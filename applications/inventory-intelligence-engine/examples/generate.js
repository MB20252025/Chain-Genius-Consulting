/* Chain Genius SCIE: six fictional example businesses (owner brief 12 Dec 2026, section 6; 13 Dec 2026: a GREEN and a RED example).
 * Deterministic: a fixed seed per business, so the same files come out every time (definitions and seeds are the record;
 * the files can be regenerated). Every business, person and figure is invented. Each business's files use its own headings,
 * not SCIE's layout, so the examples go through the real upload, matching, validation and analysis.
 *
 *   node examples/generate.js <output folder>      writes <id>/<file> for each business, and manifest.json
 *   require('./examples/generate.js').build()      returns the businesses with their files as arrays of rows
 */
'use strict';
const SNAPSHOT = new Date(2026, 10, 30); // stock date: 30 Nov 2026
const LABEL = 'Fictional demonstration data: simulated, not a real business.';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const months = n => Array.from({ length: n }, (_, i) => new Date(SNAPSHOT.getFullYear(), SNAPSHOT.getMonth() - n + 1 + i, 1));
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const r2 = x => Math.round(x * 100) / 100;
const pad = (n, w) => String(n).padStart(w, '0');
function demand(R, base, m, season, trend) { // monthly units: base × season × trend × noise, never negative
  const s = season ? 1 + season.amp * Math.cos(2 * Math.PI * (m.getMonth() - season.peak) / 12) : 1;
  const noise = 0.75 + R() * 0.5; return Math.max(0, Math.round(base * s * (1 + (trend || 0)) * noise));
}
function purchaseOrders(R, items, supp, nMonths, prefix) { // order lines with promised and received dates; some late, some open
  const rows = []; let n = 1;
  for (const it of items) {
    const s = supp[it.supplier], every = Math.max(1, Math.round(it.orderEvery || 2));
    for (let k = nMonths - 1; k >= 0; k -= every) {
      const od = new Date(SNAPSHOT.getFullYear(), SNAPSHOT.getMonth() - k, 1 + Math.floor(R() * 25)); if (od > SNAPSHOT) continue;
      const due = addDays(od, s.lead), late = R() < s.lateRate ? Math.round(3 + R() * s.lead * 0.6) : Math.round(-1 + R() * 2), rec = addDays(due, late);
      const qty = Math.max(it.moq || 1, Math.round((it.orderQty || 10) * (0.8 + R() * 0.4))), open = rec > SNAPSHOT;
      const short = !open && R() < s.shortRate ? Math.round(qty * (0.7 + R() * 0.2)) : qty;
      rows.push({ po: `${prefix}${pad(n++, 5)}`, supplier: it.supplier, code: it.code, od, due, rec: open ? null : rec, qty, recQty: open ? 0 : short, cost: it.cost, status: open ? 'Open' : 'Received' });
    }
  }
  return rows.sort((a, b) => a.od - b.od);
}

/* ---------- 1. Small pet shop: Paws & Claws Pet Supplies (25 products) ---------- */
function petShop() {
  const R = rng(1001), M = months(24);
  const supp = { NPF: { name: 'Northfield Pet Foods', lead: 7, lateRate: 0.05, shortRate: 0.02 }, BPW: { name: 'Brightpaw Wholesale', lead: 10, lateRate: 0.4, shortRate: 0.15 },
    MDF: { name: 'Meadow Feeds', lead: 14, lateRate: 0.1, shortRate: 0.05 }, CAC: { name: 'Coastal Pet Accessories', lead: 21, lateRate: 0.15, shortRate: 0.05 } };
  const P = [ // code, description, category, supplier, cost, price, monthly base, stock, reorder level
    ['PS-1001', 'Adult dog food chicken 2kg', 'Dog food', 'NPF', 6.2, 11.99, 38, 45, 30], ['PS-1002', 'Adult dog food lamb 2kg', 'Dog food', 'NPF', 6.4, 12.49, 30, 40, 25],
    ['PS-1003', 'Grain-free dog food 12kg', 'Dog food', 'BPW', 31.5, 54.99, 22, 4, 15], ['PS-1004', 'Puppy food 2kg', 'Dog food', 'NPF', 6.9, 12.99, 18, 26, 15],
    ['PS-1005', 'Senior dog food 2kg', 'Dog food', 'NPF', 7.1, 13.49, 10, 22, 10], ['PS-1006', 'Cat food pouches 12-pack', 'Cat food', 'NPF', 4.8, 8.99, 55, 70, 40],
    ['PS-1007', 'Dry cat food salmon 2kg', 'Cat food', 'BPW', 7.3, 13.99, 26, 30, 20], ['PS-1008', 'Kitten food 400g', 'Cat food', 'NPF', 2.1, 4.29, 20, 35, 15],
    ['PS-1009', 'Dental chews 7-pack', 'Treats', 'BPW', 2.4, 4.99, 40, 60, 30], ['PS-1010', 'Training treats 200g', 'Treats', 'BPW', 1.9, 3.99, 32, 48, 25],
    ['PS-1011', 'Cat treats tuna 60g', 'Treats', 'NPF', 1.1, 2.49, 28, 50, 20], ['PS-1012', 'Clumping cat litter 10L', 'Litter', 'MDF', 3.6, 7.49, 45, 52, 35],
    ['PS-1013', 'Wood pellet litter 30L', 'Litter', 'MDF', 4.9, 9.99, 16, 30, 12], ['PS-1014', 'Rabbit nuggets 2kg', 'Small animal', 'MDF', 3.2, 6.49, 14, 20, 10],
    ['PS-1015', 'Timothy hay 1kg', 'Small animal', 'MDF', 2.8, 5.99, 22, 28, 15], ['PS-1016', 'Bird seed mix 2kg', 'Small animal', 'MDF', 2.6, 5.49, 9, 16, 8],
    ['PS-1017', 'Dog lead 1.8m', 'Accessories', 'CAC', 4.2, 12.99, 8, 18, 6], ['PS-1018', 'Dog collar medium', 'Accessories', 'CAC', 3.1, 9.99, 7, 15, 6],
    ['PS-1019', 'Dog raincoat small', 'Accessories', 'CAC', 7.5, 19.99, 3, 140, 5], ['PS-1020', 'Cat scratching post', 'Accessories', 'CAC', 11.8, 29.99, 4, 9, 3],
    ['PS-1021', 'Stainless steel bowl', 'Accessories', 'CAC', 2.2, 6.99, 9, 20, 6], ['PS-1022', 'Dog bed large', 'Accessories', 'CAC', 18.5, 44.99, 3, 7, 2],
    ['PS-1023', 'Hamster wheel deluxe', 'Accessories', 'CAC', 6.5, 16.99, 0, 24, 3], ['PS-1024', 'Poo bags 120-pack', 'Accessories', 'BPW', 2.3, 5.49, 30, 36, 20],
    ['PS-1025', 'Flea treatment cat 3-pack', 'Health', 'BPW', 9.4, 19.99, 12, 14, 8]];
  const season = { 'Dog raincoat small': { amp: 0.6, peak: 10 }, 'Wood pellet litter 30L': null };
  const sales = []; for (const p of P) for (const m of M) { let base = p[6]; if (p[0] === 'PS-1023') base = m < new Date(2026, 2, 1) ? 4 : 0; // the hamster wheel stopped selling in March 2026
    sales.push([m, p[0], demand(R, base, m, season[p[1]] || null, 0)]); }
  const items = P.map(p => ({ code: p[0], supplier: p[3], cost: p[4], orderQty: Math.max(6, Math.round(p[6] * 1.5)), orderEvery: 1.5 }));
  const po = purchaseOrders(R, items, supp, 12, 'PO');
  // planted for the reseller analysis (13 Dec 2026): an overdue order from the late supplier, an order for stock already in
  // excess, two ordinary open orders, and on-order in the stock count that no purchase order supports
  const plant = (code, sup, od, due, qty, cost) => po.push({ po: `PO${pad(900 + po.length, 5)}`, supplier: sup, code, od, due, rec: null, qty, recQty: 0, cost, status: 'Open' });
  plant('PS-1010', 'BPW', new Date(2026, 9, 28), new Date(2026, 10, 7), 60, 1.9); plant('PS-1019', 'CAC', new Date(2026, 10, 20), new Date(2026, 11, 11), 30, 7.5);
  plant('PS-1001', 'NPF', new Date(2026, 10, 27), new Date(2026, 11, 4), 40, 6.2); plant('PS-1012', 'MDF', new Date(2026, 10, 25), new Date(2026, 11, 6), 50, 3.6);
  const onOrder = new Map(); po.filter(x => x.status === 'Open').forEach(x => onOrder.set(x.code, (onOrder.get(x.code) || 0) + x.qty));
  onOrder.delete('PS-1003'); for (const x of po) if (x.code === 'PS-1003' && x.status === 'Open') { x.status = 'Received'; x.rec = addDays(x.due, 9); x.recQty = x.qty; } onOrder.set('PS-1014', 20);
  return { id: 'pet-shop', name: 'Paws & Claws Pet Supplies', sector: 'Independent pet shop (retail)', package: 'diagnostic-stock', size: '25 products, 4 suppliers, 24 months of sales, 12 months of purchase orders',
    description: 'A single-shop independent pet retailer buying finished products from four suppliers. Clean, complete data: a good first look at what SCIE does.',
    contains: ['Product list with costs, prices and reorder levels', 'Stock count at 30 Nov 2026 with quantities on order, reorder levels and safety stock', 'Monthly sales for 24 months', 'Supplier list with lead times', 'Purchase orders with promised and received dates'],
    missing: ['No bills of materials or production (it buys and sells finished products)', 'No allocated quantities (a shop has no customer orders waiting)'],
    expect: ['Grain-free dog food 12kg at critical risk of running out (stock below safety stock, cover shorter than the lead time)', 'Excess stock of dog raincoats (140 in stock, a few sold a month)', 'The hamster wheel has had no sales since February 2026', 'Reordering for products bought in: grain-free dog food to reorder now; an order for training treats from Brightpaw is three weeks overdue; an open order adds more dog raincoats to excess stock; the stock count shows rabbit nuggets on order with no purchase order behind it; Brightpaw delivers late on more than 1 order in 5'],
    files: [
      { name: 'Product list.xlsx', sheets: { Products: [['Code', 'Description', 'Category', 'Supplier', 'Cost price', 'Retail price'], ...P.map(p => [p[0], p[1], p[2], p[3], p[4], p[5]])] } },
      { name: 'Stock count Nov 2026.csv', rows: [['Code', 'Qty on hand', 'On order', 'Reorder level', 'Safety stock', 'Count date'], ...P.map(p => [p[0], p[7], onOrder.get(p[0]) || 0, p[8], Math.round(p[8] * 0.5), '30/11/2026'])] },
      { name: 'Monthly sales.xlsx', sheets: { 'Sales by month': [['Month', 'Code', 'Units sold'], ...sales] } },
      { name: 'Suppliers.csv', rows: [['Supplier ID', 'Supplier name', 'Lead time (days)'], ...Object.entries(supp).map(([k, s]) => [k, s.name, s.lead])] },
      { name: 'Purchase orders.xlsx', sheets: { 'PO lines': [['PO number', 'Supplier', 'Code', 'Order date', 'Due date', 'Date received', 'Qty ordered', 'Qty received', 'Unit cost', 'Status'], ...po.map(x => [x.po, x.supplier, x.code, x.od, x.due, x.rec, x.qty, x.recQty, x.cost, x.status])] } }],
    matching: { productOnly: true, dates: 'dmy' } };
}

/* ---------- 2. Building supplies wholesaler: Ridgeway Building Supplies (250 products, two branches) ---------- */
function builders() {
  const R = rng(2002), M = months(24);
  const supp = { S01: ['Eastgate Timber', 10, 0.35], S02: ['Pennine Aggregates', 3, 0.05], S03: ['Castle Cement Co', 5, 0.1], S04: ['Fixit Fastenings', 7, 0.05], S05: ['Aqua Plumbing Supplies', 9, 0.1],
    S06: ['Brightwire Electrical', 8, 0.08], S07: ['Global Tool Imports', 45, 0.25], S08: ['Colourcraft Paints', 12, 0.1], S09: ['Northern Insulation', 14, 0.15], S10: ['Valley Drainage', 10, 0.1] };
  const S = Object.fromEntries(Object.entries(supp).map(([k, v]) => [k, { name: v[0], lead: v[1], lateRate: v[2], shortRate: 0.05 }]));
  const CATS = [['Timber', 'S01', 40, ['Sawn timber 47x100', 'CLS stud 38x63', 'Treated batten 25x38', 'Decking board 32x125', 'Plywood sheet 18mm', 'OSB board 11mm', 'MDF sheet 18mm', 'Fence post 75x75'], [4, 30], { amp: 0.25, peak: 5 }],
    ['Aggregates & cement', 'S02', 25, ['Sharp sand bulk bag', 'Building sand bulk bag', 'MOT type 1 bulk bag', 'Ballast bulk bag', '20mm gravel bulk bag'], [25, 60], { amp: 0.4, peak: 5 }],
    ['Cement', 'S03', 10, ['General purpose cement 25kg', 'Rapid set cement 25kg', 'Multi-purpose plaster 25kg', 'Bonding coat 25kg', 'Hydrated lime 25kg'], [4, 9], { amp: 0.35, peak: 5 }],
    ['Fixings', 'S04', 55, ['Wood screws 4x40 box 200', 'Masonry screws 7.5x100 box 50', 'Wall plugs brown box 100', 'Coach bolts M10 box 10', 'Nails round wire 75mm 1kg', 'Hinges 75mm pair', 'Framing anchors box 25'], [1, 12], null],
    ['Plumbing', 'S05', 40, ['Copper pipe 15mm 3m', 'Push-fit elbow 15mm', 'Compression tee 22mm', 'Radiator valve pair', 'PTFE tape', 'Waste pipe 40mm 3m', 'Isolating valve 15mm'], [1, 25], { amp: 0.3, peak: 0 }],
    ['Electrical', 'S06', 35, ['Twin and earth 2.5mm 50m', 'Double socket white', 'Light switch 1-gang', 'Junction box 30A', 'LED downlight', 'Consumer unit 10-way', 'Cable clips box 100'], [1, 60], null],
    ['Tools', 'S07', 25, ['Claw hammer 20oz', 'Spirit level 1200mm', 'Hand saw 22in', 'Trowel brick 11in', 'Tape measure 8m', 'Utility knife', 'Cordless drill 18V'], [3, 70], { amp: 0.2, peak: 11 }],
    ['Paint', 'S08', 12, ['Trade emulsion white 10L', 'Masonry paint 10L', 'Wood primer 2.5L', 'Gloss white 2.5L', 'Fence paint 5L'], [8, 35], { amp: 0.45, peak: 6 }],
    ['Insulation', 'S09', 4, ['Loft roll 200mm', 'PIR board 50mm'], [12, 30], { amp: 0.35, peak: 0 }],
    ['Drainage', 'S10', 4, ['Underground pipe 110mm 3m', 'Inspection chamber 320mm'], [6, 40], null]];
  const P = []; let n = 1;
  for (const [cat, sup, count, names, [lo, hi], season] of CATS) for (let i = 0; i < count; i++) {
    const nm = names[i % names.length] + (i >= names.length ? ` (${['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'][Math.floor(i / names.length) - 1]})` : '');
    const cost = r2(lo + R() * (hi - lo)), base = Math.max(0, Math.round((cat === 'Fixings' ? 60 : cat === 'Tools' ? 6 : 25) * (0.2 + R() * 1.6)));
    P.push({ code: `RBS${pad(n++, 5)}`, name: nm, cat, sup, cost, price: r2(cost * (1.35 + R() * 0.3)), base, season, min: Math.round(base * (0.5 + S[sup].lead / 30)) });
  }
  // planted: imported tool overstock, cement shortage, a range that stopped selling
  P.filter(p => p.cat === 'Tools').slice(0, 6).forEach(p => { p.overstock = true; }); const cement = P.find(p => p.name === 'General purpose cement 25kg'); cement.base = 180; cement.lowStock = true;
  P.filter(p => p.cat === 'Paint').slice(8, 11).forEach(p => { p.stopped = true; });
  const lines = [], stock = [];
  for (const p of P) for (const m of M) { let u = demand(R, p.stopped && m >= new Date(2026, 0, 1) ? 0 : p.base, m, p.season, 0); if (p.overstock) u = Math.round(u * 0.5);
    for (const [w, share] of [[0, 0.3], [1, 0.25], [2, 0.25], [3, 0.2]]) { const q = Math.round(u * share); if (q > 0) lines.push([addDays(m, w * 7 + 2), `INV${pad(lines.length + 1, 6)}`, p.code, q, r2(q * p.price)]); } }
  for (const p of P) { const cover = p.overstock ? 9 : p.lowStock ? 0.15 : 0.8 + R() * 1.2, total = Math.round(p.base * cover) + (p.overstock ? 40 : 0);
    const yard = Math.round(total * (['Timber', 'Aggregates & cement', 'Cement', 'Insulation', 'Drainage'].includes(p.cat) ? 0.8 : 0.3));
    const ss = Math.round(p.base * 0.5); stock.push(['Yard', p.code, p.name, yard, 0, 0, p.min, ss, p.cost], ['Trade counter', p.code, p.name, total - yard, Math.round(R() * 3), 0, p.min, ss, p.cost]); }
  const po = purchaseOrders(R, P.map(p => ({ code: p.code, supplier: p.sup, cost: p.cost, orderQty: Math.max(5, Math.round(p.base * 1.2)), orderEvery: p.cat === 'Tools' ? 3 : 1.5 })), S, 12, 'RPO');
  // planted for the reseller analysis (13 Dec 2026): an open order for imported hand tools already in excess
  po.push({ po: 'RPO09001', supplier: 'S07', code: P.filter(p => p.overstock)[1].code, od: new Date(2026, 10, 10), due: new Date(2026, 11, 15), rec: null, qty: 20, recQty: 0, cost: P.filter(p => p.overstock)[1].cost, status: 'Open' });
  po.filter(x => x.status === 'Open').forEach(x => { const row = stock.find(s => s[1] === x.code && s[0] === 'Yard'); row[5] += x.qty; });
  return { id: 'builders-merchant', name: 'Ridgeway Building Supplies', sector: 'Building supplies wholesaler and trade counter', package: 'diagnostic-stock', size: '250 products, 10 suppliers, 2 branches, 24 months of sales lines, 12 months of purchase orders',
    description: 'A builders\' merchant selling to trades from a yard and a trade counter. Seasonal ranges, lead times from 3 to 45 days, and stock held at two branches.',
    contains: ['Product list with categories, suppliers, costs and prices', 'Stock at 30 Nov 2026 for each branch (one row per product per branch)', 'Sales invoice lines for 24 months (SCIE adds them up by month)', 'Supplier list with lead times', 'Purchase orders'],
    missing: ['No stock date on the stock report (the customer enters 30 Nov 2026 as the stock date when matching columns)', 'No bills of materials (it buys and sells finished products)'],
    expect: ['Stock at the two branches is added up per product, not double counted', 'Imported hand tools hold several months of stock (excess)', 'General purpose cement at critical risk of running out', 'Three paint lines stopped selling in January 2026', 'Reordering for products bought in: general purpose cement to reorder now; an order for hand tools adds to stock already in excess; supplier delivery measured from 12 months of purchase orders'],
    files: [
      { name: 'Products.csv', rows: [['Product code', 'Description', 'Category', 'Supplier code', 'Cost price', 'Trade price'], ...P.map(p => [p.code, p.name, p.cat, p.sup, p.cost, p.price])] },
      { name: 'Branch stock.xlsx', sheets: { 'Stock by branch': [['Branch', 'Product code', 'Description', 'Qty on hand', 'Qty allocated', 'Qty on order', 'Min stock', 'Safety stock', 'Avg cost'], ...stock] } },
      { name: 'Sales invoice lines.csv', rows: [['Invoice date', 'Invoice no', 'Product code', 'Qty', 'Net value'], ...lines] },
      { name: 'Suppliers.xlsx', sheets: { Vendors: [['Vendor code', 'Vendor name', 'Lead time (days)', 'Payment terms'], ...Object.entries(S).map(([k, s]) => [k, s.name, s.lead, '30 days'])] } },
      { name: 'Purchase orders.csv', rows: [['PO no', 'Vendor code', 'Product code', 'Order date', 'Due date', 'Receipt date', 'Order qty', 'Qty received', 'Unit cost', 'Line status'], ...po.map(x => [x.po, x.supplier, x.code, x.od, x.due, x.rec, x.qty, x.recQty, x.cost, x.status])] }],
    matching: { productOnly: true, salesLines: true, sumLocations: true, itemPolicy: true, dates: 'ymd', stockDate: '2026-11-30' } };
}

/* ---------- 3. Larger manufacturer: Calder Precision Engineering (about 2,500 items) ---------- */
function manufacturer() {
  const R = rng(3003), M = months(24);
  const S = {}; const SUPN = ['Holme Steel Stockholders', 'Pennine Fasteners', 'Aire Bearings', 'Kestrel Electronics', 'Wharfe Plastics', 'Brontë Packaging', 'Ribble Castings', 'Swale Seals', 'Nidd Springs', 'Ure Motors',
    'Derwent Hydraulics', 'Esk Coatings', 'Tees Machining', 'Calderdale Wire', 'Holmfirth Rubber', 'Kirklees Labels', 'Spen Valley Alloys', 'Colne Cables', 'Hebden Gaskets', 'Ryburn Pumps'];
  SUPN.forEach((nm, i) => { S[`V${pad(i + 1, 3)}`] = { name: nm, lead: [5, 7, 10, 14, 21, 28, 35, 42, 56, 70][i % 10], lateRate: i === 3 ? 0.45 : i === 8 ? 0.3 : 0.05 + (i % 4) * 0.04, shortRate: 0.04 }; });
  const MAT = [], FAM = [['Steel bar', 'kg', [1.2, 6]], ['Aluminium extrusion', 'm', [2, 14]], ['Fastener', 'each', [0.02, 0.6]], ['Bearing', 'each', [1.5, 28]], ['Seal', 'each', [0.2, 4]], ['PCB assembly', 'each', [6, 85]],
    ['Cable assembly', 'each', [1.1, 12]], ['Moulding', 'each', [0.4, 9]], ['Casting', 'each', [4, 60]], ['Spring', 'each', [0.05, 2]], ['Motor', 'each', [18, 140]], ['Packaging', 'each', [0.1, 3]], ['Label', 'each', [0.01, 0.2]], ['Coating', 'litre', [6, 30]]];
  for (let i = 0; i < 2180; i++) { const f = FAM[i % FAM.length], sup = `V${pad(1 + Math.floor(R() * 20), 3)}`;
    MAT.push({ code: `C${pad(10000 + i, 6)}`, name: `${f[0]} ${pad(i + 1, 4)}`, uom: f[1], cost: r2(f[2][0] + R() * (f[2][1] - f[2][0])), sup, lead: S[sup].lead, moq: [1, 10, 50, 100, 500][Math.floor(R() * 5)], use: 0 }); }
  const FG = []; const LINES = ['Hydraulic valve', 'Pump housing', 'Control unit', 'Gearbox', 'Actuator', 'Sensor module', 'Coupling', 'Filter assembly'];
  for (let i = 0; i < 320; i++) { const bought = i >= 296; // 24 bought-in accessories
    FG.push({ code: `FG${pad(5000 + i, 5)}`, name: bought ? `Accessory kit ${pad(i - 295, 2)}` : `${LINES[i % LINES.length]} ${String.fromCharCode(65 + (i % 26))}${pad(i, 3)}`, bought, base: Math.max(1, Math.round(4 + R() * 40)), cost: 0, price: 0 }); }
  const BOM = [], ACTIVE = MAT.length - 90, order = MAT.map((_, i) => i).sort(() => R() - 0.5); let cursor = 0; // every component is used except 90 left over (old stock)
  for (const f of FG) { if (f.bought) { f.cost = r2(8 + R() * 30); f.price = r2(f.cost * 1.6); continue; }
    const k = 5 + Math.floor(R() * 8), used = new Set(); let c = 0;
    for (let j = 0; j < k; j++) { let m; do { m = cursor < ACTIVE ? MAT[order[cursor++]] : MAT[order[Math.floor(R() * ACTIVE)]]; } while (used.has(m.code)); used.add(m.code);
      const q = m.uom === 'kg' ? r2(0.2 + R() * 3) : m.uom === 'm' ? r2(0.1 + R() * 2) : m.uom === 'litre' ? r2(0.05 + R() * 0.4) : 1 + Math.floor(R() * (m.name.startsWith('Fastener') ? 12 : 3));
      BOM.push([f.code, m.code, q, m.name.startsWith('Steel') || m.name.startsWith('Aluminium') ? 0.02 : 0]); m.use += q * f.base; c += q * m.cost; }
    f.cost = r2(c * 1.35); f.price = r2(f.cost * (1.5 + R() * 0.4)); }
  // planted: a slow-moving product line, a long-lead component running short
  FG.filter(f => f.name.startsWith('Coupling')).slice(0, 8).forEach(f => { f.slow = true; });
  const pcb = MAT.find(m => m.name.startsWith('PCB assembly') && m.use > 0); pcb.short = true; pcb.sup = 'V004'; pcb.lead = S.V004.lead;
  const sales = []; for (const f of FG) for (const m of M) sales.push([m, f.code, demand(R, f.slow && m >= new Date(2026, 3, 1) ? Math.round(f.base * 0.1) : f.base, m, null, 0)]);
  const inv = [];
  FG.forEach(f => { const ss = Math.max(1, Math.round(f.base * 0.4)); inv.push([f.code, f.name, 'Finished', Math.round(f.base * (f.slow ? 10 : 0.9 + R())), Math.round(f.base * 0.2 * R()), 0, Math.round(f.base * 0.5) + ss, ss, f.cost]); });
  MAT.forEach(m => { const ss = Math.round(m.use * 0.4), rop = Math.round(m.use * m.lead / 30) + ss; inv.push([m.code, m.name, 'Component', m.short ? Math.round(m.use * 0.15) : m.use === 0 ? Math.round(5 + R() * 40) : Math.round(rop + m.use * (0.4 + R() * 1.0)), 0, 0, rop, ss, m.cost]); });
  const po = purchaseOrders(R, MAT.filter(m => m.use > 0).map(m => ({ code: m.code, supplier: m.sup, cost: m.cost, moq: m.moq, orderQty: Math.max(m.moq, Math.round(m.use * 2)), orderEvery: 2 })), S, 12, 'PO');
  po.filter(x => x.code === pcb.code && x.status === 'Open').forEach(x => { x.status = 'Received'; x.rec = addDays(x.due, 20); x.recQty = x.qty; });
  const invRow = new Map(inv.map(r => [r[0], r])); po.filter(x => x.status === 'Open').forEach(x => { invRow.get(x.code)[5] += x.qty; });
  const prod = []; let wo = 1;
  for (const f of FG.filter(x => !x.bought)) for (let k = 11; k >= 0; k -= 2) { const st = new Date(SNAPSHOT.getFullYear(), SNAPSHOT.getMonth() - k, 2 + Math.floor(R() * 20)), fin = addDays(st, 5 + Math.floor(R() * 10));
    const late = R() < 0.2 ? Math.floor(2 + R() * 8) : 0, done = addDays(fin, late) <= SNAPSHOT, q = Math.max(1, Math.round(f.base * 2 * (0.8 + R() * 0.4)));
    prod.push([`WO${pad(wo++, 6)}`, f.code, st, fin, st, done ? addDays(fin, late) : null, q, done ? q - (R() < 0.1 ? 1 : 0) : 0, done ? 'Finished' : 'Released']); }
  return { id: 'manufacturer', name: 'Calder Precision Engineering', sector: 'Engineering manufacturer (made-to-stock assemblies)', package: 'diagnostic-manufacturing', size: `${FG.length + MAT.length} items (${FG.length} finished products, ${MAT.length} components), ${BOM.length} bill-of-materials lines, 20 suppliers, ${po.length} purchase-order lines, ${prod.length} works orders`,
    description: 'A manufacturer of hydraulic and control assemblies, with a few bought-in accessory kits. Bills of materials, works orders and purchase orders from an ERP export.',
    contains: ['Item master: finished items and purchased components (with make or buy)', 'Bills of materials', 'Stock at 30 Nov 2026 for every item', 'Monthly sales for 24 months', 'Vendors with lead times', 'Purchase orders and works orders'],
    missing: ['No product families', 'No production line or capacity data', 'No stock date on the stock report (the customer enters 30 Nov 2026 as the stock date when matching columns)'],
    expect: ['Material ordering advice from the bills of materials; the 24 bought-in accessory kits need no bill of materials, so nothing is withheld', `A long-lead PCB assembly (${pcb.code}) is short for the coming months`, 'Eight coupling lines have slowed sharply since April 2026 and hold excess stock', 'About 90 components are used by no product and have no recorded use', 'Kestrel Electronics delivers late most often'],
    files: [
      { name: 'Item master.xlsx', sheets: {
        'Finished items': [['Item No.', 'Description', 'Replenishment', 'Unit Cost', 'Unit Price', 'Base Unit of Measure'], ...FG.map(f => [f.code, f.name, f.bought ? 'Purchase' : 'Prod. Order', f.cost, f.price, 'each'])],
        'Components': [['Item No.', 'Description', 'Base Unit of Measure', 'Unit Cost', 'Vendor No.', 'Lead Time (days)', 'Minimum Order Qty'], ...MAT.map(m => [m.code, m.name, m.uom, m.cost, m.sup, m.lead, m.moq])] } },
      { name: 'Bills of materials.csv', rows: [['Parent Item No.', 'Component Item No.', 'Quantity per', 'Scrap factor'], ...BOM] },
      { name: 'Stock 30-11-2026.xlsx', sheets: { Inventory: [['Item No.', 'Description', 'Item type', 'Inventory', 'Qty. on Sales Order', 'Qty. on Purch. Order', 'Reorder Point', 'Safety Stock Quantity', 'Unit Cost'], ...inv] } },
      { name: 'Sales by month.csv', rows: [['Month', 'Item No.', 'Quantity'], ...sales] },
      { name: 'Vendors.csv', rows: [['Vendor No.', 'Name', 'Lead Time (days)', 'Country'], ...Object.entries(S).map(([k, s]) => [k, s.name, s.lead, 'United Kingdom'])] },
      { name: 'Purchase lines.csv', rows: [['Document No.', 'Vendor No.', 'Item No.', 'Order Date', 'Promised Receipt Date', 'Receipt Date', 'Quantity', 'Quantity Received', 'Direct Unit Cost', 'Status'], ...po.map(x => [x.po, x.supplier, x.code, x.od, x.due, x.rec, x.qty, x.recQty, x.cost, x.status])] },
      { name: 'Works orders.csv', rows: [['Order No.', 'Item No.', 'Planned Start', 'Due Date', 'Actual Start', 'Actual Finish', 'Quantity', 'Finished Quantity', 'Status'], ...prod] }],
    matching: { dates: 'ymd', stockDate: '2026-11-30' } };
}

/* ---------- 4. Messy-data pet shop: Whiskers Corner (25 products, deliberately untidy) ---------- */
function messyShop() {
  const R = rng(4004), M = months(9);
  const names = ['Dog food 2kg', 'Dog food 12kg', 'Puppy food 2kg', 'Cat pouches 12pk', 'Dry cat food 2kg', 'Kitten food', 'Cat litter 10L', 'Pellet litter 30L', 'Dog chews', 'Cat treats',
    'Rabbit food', 'Hay 1kg', 'Bird seed', 'Fish flakes', 'Dog lead', 'Dog collar', 'Cat toy mice', 'Dog ball', 'Pet shampoo', 'Flea spray', 'Dog bed', 'Cat bed', 'Food bowl', 'Poo bags', 'Grooming brush'];
  const P = names.map((nm, i) => ({ code: `WC-${pad(i + 1, 3)}`, name: nm, cost: r2(1 + R() * 15), base: Math.round(3 + R() * 30), stock: Math.round(5 + R() * 40) }));
  const noCost = new Set(['WC-004', 'WC-011', 'WC-019', 'WC-023']), noSales = new Set(['WC-017', 'WC-022', 'WC-025']);
  const shown = c => ({ 'WC-002': 'wc-002', 'WC-007': 'WC007', 'WC-013': ' WC-013' })[c] || c; // how the sales system writes some codes
  const fmt = (d, i) => i % 3 === 0 ? `${pad(d.getDate(), 2)}/${pad(d.getMonth() + 1, 2)}/${d.getFullYear()}` : i % 3 === 1 ? `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}` : `${pad(d.getDate(), 2)}-${pad(d.getMonth() + 1, 2)}-${d.getFullYear()}`;
  const sales = []; let k = 0;
  for (const m of M) for (const p of P) { if (noSales.has(p.code)) continue; const u = demand(R, p.base, m, null, 0); if (!u) continue; sales.push([fmt(addDays(m, 10), k++), shown(p.code), p.name, u]); }
  const stockRows = P.map(p => [p.code, p.name, p.code === 'WC-015' ? -3 : p.stock, noCost.has(p.code) ? null : p.cost]);
  stockRows.splice(8, 0, ['WC-008', 'Pellet litter 30L', P[7].stock, P[7].cost]); // a repeated row
  stockRows.splice(14, 0, ['WC-014', 'Fish flakes (old price)', P[13].stock + 4, r2(P[13].cost * 0.9)]); // a conflicting row
  stockRows.push(['TOTAL', null, P.reduce((a, p) => a + p.stock, 0), null]);
  return { id: 'messy-pet-shop', name: 'Whiskers Corner', sector: 'Independent pet shop with untidy records', package: 'health-check', size: '25 products, 9 months of sales, three spreadsheets',
    description: 'A small pet shop whose records were kept by hand in spreadsheets. The data has the problems real files often have, to show how SCIE finds and explains them.',
    contains: ['Stock list with costs (some missing)', 'Sales lines for 9 months, dates written three different ways', 'A supplier list with gaps'],
    missing: ['No stock date on the stock report (the customer enters 30 Nov 2026 as the stock date when matching columns)', 'Four products have no cost', 'Three products have no sales recorded', 'Only 9 months of sales', 'No purchase orders', 'Supplier names and lead times are incomplete'],
    expect: ['Product codes written differently in the stock and sales files (capitals, spaces, missing dash) are found', 'A repeated stock row and a conflicting row for the same product are found', 'Dates written three ways (03/04/2026, 2026-04-03, 03-04-2026) are flagged; once "day first" is chosen, all are read', 'Missing costs: money figures are "at least" amounts', 'Short sales history: forecasts with lower confidence', 'A negative stock figure and a TOTAL row are found and left out'],
    files: [
      { name: 'stock.xlsx', sheets: { Sheet1: [['Item', 'desc', 'qty', 'cost'], ...stockRows] } },
      { name: 'sales.csv', rows: [['date', 'item', 'description', 'qty'], ...sales] },
      { name: 'suppliers.xlsx', sheets: { Sheet1: [['supplier', 'name', 'lead time'], ['SUP1', 'Northfield Pet Foods', 7], ['SUP2', null, null], ['SUP3', 'Coastal Pet Accessories', null], ['SUP2', null, null]] } }],
    matching: { productOnly: true, salesLines: true, caseFold: true, dates: 'dmy', stockDate: '2026-11-30' } };
}

/* ---------- 5. A well-run garden centre: clean, complete data (expected quality GREEN) ---------- */
function gardenCentre() {
  const R = rng(5005), M = months(24);
  const supp = { HGS: { name: 'Harlow Garden Supplies', lead: 7, lateRate: 0.03, shortRate: 0 }, MPC: { name: 'Meadow Plant Company', lead: 5, lateRate: 0.02, shortRate: 0 },
    GTW: { name: 'Greenway Tools Wholesale', lead: 10, lateRate: 0.04, shortRate: 0 }, PPS: { name: 'Pennine Pots and Stone', lead: 14, lateRate: 0.03, shortRate: 0 } };
  const ranges = [['Compost and soil', 'HGS', ['Multi-purpose compost 50L', 'Peat-free compost 40L', 'Topsoil 30L', 'Seed compost 20L', 'Ericaceous compost 40L', 'Bark mulch 70L'], [3, 6]],
    ['Plants', 'MPC', ['Lavender 2L', 'Rosemary 2L', 'Heather 1L', 'Hebe 3L', 'Geranium 1L', 'Fuchsia 1L', 'Box ball 5L', 'Bay tree 10L', 'Herb trio pack', 'Strawberry plants 6pk'], [2, 12]],
    ['Tools', 'GTW', ['Hand trowel', 'Hand fork', 'Secateurs', 'Garden spade', 'Garden fork', 'Hoe', 'Rake', 'Watering can 10L', 'Hose 30m', 'Hose reel'], [4, 25]],
    ['Pots and stone', 'PPS', ['Terracotta pot 20cm', 'Terracotta pot 30cm', 'Glazed pot 35cm', 'Plastic pot 15cm 10pk', 'Plant saucer 25cm', 'Stepping stone', 'Gravel bag 20kg', 'Slate chippings 20kg'], [2, 18]],
    ['Feed and care', 'HGS', ['Tomato feed 1L', 'Rose feed 1kg', 'Lawn feed 2kg', 'Slug pellets 650g', 'Bird food 2kg', 'Plant support canes 10pk'], [2, 7]]];
  const P = []; let n = 1;
  for (const [cat, sup, names, [lo, hi]] of ranges) for (const nm of names) { const cost = r2(lo + R() * (hi - lo)); P.push({ code: `HG-${pad(n++, 4)}`, name: nm, cat, sup, cost, price: r2(cost * (1.8 + R() * 0.6)), base: Math.round(8 + R() * 30), season: cat === 'Plants' || cat === 'Compost and soil' ? { amp: 0.45, peak: 4 } : cat === 'Tools' ? { amp: 0.2, peak: 3 } : null }); }
  const sales = []; for (const p of P) for (const m of M) sales.push([m, p.code, demand(R, p.base, m, p.season, 0)]);
  const items = P.map(p => ({ code: p.code, supplier: p.sup, cost: p.cost, orderQty: Math.round(p.base * 1.2), orderEvery: 1 }));
  const po = purchaseOrders(R, items, supp, 12, 'GPO'), onOrder = new Map();
  po.filter(x => x.status === 'Open').forEach(x => onOrder.set(x.code, (onOrder.get(x.code) || 0) + x.qty));
  // healthy stock: about six weeks of December sales, with safety stock and reorder levels set from sales
  const stock = P.map(p => { const dec = p.base * (p.season ? 1 + p.season.amp * Math.cos(2 * Math.PI * (11 - p.season.peak) / 12) : 1), ss = Math.max(2, Math.round(dec * 0.4));
    return [p.code, p.name, Math.round(dec * 1.5 + 4), onOrder.get(p.code) || 0, Math.round(dec * 0.9 + ss), ss, p.cost, '30/11/2026']; });
  return { id: 'garden-centre', name: 'Hilltop Garden Centre', sector: 'Garden centre (retail), well-kept records', package: 'diagnostic-stock', size: `${P.length} products, 4 suppliers, 24 months of sales, 12 months of purchase orders`,
    description: 'A garden centre with clean, complete records exported from its till and stock system: what good data looks like. Its report passes every automatic quality check.',
    contains: ['Product list with categories, costs and prices', 'Stock count at 30 Nov 2026 with costs, quantities on order, reorder levels and safety stock', 'Monthly sales for 24 months', 'Supplier list with lead times', 'Purchase orders with promised and received dates'],
    missing: ['No bills of materials (it buys and sells finished products)'],
    expect: ['Seasonal demand recognised: compost and plants peak in spring', 'Stock, sales and purchase orders agree with each other', 'Reordering advice uses lead times measured from its own orders', 'Supplier deliveries are reliable'],
    quality: { expected: 'green', why: 'Complete, consistent data: every automatic quality check passes, so the report can be released without a person.' },
    files: [
      { name: 'Products.xlsx', sheets: { Products: [['SKU', 'Product name', 'Category', 'Supplier', 'Cost price', 'Selling price'], ...P.map(p => [p.code, p.name, p.cat, p.sup, p.cost, p.price])] } },
      { name: 'Stock count.csv', rows: [['SKU', 'Description', 'On hand', 'On order', 'Reorder level', 'Safety stock', 'Unit cost', 'Count date'], ...stock] },
      { name: 'Sales by month.xlsx', sheets: { Sales: [['Month', 'SKU', 'Units sold'], ...sales] } },
      { name: 'Suppliers.csv', rows: [['Supplier ID', 'Supplier name', 'Lead time (days)'], ...Object.entries(supp).map(([k, s]) => [k, s.name, s.lead])] },
      { name: 'Purchase orders.xlsx', sheets: { 'PO lines': [['PO number', 'Supplier', 'SKU', 'Order date', 'Due date', 'Date received', 'Qty ordered', 'Qty received', 'Unit cost', 'Status'], ...po.map(x => [x.po, x.supplier, x.code, x.od, x.due, x.rec, x.qty, x.recQty, x.cost, x.status])] } }],
    matching: { productOnly: true, dates: 'dmy' } };
}

/* ---------- 6. A new gift shop: too little history (expected quality RED) ---------- */
function giftShop() {
  const R = rng(6006), M = months(3);
  const names = ['Scented candle', 'Greetings card pack', 'Photo frame 6x4', 'Photo frame 7x5', 'Ceramic mug', 'Tea towel', 'Notebook A5', 'Jigsaw 500pc', 'Soap gift set', 'Keyring', 'Wooden coasters 4pk', 'Christmas bauble set'];
  const P = names.map((nm, i) => ({ code: `GS${pad(i + 1, 3)}`, name: nm, cost: r2(1.5 + R() * 9), base: Math.round(4 + R() * 20) }));
  const sales = []; for (const m of M) for (const p of P) sales.push([m, p.code, demand(R, p.base, m, null, 0)]);
  return { id: 'new-gift-shop', name: 'Little Lane Gifts', sector: 'New gift shop (retail), opened September 2026', package: 'diagnostic-stock', size: '12 products, 3 months of sales',
    description: 'A gift shop that opened in September 2026. Its data is tidy, but three months of sales is too little to judge stock cover or forecast demand.',
    contains: ['Product list with costs and prices', 'Stock count at 30 Nov 2026', 'Monthly sales for 3 months'],
    missing: ['Only 3 months of sales (at least 6 are needed, 12 or more is best)', 'No supplier list or purchase orders'],
    expect: ['SCIE reads every file and matches every column', 'It explains that 3 months of sales cannot support forecasts or stock cover', 'It asks for more sales history instead of producing a report that could mislead'],
    quality: { expected: 'red', why: 'Too little sales history: SCIE does not release a report, and tells the business what to add.' },
    files: [
      { name: 'Products.csv', rows: [['Code', 'Name', 'Cost', 'Price'], ...P.map(p => [p.code, p.name, p.cost, r2(p.cost * 2.4)])] },
      { name: 'Stock.csv', rows: [['Code', 'Qty', 'Count date'], ...P.map(p => [p.code, Math.round(p.base * 1.8), '30/11/2026'])] },
      { name: 'Sales.csv', rows: [['Month', 'Code', 'Qty sold'], ...sales] }],
    matching: { productOnly: true, dates: 'dmy' } };
}

const QUALITY = { 'pet-shop': { expected: 'amber', why: 'Held for a person: the stock count shows rabbit nuggets on order, but no purchase order supports it ("Verify first").' },
  'builders-merchant': { expected: 'amber', why: 'Held for a person: an urgent reorder rests on low-confidence data, and allocated stock exceeds usable stock for some items.' },
  manufacturer: { expected: 'amber', why: 'Held for a person: stock on order for materials is not backed by open purchase orders (a reconciliation gap).' },
  'messy-pet-shop': { expected: 'amber', why: 'Held for a person: only 9 months of sales, duplicate records and missing costs limit the analysis.' } };
function build() { return [petShop(), builders(), manufacturer(), messyShop(), gardenCentre(), giftShop()].map(b => Object.assign(b, { label: LABEL, snapshot: '2026-11-30', quality: b.quality || QUALITY[b.id] })); }
const csvCell = v => { if (v === null || v === undefined) return ''; if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1, 2)}-${pad(v.getDate(), 2)}`; const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function toBuffers(X, b) { // file name → Buffer, using SheetJS for Excel files
  return b.files.map(f => { if (f.rows) return { name: f.name, buf: Buffer.from(f.rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n', 'utf8') };
    const wb = X.utils.book_new(); for (const [n, rows] of Object.entries(f.sheets)) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows, { cellDates: true }), n);
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['About this file'], [LABEL], [`${b.name} is an invented business created by Chain Genius Consulting to demonstrate SCIE.`]]), 'Read me');
    return { name: f.name, buf: Buffer.from(X.write(wb, { type: 'buffer', bookType: 'xlsx' })) }; });
}
const manifest = list => list.map(b => ({ id: b.id, name: b.name, sector: b.sector, package: b.package, size: b.size, description: b.description, contains: b.contains, missing: b.missing, expect: b.expect, quality: b.quality, label: b.label, snapshot: b.snapshot, matching: b.matching, files: b.files.map(f => f.name) }));
module.exports = { build, toBuffers, manifest, LABEL };
if (require.main === module) {
  const fs = require('fs'), path = require('path'), vm = require('vm'), out = process.argv[2]; if (!out) { console.error('usage: node examples/generate.js <output folder>'); process.exit(2); }
  const ctx = vm.createContext({ console, Buffer, TextDecoder, Uint8Array, Date }); ctx.globalThis = ctx; vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'xlsx.mini.min.js'), 'utf8'), ctx);
  const list = build();
  for (const b of list) { const dir = path.join(out, b.id); fs.mkdirSync(dir, { recursive: true }); for (const f of toBuffers(ctx.XLSX, b)) fs.writeFileSync(path.join(dir, f.name), f.buf); }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest(list), null, 1)); console.log('examples written to', out);
}
