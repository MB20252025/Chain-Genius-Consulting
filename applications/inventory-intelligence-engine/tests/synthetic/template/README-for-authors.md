# Writing a held-out scenario definition (for ChatGPT or the owner)

This is the only guidance a held-out author needs. Use **only** this file, `definition-template.json` and `ranges.json`.
Do not look at SCIE's code, methods or test results.

## Rules

1. Copy `definition-template.json` and change it. Keep `format`, `version` and `generator` exactly as they are.
2. Set `purpose` to `"heldout"` and give the batch a new `id` and a new `seed` (a whole number from 1 to 2147483647).
3. Every value must lie inside its range in `ranges.json`. A value can be one number, or `[low, high]` inside the range
   (each product then gets its own value from that range). A choice can be one option or a list of options.
4. Use at least one family whose `status` is `New`, or the **new part** of a `Narrowed` family (shown as `newPart`).
   Variant families may be included as background, but they never count as validation.
5. Families listed in `notBuiltYet` cannot be used yet.
6. Include at least one value near the edge of each range you use (catalogue section 10).
7. Products that move together (`DM11`) need 3 to 20 products in their group, with a DM1, DM2 or DM3 demand process.
8. `oracle` must be `true` (it can be `false` only for scale tests with more than 1,000 products).

## After writing

1. Open `tools/hash.html` on your phone (it works offline) and choose the file. Copy the SHA-256 hash it shows.
2. Give **only the hash** to the developer, to be lodged in the held-out register.
3. Keep the file outside the repository. Do not paste it, summarise it or describe it anywhere the developer can see,
   until you are asked for it after the method has been frozen. If it is exposed, it must be retired and a new batch written.

Write two batches (Batch 1 and Batch 2) at the same time and store them separately.
