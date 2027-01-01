# Company Story data layer

Run from the project root with Node.js 22. No installation, server or network is required.

```sh
node --test
node scripts/inspect.mjs
node scripts/inspect.mjs "path/to/another-company.json"
```

## Input and output

Import `processFilings` from `src/data/process.mjs`. Pass JSON text or a parsed JSON object containing one company name in `company` and an array in `filings`. The browser file picker passes the result of `file.text()` directly. An unreadable file or invalid top-level structure throws a TypeError. An empty array is valid.

The result contains an independent snapshot in `source`. Each normalized record has `refs`, the original zero-based row indexes. For example, `result.source.filings[year.accounts.refs[0]]` gives the source of a selected year's financial figures. Use `comparisonRefs` for changes between years. Use the source snapshot when inspecting an omitted row. Treat imported content as plain text when displaying it.

- `records` contains retained filings in date order, including superseded versions. Undated records sort last. `unplaced` lists records without a usable financial year.
- `years` runs from the earliest to latest represented financial year, including gaps. Each year has both revenue and profit in INR, a percentage margin, changes, selected accounts and annual return, events and filing history. Percentages are unrounded, so 5 means 5%. Unavailable values are null.
- `latestResult` is the latest year with at least one usable financial figure. The opening and the chart use this year and explain what is unavailable. `latestComplete` is the last year with both values.
- Each year's `disputed` records are available alongside retained filings. For gaps of more than 100 consecutive missing years, the timeline shows the endpoints and skips blank years. No line or annual comparison crosses that gap. Coverage counts only displayed years.
- `reviews` lists patterns to check. `diagnostics` lists invalid inputs and unresolved conflicts. `adjustments` lists duplicates and revision decisions. `coverage` describes gaps in the file, without inferring compliance.

## Interpretation rules

1. Dates accept YYYY-MM-DD or DD/MM/YYYY. Accounts and annual returns need a consecutive YYYY-YY or YYYY-YYYY period. Events without a valid declared period use the April–March year of filing. That date may differ from the event's effective date.
2. Amounts must be JSON numbers. Accounts use rupees (also INR), lakhs or crores, including singular spellings. Event fields ending in `_inr` already use rupees. Values must convert to safe integer paise. The parser uses JavaScript numbers, so input precision is limited by JSON number parsing.
3. Equal IDs collapse only if the complete rows match after date normalization and object-key sorting. Missing IDs stay separate. Conflicting IDs are excluded and block automatic selection of affected annual figures.
4. For multiple annual filings of one form in one year, the uniquely latest filing must explicitly say `Revised` in `note` or set `revised` to true. Ties, unknown dates and unresolved alternatives leave that form ambiguous. No filling holes from superseded figures.
5. Growth requires consecutive usable values, a positive base and a nonnegative result. Profit-to-loss and loss-to-profit changes are separate labels. A margin requires positive revenue and known profit.
6. A nonnegative value at most one tenth of both positive neighbours or at least ten times both triggers review. For the latest revenue figure, a change of that scale versus a positive previous year prompts a separate observation unless it repeats a flagged rebound. We use integer paise for this threshold. The change may be genuine. Growth touching a flagged metric is withheld. The underlying values remain available.
7. A repayment filed before the earliest matching registration prompts a review. Group by `loan_id` if provided, otherwise by lender and positive amount. Rows with identifiers are kept separate from those without. This check cannot establish the actual debt balance.
8. A filing before its stated period ends, a date or period end before the incorporation filing, or a filing dated after today (UTC) prompts review. We retain reported values and avoid growth comparisons involving questionable account dates. Negative revenue stays visible with a warning. Losses alone are normal.
9. When both metrics trigger the three-year check and the three margins are within one percentage point of each other, we show that context. Applying a common multiplier to profit and revenue preserves their ratio. It does not establish the intended unit.

The inspection script is a local diagnostic tool. The modules in `src/data` have no Node-specific imports.
