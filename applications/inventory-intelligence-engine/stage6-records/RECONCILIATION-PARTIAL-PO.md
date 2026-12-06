# Stage 6: partly received open POs in the PO reconciliation (owner approval 6 Dec 2026)

**Defect.** The reconciliation of inventory On_Order_Qty against purchase orders counted an open PO's full Ordered_Qty,
even when part of it had already been received. PO-supported on-order was overstated and a false High
"reconciliation difference" warning was raised.

**Correction (commit 5025610, js/calculations.js).** An open PO counts Ordered_Qty minus Received_Qty. A PO with status
Received but a receipt date after the snapshot stays fully outstanding (unchanged documented assumption).
Scheduled supply used in planning (`sched`) is unchanged.

**Effect, original figures preserved.** `reconciliation-before-5025610.json` (engine at 86322f5) and
`reconciliation-after-5025610.json` (5025610), per workbook: reconciliation warning text, number of materials with a
gap, PO-supported total. 24 workbooks: every test fixture plus Wave 1 development scenarios SP1, SP2, SP6 and C5.

| Workbook | Before | After |
| --- | --- | --- |
| DEV-W1-SP6 (synthetic, development) | PO-supported 457,270 vs inventory 403,656; High warning; 16 materials differ | 403,656 vs 403,656; no warning; 0 materials differ |
| The other 23 workbooks | - | Identical |

Synthetic development data only; no real-world claim.
