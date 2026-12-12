/* Public dataset library: converters (11–12 Dec 2026). Each turns a downloaded public dataset (kept OUTSIDE the repository) into
 * a customer-style export: the source's own sheet and column names, as a business would send it. The runner then takes it
 * through SCIE's matching screen logic with the choices a consultant would make. Nothing here is customer data, and no data is
 * written into the repository. Every derived or assumed value is listed in the source's "derived" notes and in sources.json.
 */
'use strict';
const fs = require('fs'), path = require('path');

// ---- small readers ------------------------------------------------------------------------------------------------------------
const decode = buf => (buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le').slice(1) : buf.toString('utf8').replace(/^﻿/, ''));
function tsv(file, cols) { // AdventureWorks install CSVs: tab-separated, no heading row (some use "+|" and "&|" separators)
  const t = decode(fs.readFileSync(file)), plus = t.includes('&|');
  const rows = plus ? t.split('&|').map(r => r.replace(/^\r?\n/, '')).filter(r => r.trim()) : t.split(/\r?\n/).filter(r => r.length);
  return rows.map(r => { const v = plus ? r.split('+|') : r.split('\t'); const o = {}; cols.forEach((c, i) => { o[c] = v[i] === undefined || v[i] === '' ? null : v[i]; }); return o; });
}
function csv(file) { // RFC-4180 CSV with a heading row (quoted fields, embedded commas and newlines)
  const t = decode(fs.readFileSync(file)), out = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); out.push(row); row = []; f = ''; } else f += c; }
  if (f.length || row.length) { row.push(f); out.push(row); }
  const head = out.shift(); return out.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] === '' ? null : r[i]])));
}
const num = v => (v == null || v === '' ? null : Number(v));
const isoDay = v => (v ? String(v).slice(0, 10) : null);

// ---- AdventureWorks (Microsoft sample OLTP database: FICTIONAL bicycle manufacturer; MIT) ---------------------------------------
/* opts.flatten: explode the multi-level bill of materials down to purchased parts (what a consultant would prepare, because
   SCIE's BOM is one level: finished product -> material). Without it, the BOM is exported as the ERP holds it (one level per
   row, so sub-assemblies that the company makes appear as "materials" with no supplier). */
function adventureWorks(dir, opts) {
  const A = path.join(dir, 'samples', 'databases', 'adventure-works', 'oltp-install-script'), C = JSON.parse(fs.readFileSync(path.join(path.dirname(dir), 'aw-columns.json'), 'utf8'));
  const T = n => tsv(path.join(A, n + '.csv'), C[n]);
  const P = T('Product'), sub = new Map(T('ProductSubcategory').map(r => [r.ProductSubcategoryID, r.Name])), byId = new Map(P.map(p => [p.ProductID, p]));
  const PV = T('ProductVendor'), V = T('Vendor'), BOMr = T('BillOfMaterials').filter(b => !b.EndDate && b.ProductAssemblyID);
  const SOH = new Map(T('SalesOrderHeader').map(h => [h.SalesOrderID, h])), SOD = T('SalesOrderDetail');
  const sold = new Set(SOD.map(d => d.ProductID)), fg = P.filter(p => p.FinishedGoodsFlag === '1' && sold.has(p.ProductID));
  const pv1 = new Map(); PV.forEach(v => { if (!pv1.has(v.ProductID)) pv1.set(v.ProductID, v); });
  const code = id => (byId.get(id) || {}).ProductNumber;
  // bill of materials
  const kids = new Map(); BOMr.forEach(b => { (kids.get(b.ProductAssemblyID) || kids.set(b.ProductAssemblyID, []).get(b.ProductAssemblyID)).push(b); });
  let bom = [];
  if (opts && opts.flatten) { const ex = (id, q, seen, acc) => { for (const b of kids.get(id) || []) { const c = b.ComponentID, qq = q * Number(b.PerAssemblyQty); if (pv1.has(c) || !kids.has(c)) acc.set(c, (acc.get(c) || 0) + qq); else if (!seen.has(c)) ex(c, qq, new Set([...seen, c]), acc); } return acc; };
    fg.forEach(p => { for (const [c, q] of ex(p.ProductID, 1, new Set([p.ProductID]), new Map())) bom.push({ 'Assembly No': p.ProductNumber, 'Component No': code(c), 'Qty Per': Math.round(q * 1e4) / 1e4 }); }); }
  else fg.forEach(p => (kids.get(p.ProductID) || []).forEach(b => bom.push({ 'Assembly No': p.ProductNumber, 'Component No': code(b.ComponentID), 'Qty Per': Number(b.PerAssemblyQty) })));
  const matIds = new Set(bom.map(b => b['Component No']));
  const onOrderSeen = new Set();
  const lastSale = SOD.reduce((m, d) => { const x = isoDay(SOH.get(d.SalesOrderID).OrderDate); return x > m ? x : m; }, ''); // stock taken as at the last sale (the ERP's stock table has no date)
  const mats = P.filter(p => matIds.has(p.ProductNumber));
  const wb = {
    'Product Master': fg.map(p => ({ 'Product No': p.ProductNumber, Name: p.Name, Subcategory: sub.get(p.ProductSubcategoryID) || '', 'Make or Buy': +p.MakeFlag ? 'Make' : 'Buy' /* the ERP's own MakeFlag, as its screens show it */, 'Standard Cost': num(p.StandardCost), 'List Price': num(p.ListPrice), 'Safety Stock Level': num(p.SafetyStockLevel), 'Reorder Point': num(p.ReorderPoint) })),
    'Components': mats.map(p => { const v = pv1.get(p.ProductID); return { 'Component No': p.ProductNumber, Name: p.Name, 'Standard Cost': num(p.StandardCost), 'Make Flag': p.MakeFlag, Vendor: v ? v.BusinessEntityID : null, 'Avg Lead Time': v ? num(v.AverageLeadTime) : null, 'Min Order Qty': v ? num(v.MinOrderQty) : null }; }),
    'Bill of Materials': bom,
    'Sales Order Lines': SOD.filter(d => byId.get(d.ProductID) && byId.get(d.ProductID).FinishedGoodsFlag === '1').map(d => ({ 'Order Date': isoDay(SOH.get(d.SalesOrderID).OrderDate), 'Product No': code(d.ProductID), 'Order Qty': num(d.OrderQty) })),
    'Inventory by Location': T('ProductInventory').filter(r => fg.some(p => p.ProductID === r.ProductID) || matIds.has(code(r.ProductID))).map(r => { const p = byId.get(r.ProductID), v = pv1.get(r.ProductID), first = !onOrderSeen.has(r.ProductID); onOrderSeen.add(r.ProductID); return { 'Stock Date': lastSale, 'Product No': p.ProductNumber, Type: p.FinishedGoodsFlag === '1' ? 'Finished_Good' : 'Raw_Material', Location: r.LocationID, Quantity: num(r.Quantity), 'On Order': first && v ? num(v.OnOrderQty) || 0 : 0 /* a vendor-level figure: on the first location row only */, 'Reorder Point': num(p.ReorderPoint), 'Safety Stock Level': num(p.SafetyStockLevel), 'Standard Cost': num(p.StandardCost) }; }),
    'Vendors': V.map(v => ({ 'Vendor ID': v.BusinessEntityID, 'Vendor Name': v.Name, 'Credit Rating': num(v.CreditRating) })),
  };
  const POH = new Map(T('PurchaseOrderHeader').map(h => [h.PurchaseOrderID, h])), ST = { 1: 'Pending', 2: 'Approved', 3: 'Rejected', 4: 'Complete' };
  wb['Purchase Order Lines'] = T('PurchaseOrderDetail').filter(d => matIds.has(code(d.ProductID))).map(d => { const h = POH.get(d.PurchaseOrderID); return { 'PO Number': d.PurchaseOrderID, Vendor: h.VendorID, 'Component No': code(d.ProductID), 'Order Date': isoDay(h.OrderDate), 'Due Date': isoDay(d.DueDate), 'Ship Date': isoDay(h.ShipDate), 'Order Qty': num(d.OrderQty), 'Received Qty': num(d.ReceivedQty), 'Unit Price': num(d.UnitPrice), Status: ST[h.Status] || h.Status }; });
  wb['Work Orders'] = T('WorkOrder').filter(w => fg.some(p => p.ProductID === w.ProductID)).map(w => ({ 'Work Order': w.WorkOrderID, 'Product No': code(w.ProductID), 'Start Date': isoDay(w.StartDate), 'Due Date': isoDay(w.DueDate), 'End Date': isoDay(w.EndDate), 'Order Qty': num(w.OrderQty), 'Stocked Qty': num(w.StockedQty), Status: w.EndDate ? 'Complete' : 'Open' }));
  return { sheets: wb, facts: { products: fg.length, materials: mats.length, bomRows: bom.length, salesLines: wb['Sales Order Lines'].length, poLines: wb['Purchase Order Lines'].length, workOrders: wb['Work Orders'].length, subAssembliesInBom: mats.filter(p => p.MakeFlag === '1').length } };
}

// ---- Northwind (Microsoft sample database: FICTIONAL food wholesaler "Northwind Traders"; MIT) -----------------------------------
function northwind(dir) {
  const sql = decode(fs.readFileSync(path.join(dir, 'samples', 'databases', 'northwind-pubs', 'instnwnd.sql')));
  /* INSERT statements in two styles: with a column list (possibly over several lines) or VALUES only (then defaultCols) */
  const ins = (tbl, defaultCols) => { const out = [], pre = new RegExp(`INSERT\\s+(?:INTO\\s+)?"?\\[?${tbl.replace(/ /g, '[ ]')}\\]?"?\\s*`, 'gi'); let m;
    while ((m = pre.exec(sql))) { let k = pre.lastIndex, cols = defaultCols;
      if (sql[k] === '(') { const e = sql.indexOf(')', k); cols = sql.slice(k + 1, e).split(',').map(x => x.trim().replace(/[\[\]"]/g, '')); k = e + 1; }
      const vm = /\s*VALUES\s*\(/iy; vm.lastIndex = k; if (!vm.exec(sql)) continue; k = vm.lastIndex;
      const vals = []; let cur = '', q = false;
      for (; k < sql.length; k++) { const c = sql[k]; if (q) { if (c === "'") { if (sql[k + 1] === "'") { cur += "'"; k++; } else q = false; } else cur += c; continue; }
        if (c === "'") { q = true; if (cur.trim() === 'N') cur = ''; } else if (c === ',') { vals.push(cur.trim()); cur = ''; } else if (c === ')') { vals.push(cur.trim()); break; } else cur += c; }
      if (cols) out.push(Object.fromEntries(cols.map((c, i) => [c, vals[i] === 'NULL' ? null : vals[i]]))); pre.lastIndex = k; }
    return out; };
  const P = ins('Products'), O = new Map(ins('Orders').map(o => [o.OrderID, o])), D = ins('Order Details', ['OrderID', 'ProductID', 'UnitPrice', 'Quantity', 'Discount']), S = ins('Suppliers'), Cat = new Map(ins('Categories').map(c => [c.CategoryID, c.CategoryName]));
  const iso = v => { if (!v) return null; const m = String(v).match(/(\d{4})(\d{2})(\d{2})|(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? (m[1] ? `${m[1]}-${m[2]}-${m[3]}` : m[4] ? `${m[4]}-${m[5]}-${m[6]}` : `${m[9]}-${String(m[7]).padStart(2, '0')}-${String(m[8]).padStart(2, '0')}`) : null; };
  const lines = D.map(d => ({ 'Order Date': iso((O.get(d.OrderID) || {}).OrderDate), 'Product ID': d.ProductID, Quantity: num(d.Quantity) })).filter(l => l['Order Date']);
  const last = lines.map(l => l['Order Date']).sort().pop();
  return { sheets: {
    Products: P.map(p => ({ 'Product ID': p.ProductID, 'Product Name': p.ProductName, Category: Cat.get(p.CategoryID) || '', 'Quantity Per Unit': p.QuantityPerUnit, 'Unit Price': num(p.UnitPrice), Supplier: p.SupplierID, Discontinued: p.Discontinued === '1' ? 'Y' : 'N' })),
    'Order Details': lines,
    'Stock Levels': P.map(p => ({ 'Product ID': p.ProductID, 'Units In Stock': num(p.UnitsInStock), 'Units On Order': num(p.UnitsOnOrder), 'Reorder Level': num(p.ReorderLevel), 'As At': last })),
    Suppliers: S.map(s => ({ 'Supplier ID': s.SupplierID, 'Company Name': s.CompanyName, Country: s.Country })) },
    facts: { products: P.length, orderLines: lines.length, firstOrder: lines.map(l => l['Order Date']).sort()[0], lastOrder: last, discontinued: P.filter(p => p.Discontinued === '1').length } };
}

// ---- Olist (REAL Brazilian e-commerce marketplace orders, 2016–2018; MIT on the official GitHub repository) --------------------
function olist(dir) {
  const D = path.join(dir, 'datasets'), O = new Map(csv(path.join(D, 'olist_orders_dataset.csv')).map(o => [o.order_id, o])), I = csv(path.join(D, 'olist_order_items_dataset.csv'));
  const P = csv(path.join(D, 'olist_products_dataset.csv')), tr = new Map(csv(path.join(D, 'product_category_name_translation.csv')).map(r => [r.product_category_name, r.product_category_name_english]));
  const lines = I.map(i => { const o = O.get(i.order_id) || {}; return { order_purchase_timestamp: o.order_purchase_timestamp, product_id: i.product_id, qty: 1, price: num(i.price), seller_id: i.seller_id, order_status: o.order_status }; }).filter(l => l.order_purchase_timestamp && l.order_status !== 'canceled' && l.order_status !== 'unavailable');
  const price = new Map(); lines.forEach(l => { const a = price.get(l.product_id) || []; a.push(l.price); price.set(l.product_id, a); });
  const counts = new Map(); lines.forEach(l => counts.set(l.product_id, (counts.get(l.product_id) || 0) + 1));
  return { lines, products: P.map(p => ({ product_id: p.product_id, category: tr.get(p.product_category_name) || p.product_category_name || '', median_price: (a => a && a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : null)(price.get(p.product_id)) })), counts,
    facts: { orderItems: I.length, saleLines: lines.length, products: P.length, soldOnce: [...counts.values()].filter(n => n === 1).length, first: lines.map(l => l.order_purchase_timestamp).sort()[0], last: lines.map(l => l.order_purchase_timestamp).sort().pop() } };
}

module.exports = { adventureWorks, northwind, olist, csv, tsv };
