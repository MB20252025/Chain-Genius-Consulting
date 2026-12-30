// The fictional pet shop one month earlier (31 Oct 2026), for the ready-made SCIE Monitor and Quarterly Stock Review demonstrations
// (owner brief 30 Dec 2026): a comparison needs two stock dates. Derived from the generated November business (examples/generate.js)
// so the two months are the same invented business: October's stock = November's stock + November's sales − November's deliveries;
// purchase orders received after 31 October are still open on that date; the sales history stops at October. Fictional data only.
const CUT = Date.UTC(2026, 9, 31, 23, 59, 59), NOV = Date.UTC(2026, 10, 1);
const t = v => (v instanceof Date ? v.getTime() : v ? Date.parse(v) : NaN);
export function petShopOctober(GEN) {
  const b = GEN.build().find(x => x.id === 'pet-shop'), f = n => b.files.find(x => x.name === n);
  const sales = f('Monthly sales.xlsx').sheets['Sales by month'], pos = f('Purchase orders.xlsx').sheets['PO lines'], stock = f('Stock count Nov 2026.csv').rows;
  const salesNov = new Map(), recNov = new Map(), openOct = new Map();
  for (const r of sales.slice(1)) if (t(r[0]) >= NOV) salesNov.set(r[1], (salesNov.get(r[1]) || 0) + (+r[2] || 0));
  const poOct = [pos[0]];
  for (const r of pos.slice(1)) { const od = t(r[3]), rec = t(r[5]);
    if (rec >= NOV && rec <= Date.UTC(2026, 10, 30, 23, 59, 59)) recNov.set(r[2], (recNov.get(r[2]) || 0) + (+r[7] || 0));
    if (od > CUT) continue;
    if (!(rec <= CUT)) { poOct.push([r[0], r[1], r[2], r[3], r[4], '', r[6], 0, r[8], 'Open']); openOct.set(r[2], (openOct.get(r[2]) || 0) + (+r[6] || 0)); }
    else poOct.push(r); }
  const stockOct = [stock[0], ...stock.slice(1).map(r => [r[0], Math.max(0, (+r[1] || 0) + (salesNov.get(r[0]) || 0) - (recNov.get(r[0]) || 0)), openOct.get(r[0]) || 0, r[3], r[4], '31/10/2026'])];
  const files = b.files.map(x => x.name === 'Stock count Nov 2026.csv' ? { name: 'Stock count Oct 2026.csv', rows: stockOct }
    : x.name === 'Monthly sales.xlsx' ? { name: x.name, sheets: { 'Sales by month': [sales[0], ...sales.slice(1).filter(r => t(r[0]) < NOV)] } }
    : x.name === 'Purchase orders.xlsx' ? { name: x.name, sheets: { 'PO lines': poOct } } : x);
  return { ...b, snapshot: '2026-10-31', files };
}
