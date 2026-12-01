# Tag-9 test scope: the reduced variant (prepared in the working tree; uncommitted; nothing accepted)

The owner approved this in principle on 29 Nov 2026 (item 2). Every changed protected line is listed below for **individual
approval** (the P-009 principle). Tag-9 is not created. The complete diffs are in `TAG9-REDUCED-VARIANT.patch`.

## 1. Restored byte-identical to Tag-8

Verified by SHA-256: each file matches its Tag-8 version, and its protected line in `checksums.txt` is again the Tag-8 line.

| File | SHA-256 (Tag-8 = now) | Where its additions went | Evidence the move keeps every check |
|---|---|---|---|
| `tests/browser-stage3c-chrome.js` | `eaaa8954…` | `tests/browser-stage3c-phase2.js` (new: the 24 additions + 1 "no page errors" check per mode, 13 × 2 = 26) | The Tag-8 file passes 42/42 on the current code (measured in the last round). The new file: see the full tier, §5. |
| `tests/stage3c/make-library-workbook.js` | `bf70e39b…` | `tests/stage3c/add-product-columns.js` (new helper; replaces the `productExtra` option) | **Verified:** for a 40-product library set, the helper's workbook equals the former `productExtra` output both in memory and after an `.xlsx` round trip. Without extra columns, the restored file's output equals the Phase 2 version's. |
| `tests/stage3c/inventory-eval.js` | `4d5a0a7f…` | `tests/stage3c/inventory-eval-scenarios.js` (new: the d7ed18a version plus a 2-line header) | **Verified:** `inventory-eval-scenarios.js 60` reproduces the committed `inventory-eval-v4-60d.json` byte for byte. The restored tool gives identical values for every field it reports (verified last round). |
| `tests/stage3c/method-eval.js` | `9d546ddf…` | `tests/stage3c/method-eval-seeds.js` (new: d7ed18a version plus header) | **Verified:** `method-eval-seeds.js 20261212` reproduces `method-eval-v4-seed20261212.txt` byte for byte. The Tag-8 tool's default output equals seed 20261205 (verified last round). |

**Reproduction note.** The committed evidence `inventory-eval-v3-*.json`, `inventory-eval-v4-*.json`, `method-eval-v3-*` and
`method-eval-v4-*` was produced by the d7ed18a versions of `inventory-eval.js` and `method-eval.js`. In the reduced variant,
those versions live on as `inventory-eval-scenarios.js` and `method-eval-seeds.js`. Rerun those to reproduce the evidence.

## 2. The four remaining modified protected files: exact changed lines

Each file was slimmed to the changes its own Tag-8 assertions need. Everything else moved to new files. Changed approved lines
in the guard: **4** (was 8).

### 2.1 `tests/test-import-stage1.js`: 1 line changed, 1 line added

```diff
-    'Min_Order_Qty:num:O:BF:no', 'Order_Multiple:num:O:BF:no', 'Active:flag:O:BF'],
+    'Min_Order_Qty:num:O:BF:no', 'Order_Multiple:num:O:BF:no', 'Active:flag:O:BF',
+    'Launch_Month:date:O:BF', 'Launch_Expected_Monthly_Demand:num:O:BF:no', 'Launch_Ramp_Profile:text:O:BF'],
```

**Protected assertion.** "policy items: 14 fields … fields differ" requires the canonical `items` table to have exactly the
specified fields, each with its policy.

**Why it must change.** The approved canonical-model change (28 Nov) added 3 optional fields. **Measured:** without this line,
the Tag-8 test fails with "extra [Launch_Month, Launch_Expected_Monthly_Demand, Launch_Ramp_Profile]". The line extends the
specification. Every existing field's policy is still asserted unchanged.

Count: 616, unchanged.

### 2.2 `tests/test-import-mapping.js`: 4 lines changed (one assertion, its fixture header and its field list)

```diff
-  const QTY17 = ['items.Min_Order_Qty', 'items.Order_Multiple', 'stock.On_Hand_Qty', ...
+  const QTY17 = ['items.Min_Order_Qty', 'items.Order_Multiple', 'items.Launch_Expected_Monthly_Demand', 'stock.On_Hand_Qty', ...
-  ok(QTY17.length === 17 && DAYS4.length === 4 && ... && BLANK.length === 8 &&
+  ok(QTY17.length === 18 && DAYS4.length === 4 && ... && BLANK.length === 9 &&
-    'field inventory: the schema has exactly 21 non-money number fields — 17 quantities and 4 lead times in days — ...');
+    'field inventory: the schema has exactly 22 non-money number fields — 18 quantities (17 + the Stage 3C launch demand) and 4 lead times in days — ...');
-    items: { h: [..., 'Min_Order_Qty', 'Order_Multiple'], row: i => [..., '12', '13'] },
+    items: { h: [..., 'Min_Order_Qty', 'Order_Multiple', 'Launch_Expected_Monthly_Demand'], row: i => [..., '12', '13', '14'] },
```

**Protected assertion.** An exact inventory of the non-money number fields, so that no number field escapes the check that
rejects or blanks money values such as "£5".

**Why it must change.** `Launch_Expected_Monthly_Demand` is a new number field. **Measured:** without the change, the Tag-8 test
fails "exactly 21 non-money number fields". Leaving the new field out of the inventory would be weaker protection. Adding it
means the money-value check is now also run on the new field. The base header line gives the test file a column for it; it is
needed because the per-field check writes the test value into that column.

Count: 976 → 981, because the new field's checks run in each of 5 zones.

### 2.3 `tests/test-import-engine-map.js`: 10 lines changed (EM3, current design)

| # | Changed line | Protected assertion | Why |
|---|---|---|---|
| 1 | `EM.VERSION === 'EM2'` → `'EM3'` (and the message) | the map is frozen, at a named version | The map content changed (5 columns added), so the version must change. Keeping EM2 would make the version meaningless. |
| 2–3 | the Northstar check filters `c.read !== 'shadow'` (and its message) | the sheets list exactly Northstar's columns, in order | The 5 optional columns are not Northstar columns. Without the filter the Tag-8 assertion fails, "differ: Products". The 60 standard columns are still checked exactly. |
| 4 | `allCols` excludes `read: 'shadow'` columns | "60 standard columns: 56 mapped, 4 not supplied"; "name exactly when read by name"; "one derived column, last on its sheet" | One definition line keeps these three assertions byte-identical and passing on the standard columns. The shadow columns are checked in `test-import-optional-columns.js`. |
| 5 | `shared.length === 5` → `6` | a canonical field feeds two sheets only for Products/Materials items | `Min_Order_Qty` now also feeds Products (approved). |
| 6 | `all.length === 96` → `99` | every canonical field accounted for exactly once | The canonical model now has 99 fields (3 added). |
| 7–8 | `51 mapped … 43 not consumed` → `55 … 42` (and the message) | the mapped / selector / not-consumed accounting | `Order_Multiple` plus the 3 launch fields are now mapped; `Order_Multiple` is no longer "not consumed". |
| 9 | the date check filters `c.read !== 'shadow'` | the engine's 9 date columns are fed by date fields, and no other column is | `Launch_Month` is a date read only by the shadow, not one of the engine's date columns. |
| 10 | the report's `mapVersion === 'EM2'` → `'EM3'` | the report names the map version | It follows from line 1. |

**Measured:** the Tag-8 version fails exactly these 10 assertions, each in 5 zones. Count: **276, the same as Tag-8.** The 25
EM3-specific checks moved to the new `test-import-optional-columns.js` (5 checks × 5 zones + 1 identity = 26).

**The `EM.OPTIONAL` tidy** would cut these 10 changes to 4 (lines 1, 6, 7–8 and 10). See `EM-OPTIONAL-ESTIMATE.md`. It is not
implemented.

### 2.4 `tests/test-stage3c-shadow.js`: 1 line changed

```diff
-  const hc = Array.from({ length: 36 }, ...), { p, s } = run(base(hc)), win = [];
+  const hc = Array.from({ length: 36 }, ...), { p } = run(base(hc)), s = S.policy(base(hc), ctx.__fc(base(hc), last), P.profile(hc), last, { measure: 'cycle' }), win = [];
```

**Protected assertion.** "occasional: rate from the selected method; ROP = 95th percentile of 35 two-month totals". The Phase 1
cycle-service rule for Occasional products.

**Why it must change.** The shadow's default measure became share of demand served (amendment A1). Under that default, the
Occasional reorder point comes from the bootstrap, not the percentile. **Measured:** without the change, the Tag-8 test fails this
one check (23/24). With it, all 24 pass on the current code. The change asks for the cycle measure explicitly, so the original
expectation is tested unchanged. Count: **24, the same as Tag-8.**

The 24 Phase 2 additions, including the v3 selection and bootstrap versions of this check, moved to the new
`test-stage3c-shadow-phase2.js` (26 checks).

## 3. New files (new protected lines; each for approval)

| File | Kind | Checks |
|---|---|---|
| `tests/test-import-optional-columns.js` | test (registry `import-optional-columns`) | 26 (5 × 5 zones + identity) |
| `tests/test-stage3c-shadow-phase2.js` | test (registry `stage3c-shadow-phase2`, two zones) | 26 |
| `tests/browser-stage3c-phase2.js` | browser test (registry `browser-stage3c-phase2`, full tier) | 26 |
| `tests/stage3c/add-product-columns.js` | helper | — |
| `tests/stage3c/inventory-eval-scenarios.js` | tool | — |
| `tests/stage3c/method-eval-seeds.js` | tool | — |

## 4. Registry against Tag-8 (simulated guard on the working tree)

- **PENDING (26 items):**
  - raised counts:
    - check-protection 479 → 490;
    - check-globals 134 → 136;
    - test-a1-static 36 → 37;
    - import-mapping 976 → 981;
    - test-a1-sync-path 93 → 95;
  - new tests:
    - stage3c-performance 15;
    - import-optional-columns 26;
    - stage3c-shadow-phase2 26;
    - browser-stage3c-phase2 26;
    - stage3c-occasional-revert 6;
    - characterisation-lead-time-spread 14;
  - new protected lines (15): the 4 re-hashed files and 11 new files.
- **FAIL (1 item): 4 changed approved protected lines** (§2).
- Counts back at their Tag-8 values: browser-stage3c-chrome 42, stage3c-shadow 24, import-engine-map 276.

## 5. Test evidence

See `PHASE2-STATUS-REPORT-6.md` §7: full tier on a throwaway copy of this working tree.
