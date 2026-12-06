# Stage 6: partly received open POs (owner approvals 6 Dec 2026)

**Defect.** An open PO that had been partly received was counted at its full Ordered_Qty, both in the PO
reconciliation and in scheduled supply used by planning (MRP and the alternative-supply comparison). That overstated
what is still to arrive: the reconciliation raised a false High "reconciliation difference" warning, and planning
assumed more incoming supply than exists, so order quantities were too low and act-by dates too late.

**Correction.** Reconciliation and scheduled supply now use the same outstanding quantity: Ordered_Qty minus
Received_Qty (never below 0). A PO with status Received but a receipt date after the snapshot stays fully outstanding
(unchanged documented assumption).

- Commit 5025610: reconciliation.
- Commit following 25b1dd6: scheduled supply (planning).

## Effect, original figures preserved

`reconciliation-before-5025610.json` / `reconciliation-after-5025610.json`: reconciliation warning text, materials with
a gap and PO-supported total per workbook.

`planning-before.json` / `planning-after.json`: a hash of every engine output section (MRP, feasibility, forecasts,
client questions, confidence and every result field) for 30 workbooks (all 23 test fixtures, 3 of which are deliberately
unreadable import fixtures, and 7 Wave 1 development scenarios), plus SP6's full MRP rows before and after.

| Workbook | What changed | Before | After |
| --- | --- | --- | --- |
| DEV-W1-SP6 (synthetic) | Reconciliation | PO-supported 457,270 vs inventory 403,656; High warning | 403,656 vs 403,656; no warning |
| DEV-W1-SP6 (synthetic) | MRP, 16 of 75 materials | Scheduled receipts 457,270; net requirement 568,276; planned value GBP 15,263,872 | 403,656; 620,504; GBP 16,553,311 |
| DEV-W1-SP6 (synthetic) | MRP status | - | 2 Covered -> Plan, 2 Plan -> Order soon, 1 Plan -> ORDER NOW; act-by date earlier on 15 materials |
| Every other workbook (20 readable fixtures, Wave 1 SP1, SP2, C5, C8, IN1, PM4) | Nothing | - | Identical in every section |

Sections that changed for SP6: MRP, scheduled supply, alternative-supply comparison and its memo. Forecasts, feasibility,
findings inputs, confidence and client questions are unchanged.

Synthetic development data only; no real-world claim.
