# Estimate: the `EM.OPTIONAL` engine-map tidy (not implemented; for owner review)

Owner instruction of 29 Nov 2026, item 2: estimate the size and risk before any implementation.

**Today (EM3, committed in `d7ed18a`).** The five Stage 3C optional columns are entries inside `Products.columns` in
`js/import/engine-map.js`, marked `read: 'shadow'`. `js/import/engine-workbook.js` writes a shadow column only when its field is
mapped and a product row has a value. Because the columns sit inside the standard column list, **10 assertions** in the
protected `tests/test-import-engine-map.js` change (5 time zones each). This was measured by running the Tag-8 version of the
test against the current code.

**The tidy.** Move the five entries out of `Products.columns` into a separate frozen list, `EM.OPTIONAL`, with the same fields
plus `sheet: 'Products'`. `engine-workbook.js` would append the `EM.OPTIONAL` columns of a sheet after that sheet's standard
and derived columns, under exactly today's rule.

## 1. Import-code files that would change

| File | Change | Size (estimate) |
|---|---|---|
| `js/import/engine-map.js` | the 5 entries move to `OPTIONAL`; `OPTIONAL` is added to the frozen export; the header comment is updated | about 10 lines |
| `js/import/engine-workbook.js` | build the column list from `sh.columns` plus the matching `EM.OPTIONAL` entries; the omission reasons are unchanged | about 5–8 lines |
| `js/engine/engine-api.js`, `adapter.js`, `validate.js`, `canonical.js` | **no change** | — |

## 2. Could existing import behaviour be affected?

**For mappings without the optional fields: no, by construction.** Those columns are never written today either. Products, and
every other sheet, keep the same columns, in the same order, with the same cells.

**For mappings with them:** the columns stay last on Products, in the same order. The output should be identical, but that has
to be shown, not assumed.

**Risks:**
1. **The order of `report.sheets[].columns` and `omitted`.** `adapter.js` reads `report.sheets` only for Inventory (line 271).
   Products is unaffected, but tests that compare whole reports could notice a change.
2. **Freezing.** The `deepFreeze` of `EM` must cover `OPTIONAL`.
3. **A second list to keep in step.** A future column could be added to the wrong list.

Overall risk: **low.** Fewer than 20 lines of import code are involved, and the behaviour can be compared exactly.

## 3. Necessary, or cleaner architecture?

**Not necessary.** EM3 works, all its tests pass, and the canonical route has been tested end to end. The tidy changes **which
protected test lines must change**, not what the import does. It is cleaner: the 60 standard columns stay exactly as Tag-8
pinned them, and optional extensions are visibly separate.

**Effect on the protected test** (the Tag-8 version of `test-import-engine-map.js` against the tidy):

| Tag-8 assertion | Today (EM3) | After the tidy |
|---|---|---|
| version `EM2` | changes | **changes** (the map content changes, so the version must move to EM3 or EM4) |
| report names `EM2` | changes | **changes** |
| all 96 canonical fields accounted for exactly once | changes | **changes**: the canonical model has 99 fields |
| 51 mapped, 2 selectors, 43 not consumed | changes | **changes**, if `Order_Multiple` and the 3 launch fields count as mapped through `OPTIONAL`. It could stay unchanged only by listing them as "not consumed", which is untrue, because the shadow reads them. Not recommended. |
| 60 standard columns: 56 mapped, 4 not supplied | changes | **unchanged** |
| Northstar column order | changes | **unchanged** |
| name / generic marking | changes | **unchanged** |
| the derived column is last on its sheet | changes | **unchanged** |
| 9 date columns, and no other | changes | **unchanged** |
| 5 shared Products/Materials fields | changes | **unchanged** |

So the tidy would bring the changed assertions from **10 to 4**, as estimated before.

## 4. Additional tests required

- **A new test file** (for example `tests/test-import-optional-columns.js`):
  - `EM.OPTIONAL` holds exactly the 5 columns: names, fields, `read: 'shadow'`, types, blank-and-flag;
  - `EM.OPTIONAL` is frozen;
  - every `OPTIONAL` field exists in the canonical model, and none is also in `SHEETS`;
  - cell writing: with product values, the 5 columns are written last on Products; with none, Products is exactly the Tag-8
    layout and the omissions are reported;
  - the canonical-route end-to-end checks that are now in `test-stage3c-shadow.js` §5.
- **Re-running the existing protection:**
  - `test-import-adapter`, `test-same-results`, `test-import-integrity`;
  - the 25-workbook equivalence;
  - a direct comparison of `engine-workbook` output (workbook and report) before and after the tidy, on every library package
    mapping and on the optional-columns dataset.

## Recommendation

Do it **only if** you want the smaller protected diff (4 changed assertions instead of 10). It brings no functional benefit. If
you approve it, I would implement it as a separate step, with the before/after `engine-workbook` comparison as the acceptance
evidence. Until then, the prepared reduced variant (`TAG9-REDUCED-VARIANT.md`) keeps EM3 as it is, with the 10 changed assertions.
