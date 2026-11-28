# Optional Products columns (Stage 3C): schema and validation (28 Nov 2026; owner approval of 28 Nov 2026)

Five optional columns on the **Products** sheet. They are **read only by the Stage 3C shadow** (`CGEngine.shadow()`): no
approved figure, risk class or data-quality message uses them. Files without them import and analyse exactly as before.

## 1. Columns

| Products column (engine workbook) | Canonical field (`items`, CDv1) | Type | Meaning | Used by the shadow for |
|---|---|---|---|---|
| `Minimum_Order_Qty` | `Min_Order_Qty` (existing field, already used for Materials) | number ≥ 0 | supplier's or production minimum order, in units | order quantity: at least this |
| `Pack_Size` | `Order_Multiple` (existing field, previously "not consumed") | number ≥ 0 | orders come in multiples of this | order quantity: at least one pack |
| `Launch_Month` | `Launch_Month` (**new**) | date (the month counts; day ignored) | month of the first sales, past or planned | the launch plan's month 1 |
| `Launch_Expected_Monthly_Demand` | `Launch_Expected_Monthly_Demand` (**new**) | number ≥ 0 | expected units per month once fully launched | the launch plan; **required** for any launch plan |
| `Launch_Ramp_Profile` | `Launch_Ramp_Profile` (**new**) | text: a list of numbers | share of expected demand in launch months 1, 2, 3…, e.g. `25,50,100`; the last value continues | the launch plan's ramp-up |

**Ramp profile format.** Numbers of 0 or more, separated by commas, semicolons or spaces; at most 36. Values above 1.5 are read
as percentages (`25` = 25%). Values of 1.5 or below are read as fractions (`0.25` = 25%; `1` = 100%). Use one style within a
profile. Do not use a `%` sign.

**When the launch plan applies.** Only for products the profile marks as New or "Too little history". The plan is blended with
actual sales, weight k/(k+3) on k months of sales. The launch plan never sets an automatic safety stock.

## 2. Validation

| Route | Invalid value | Result |
|---|---|---|
| **Canonical import** (`js/import`) | number not readable, negative, or a money value (e.g. `£40`) | field blanked and flagged (`FIELD_BLANKED`, Please check). The item is **never rejected**. |
| | `Launch_Month` not a valid date | blanked and flagged |
| | `Launch_Ramp_Profile` not a list of numbers ≥ 0, or more than 36 values | blanked and flagged, with the reason "ramp-up profile …" |
| **Direct workbook upload** (the app today) | any of the above | ignored by the shadow, and listed in `CGEngine.shadow().inputIssues` (product, column, value, problem); the approved data-quality list is unchanged |
| | `Launch_Month` or `Launch_Ramp_Profile` without a usable `Launch_Expected_Monthly_Demand` | launch plan ignored, and listed in `inputIssues` |

Blank cells in these columns raise no data-quality message (`CGSheetRows.optionalColumns`).

## 3. How the canonical route writes them (engine map EM3)

- Each column is written only when its field is mapped **and** at least one product row has a value. Mapping `Min_Order_Qty` or
  `Order_Multiple` for bought materials only therefore leaves the Products sheet exactly as before.
- The columns are written last on Products, in the order above, as number, date and text cells.
- The engine map marks them `read: 'shadow'`: read by name only by `engine-api.js` `shadowInputs`.
- The canonical version stays **CDv1**, because `Format_Version` is a customer-supplied value and existing files must keep
  importing. The engine map version moves from EM2 to **EM3**.
- The browser app (`index.html`) still loads only the direct-upload route. The canonical route remains a tested library, as
  before.

## 4. Evidence (synthetic)

| Check | Result |
|---|---|
| Tag-7 engine against the working tree, 24 workbooks (23 fixtures + 5,000 × 36), plus the library workbook with all five columns filled | identical (see the status report) |
| `test-import-engine-map` (EM3 structure, cell writing, omission when unused) | 301 checks pass |
| `test-import-stage1` (canonical field policies, written out independently) | 616 checks pass |
| `test-import-mapping` (the new quantity checked for money values like every quantity) | 981 checks pass |
| `test-stage3c-shadow` (direct-route `inputIssues`; ramp check; canonical route: cleaning, flags, no item rejected, cells written) | 48 checks pass |
| Launch behaviour | shadow only; no approved output changes |
