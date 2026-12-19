// A representative fictional business for challenging SCIE's findings (19 Dec 2026): "Northfield Trade Supplies", a wholesaler
// that buys and resells. Seeded, so every run produces the same workbook. Each product group is built to test one finding, and
// the steady and seasonal products exist to check that findings do NOT appear where they should not.
//   S01-S12  steady sales, healthy stock: no finding should name them (S03 also has one very old open order)
//   G01-G04  sales rising in each of the last 3 months; G01 low stock with an open order due after it runs out; G03 low stock, an
//            order 10 days overdue
//   SEA1-2   seasonal: high every September to November, both years; must not be reported as rising
//   F01-F03  sales fallen in each of the last 3 months; F01 still has stock on order; F02 holds a lot; F03 holds little (silent)
//   SP1      one month about 6 times the others within the last 12, with stock on order
//   forecasts: S05-S12 are forecast about 35% above actual sales; the other products have no forecast
// Suppliers: SUP-A on time (21 days), SUP-B usually 8 days late (stated 21, takes about 29), SUP-C on time (14 days).
// Goods received are in their own sheet, linked to the orders by order number and product.
export const SNAP = '2026-11-30';
export function build(XLSX) {
  let seed = 20261219; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const noise = (v, p) => Math.max(0, Math.round(v * (1 + (rnd() * 2 - 1) * p)));
  const months = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(2024, 11 + i, 1))); // Dec 2024 .. Nov 2026
  const D = s => new Date(s + 'T00:00:00Z'), add = (d, n) => new Date(+d + n * 864e5), snap = D(SNAP);
  const P = [];
  const prod = (sku, name, sup, cost, price, sales, stock, extra) => P.push(Object.assign({ sku, name, sup, cost, price, sales, stock }, extra || {}));
  for (let i = 1; i <= 12; i++) { const base = 30 + i * 3; prod('S' + String(i).padStart(2, '0'), 'Steady line ' + i, i % 3 ? 'SUP-A' : 'SUP-C', 4 + i / 2, 9 + i, months.map(() => noise(base, 0.08)), Math.round(base * 1.6), { forecast: i >= 5 ? 1.35 : null }); }
  const grow = (base, last3) => months.map((m, k) => (k < 21 ? noise(base, 0.06) : last3[k - 21]));
  prod('G01', 'Growth line 1 (low stock, late order)', 'SUP-A', 6, 14, grow(30, [50, 58, 66]), 20);
  prod('G02', 'Growth line 2', 'SUP-A', 5, 12, grow(28, [44, 50, 55]), 140);
  prod('G03', 'Growth line 3 (order overdue)', 'SUP-B', 7, 15, grow(25, [40, 46, 52]), 30);
  prod('G04', 'Growth line 4', 'SUP-C', 3, 8, grow(40, [62, 70, 78]), 260);
  const seasonal = base => months.map(m => { const mo = m.getUTCMonth(); return noise(mo >= 8 && mo <= 10 ? base * 2.6 : base, 0.06); });
  prod('SEA1', 'Seasonal line 1', 'SUP-C', 4, 10, seasonal(20), 70); prod('SEA2', 'Seasonal line 2', 'SUP-A', 5, 11, seasonal(16), 60);
  const fall = (base, last3) => months.map((m, k) => (k < 21 ? noise(base, 0.06) : last3[k - 21]));
  prod('F01', 'Falling line 1 (still on order)', 'SUP-A', 6, 13, fall(40, [14, 12, 10]), 90);
  prod('F02', 'Falling line 2 (large stock)', 'SUP-C', 4, 9, fall(36, [12, 11, 9]), 300);
  prod('F03', 'Falling line 3 (little stock)', 'SUP-C', 4, 9, fall(30, [10, 9, 8]), 15);
  prod('SP1', 'One-off order line', 'SUP-A', 5, 12, months.map((m, k) => (k === 16 ? 70 : noise(12, 0.08))), 30);
  // purchase orders: every product reordered about every 2 months over 2 years; receipts in their own sheet
  const sup = { 'SUP-A': { lt: 21, late: 0 }, 'SUP-B': { lt: 21, late: 8 }, 'SUP-C': { lt: 14, late: 0 } }, POs = [], GRN = []; let n = 1000;
  for (const p of P) { const avg = p.sales.slice(-12).reduce((a, b) => a + b, 0) / 12;
    for (let k = 0; k < 11; k++) { const od = add(D('2024-12-05'), k * 60 + (P.indexOf(p) % 20)); if (od > add(snap, -40)) break;
      const s = sup[p.sup], due = add(od, s.lt), rec = add(due, s.late + Math.round(rnd() * 2)), q = Math.max(10, Math.round(avg * 2 / 10) * 10), po = 'PO-' + (++n);
      POs.push({ Purchase_Order_ID: po, Supplier_ID: p.sup, SKU: p.sku, Order_Date: od, Promised_Delivery_Date: due, Ordered_Units: q, Unit_Cost_GBP: p.cost, PO_Status: 'Closed' });
      GRN.push({ GRN_ID: 'GRN-' + n, Purchase_Order_ID: po, SKU: p.sku, Receipt_Date: rec, Received_Units: q }); } }
  // open orders: G01 due after its stock runs out; G03 10 days overdue; F01 still on order; SP1 on order; S03 a very old open line
  const open = (sku, s, od, due, q, st) => POs.push({ Purchase_Order_ID: 'PO-' + (++n), Supplier_ID: s, SKU: sku, Order_Date: D(od), Promised_Delivery_Date: D(due), Ordered_Units: q, Unit_Cost_GBP: 5, PO_Status: st || 'Open' });
  open('G01', 'SUP-A', '2026-11-25', '2026-12-16', 120); open('G03', 'SUP-B', '2026-10-30', '2026-11-20', 100); open('F01', 'SUP-A', '2026-11-20', '2026-12-11', 120);
  open('SP1', 'SUP-A', '2026-11-22', '2026-12-13', 60); open('S03', 'SUP-C', '2025-03-01', '2025-03-15', 80, 'Overdue');
  const wb = XLSX.utils.book_new(), sheet = (rows, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { cellDates: true }), name);
  sheet(P.map(p => ({ SKU: p.sku, Product_Name: p.name, Standard_Cost_GBP: p.cost, Selling_Price_GBP: p.price, Supplier_ID: p.sup })), 'Products');
  sheet(P.flatMap(p => months.map((m, k) => Object.assign({ Month_Start: m.toISOString().slice(0, 10), SKU: p.sku, Units_Sold: p.sales[k] }, p.forecast && k >= 12 ? { Forecast_Units: Math.round(p.sales[k] * p.forecast) } : {}))), 'Sales History');
  sheet(P.map(p => ({ SKU: p.sku, Stock_On_Hand_Units: p.stock, Allocated_Units: 0, Safety_Stock_Units: Math.round(p.sales.slice(-12).reduce((a, b) => a + b, 0) / 12 * 0.25), Snapshot_Date: snap })), 'Inventory');
  sheet([{ Supplier_ID: 'SUP-A', Supplier_Name: 'Alder Components', Standard_Lead_Time_Days: 21 }, { Supplier_ID: 'SUP-B', Supplier_Name: 'Birch Imports', Standard_Lead_Time_Days: 21 }, { Supplier_ID: 'SUP-C', Supplier_Name: 'Cedar Wholesale', Standard_Lead_Time_Days: 14 }], 'Suppliers');
  sheet(POs, 'Purchase Orders'); sheet(GRN, 'Goods Received');
  return { wb, products: P };
}
