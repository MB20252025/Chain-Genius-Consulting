// "Products still being bought without recent sales" (owner approval 28 Dec 2026): the customer-facing release of the shadow check
// IN-DEAD-BOUGHT. Only High and Medium confidence items, never those marked possibly seasonal (they stay on the owner's case page).
// The amount is the value of recent orders: money already spent or committed, never presented as money that can be recovered.
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const releasable = items => (items || []).filter(x => x && (x.confidence === 'High' || x.confidence === 'Medium') && !x.possiblySeasonal);

export function deadStockHtml(items) {
  const R = releasable(items); if (!R.length) return '';
  const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const total = R.every(x => typeof x.valueGBP === 'number') ? R.reduce((a, x) => a + x.valueGBP, 0) : null;
  return `<section class="scie-report-sec scie-dead-bought"><h2>Products still being bought without recent sales</h2>
    <p>${R.length} product${R.length === 1 ? ' has' : 's have'} sold before but had no sales in any of the last 6 months, still ${R.length === 1 ? 'has' : 'have'} stock, and ${R.length === 1 ? 'was' : 'were'} ordered again in the last 6 months${total != null ? `: recent orders worth £${total.toLocaleString('en-GB')} in total` : ''}. Each further order adds to stock that is not currently selling.</p>
    <div class="w"><table class="scie-table"><thead><tr><th>Product</th><th>In stock</th><th>Orders in the last 6 months</th><th>Value of those orders</th><th>Latest order</th><th>Confidence</th></tr></thead><tbody>
    ${R.map(x => `<tr><td>${esc(x.id)}${x.name ? ' ' + esc(x.name) : ''}</td><td>${esc(x.onHand)}</td><td>${esc(x.orders)} (${esc(x.orderedQty)} units)</td><td>${typeof x.valueGBP === 'number' ? '£' + x.valueGBP.toLocaleString('en-GB') : 'No cost recorded'}</td><td>${esc(fmt(x.lastOrder))}</td><td>${esc(x.confidence)}</td></tr>`).join('')}
    </tbody></table></div>
    <p><strong>What to check:</strong> whether these orders are still needed (for example a standing order nobody has reviewed), and whether the product is being replaced or should be sold off before more is bought.</p>
    <p class="scie-note">The value is what the recent orders cost: money already spent or committed, not money that can be recovered. Confidence is High with 12 or more months of sales history and 2 or more recent orders, otherwise Medium. Products whose quiet months match the same months a year earlier (possibly bought ahead of a season) are not listed here.</p></section>`;
}
