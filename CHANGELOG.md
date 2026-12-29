# Changelog

All notable changes to Folio App are documented here.


## [Unreleased]

### Security

- **Backend reachable only through Cloudflare** - New optional `ORIGIN_AUTH_SECRET`: when set, the backend answers 403 to every request except `/health` without a matching `X-Origin-Auth` header, which a Cloudflare Transform Rule adds on `folio-api.ailab.build`. Requests that skip Cloudflare's WAF rules (IP / country blocks) are refused. The frontend CSP allows the new API domain. (`backend/src/middleware/originAuth.ts`, `backend/src/app.ts`, `frontend/public/_headers`)
- **Removed the public `/health/jwt` endpoint and retired `SUPABASE_JWT_SECRET`** - The endpoint told anyone whether a JWT secret was loaded and how long it was. After the Railway environment-variable breach (2026-10-21), coredb's legacy HS256 secret was revoked and the variable removed from Railway, so the backend verifies every token through Supabase `getUser()`. `backend/.env.example` no longer lists the secret and now shows the `sb_secret_` / `sb_publishable_` key formats. (`backend/src/app.ts`, `backend/.env.example`, `CLAUDE.md`)
- **Dependency security patch** - `/security-scan` found 23 frontend and 17 backend npm advisories; both projects now audit at 0. Critical: Vite dev-server RCE (GHSA-p4f5-76q4-ffq7, `vite` now 8.4.6; the dev server binds to localhost only, so it was not network-reachable) and `cross-spawn` command injection (Windows only). High: `axios` `^1.20.0` -> `^1.23.0`, `zod` `^4.4.3` -> `^4.6.7` (memory exhaustion on oversized constrained collections, both projects), `multer` `^2.4.0` -> `^2.5.0` (DoS from an asynchronous `fileFilter`; the import routes use a synchronous one, so they were not exploitable), `react-router-dom` `^7.15.1` -> `^7.18.8`, plus `undici`, `follow-redirects`, `es-toolkit`, `parse5` and `body-parser` through their lockfile entries. `vitest` / `@vitest/coverage-v8` `^4.1.12` and `typescript-eslint` `^8.79.0` clear the test-runner and `minimatch` advisories. Jest 30.5.2 still pulls `glob` 13 -> `minimatch` 10 (vulnerable, no non-breaking fix upstream), so `backend/package.json` overrides `glob` to `^14.0.9` and `minimatch` to `^11.0.8`; all 88 backend tests pass with coverage on. (`frontend/package.json`, `backend/package.json`, both lockfiles)
  - `xlsx` is installed from SheetJS's CDN tarball, so `npm audit` cannot see it. Checked by hand: 0.20.3 is past the patched versions of both official advisories (GHSA-4r6h-8v6p-xvw6 `< 0.19.3`, GHSA-5pgg-2g8v-p4x9 `< 0.20.2`). It parses uploaded Moomoo workbooks, so keep watching its release notes.
  - Supply chain: `echarts-for-react` 3.0.6 and `size-sensor` 1.0.3 (exact pin plus the `size-sensor` override) predate the May 2026 AntV compromise, whose bad releases were 3.0.7 / 3.1.7 / 3.2.7 and 1.0.4 / 1.1.4 / 1.2.4. The `keyv` / `flat-cache` / `file-entry-cache` / `cacheable` family reached through `eslint` is on its 18 Dec 2026 republishes after the 4 Aug 2026 worm; those contents were inspected and have no install scripts. No installed package has a `preinstall` hook or a `setup.mjs`.

### Fixed

- **Malformed or oversized request bodies returned 500** - The global error handler turned every error into HTTP 500, so malformed JSON, a body over the 10mb limit, an unsupported content encoding and a PDF/XLSX upload over 20MB (multer `LIMIT_FILE_SIZE`, message 'File too large') all looked like server faults and were logged at error level. The handler now keeps the client-error status from body-parser / http-errors (400 / 413 / 415), maps `LIMIT_FILE_SIZE` to 413 (other multer limit errors to 400), and still answers 500 for anything without a 4xx status. Client-error bodies keep the `{ error }` shape with a fixed safe message (no parser text, no stack) and are logged with `console.warn`. The status-picking logic is the exported pure `errorStatus()`. (`backend/src/middleware/errorHandler.ts`, `backend/src/app.ts`, `backend/tests/error-handler.test.ts`)

- **Positions valued 10-20x too high before a later share consolidation (CEL, LCID)** - Yahoo rescales every close before a split or consolidation to the post-split share count, but trades are stored in the shares held at the time. CEL (held Feb-Apr 2026, 1-for-20 consolidation on 2026-07-29) was valued at about $3.00 a share instead of the $0.155 it traded at, adding a phantom A$15,000 (+6.5%) to the Super Investment chart on the buy date and removing it on the sale date. LCID (1-for-10, 2025-09-02) had the same 10x error on a 3-share position in Personal Investment. `fetchDailyCloses` now requests Yahoo's split events through today (they are only returned inside the requested range) and stores closes as traded (`unadjustForSplits`: adjusted x numerator / denominator for each later split). No position was open on either split date, so as-traded prices are correct for every recorded trade. A position held across a future split would also need its quantity adjusted on the split date, which the app does not yet do. Already-cached rows are corrected by `npm run repair:splits` (dry run), then `-- --apply` (`backend/scripts/repair-split-history.ts`). (`backend/src/services/market-data/yahoo.ts`)

- **Performance page - Max Drawdown paired the overall high with the overall low** - The stat card computed `(lowest value - highest value) / (1 + highest)` across the whole range, even when the low came before the high, so a portfolio that dipped -4% early and later peaked at +598% showed a -86% drawdown it never had. It now uses `maxDrawdownPct` (`frontend/src/lib/drawdown.ts`): the largest fall from the running peak to any later point, measured on growth factors. The Drawdown and Statistics pages were unaffected (their figures come from the backend). (`frontend/src/pages/reports/PerformancePage.tsx`)

- **Target Portfolios - unusable on phones** - The list page's cards kept all four action buttons on one fixed-width row beside the details, so on a phone each card ran off the right edge, "New Portfolio" wrapped onto two lines, and the stats and category tags broke mid-phrase. The pages also added their own `p-6` padding inside the layout's, and `p-4`/`p-5` overrides on `Card` never applied because its `cn` helper does not resolve class conflicts (its built-in `p-6` always won). Now, on phones:
  - List page: the actions sit under the details in one row (text buttons share the width, edit and delete are fixed 38px squares), and the stats and tags wrap.
  - Edit page: the header toolbar wraps under the title, and each holding is a labelled card with sort buttons in place of the 6-column grid. From the `sm` breakpoint the cards use `display: contents`, so the desktop grid is unchanged. Inputs use 16px text on phones so iOS Safari does not zoom in on focus.
  - Rebalance page: the 8-column table becomes a card per holding, and the totals sit in a 3-column grid.
  - All three pages: hardcoded Tailwind emerald/amber/red/blue/gray colours are replaced with the theme tokens, so badges also follow dark mode.
  
  Checked at 430px (iPhone 16 Plus) and 375px wide with no horizontal overflow, and at desktop width. (`frontend/src/pages/targets/TargetPortfoliosPage.tsx`, `TargetPortfolioDetailPage.tsx`, `RebalancePage.tsx`)

- **Performance charts - repeated down-spikes and a false crash on the latest day** - Every daily-valuation chart (individual Performance, Drawdown, Statistics and Monthly series; group Performance, Statistics and drawdown) valued a held position at $0 on any date it had no price row, so the line dropped toward the cash-only value and bounced back. The Super Investment group chart had 17 such dips (almost every Friday Jan-Apr 2026, deepening as more ASX holdings were affected) plus a drop to -17% on the latest date, where 6 US holdings had no row yet; this also produced the -42% max drawdown and the wrong period return. A shared `buildDailyPriceMap` (`backend/src/services/calculations/holdings.ts`) now carries each symbol's last known close forward, replacing 7 copies of the same map builder in `backend/src/routes/groups.ts` and `backend/src/routes/reports.ts`, and drops weekend-dated rows.
- **ASX prices stored one day early when fetched by the production server** - `getHistoricalPrices`, `getBenchmarkPrices` and `getForexRate` (`backend/src/services/market-data/yahoo.ts`) formatted Yahoo bar timestamps in the server's timezone. Yahoo stamps ASX bars at the Sydney session open, which is the previous day in UTC, so on Railway every ASX close (including the `^AXJO` ASX 200 benchmark) was cached a day early: Friday's close under Thursday, Monday's under Sunday, and no Friday row at all, which is what left those holdings unpriced every Friday. Dates are now formatted in the exchange's own timezone (Yahoo's `meta.exchangeTimezoneName`), and duplicate dates are collapsed to the last quote (`dedupeByDate`): during a trading session Yahoo appends a live quote after the day's daily bar, and with correct dates both land on the same day, which made the cache upsert fail and the fetch return nothing. US and FX dates were unaffected. Rows already cached with the shifted dates are not corrected by this change; until they are repaired, affected ASX holdings show each close one trading day early. The repair script only deletes rows inside the date span Yahoo returns, and skips any symbol where Yahoo returns fewer than half as many rows as are cached (IBTC.AX is delisted and returns only today's quote, so its history is left untouched). Run `npm run repair:asx-dates` (dry run) then `npm run repair:asx-dates -- --apply` from `backend/` after deploying (`backend/scripts/repair-asx-price-dates.ts`, see README "Maintenance Scripts").

- **Price cache - splits and consolidations left old closes on a different basis** - Yahoo closes are split-adjusted as of fetch time, but cached `price_history` rows were never revisited, so a 4-for-1 split would have shown as a -75% drop wherever old and new rows met. When a fetch's closes differ from the cached ones by more than 15% on any shared date (`hasAdjustmentMismatch`), `getHistoricalPrices` now refetches the security's whole cached span and overwrites it, logging the refresh. Checked against all 66 cached securities: no false triggers. (`backend/src/services/market-data/yahoo.ts`)
- **Price dates - UTC fallback when Yahoo omits the exchange timezone** - Falls back to the exchange's timezone (`exchangeTimeZone`: ASX Sydney, HK Hong Kong, otherwise New York; `benchmarkTimeZone` for indices) instead of UTC, which would have re-introduced the one-day-early ASX dates. FX keeps the UTC fallback.

- **Renamed / delisted tickers valued at $0 - BITF (now KEEL)** - When the cached history for a security was stale, `getHistoricalPrices` refetched from Yahoo and, if Yahoo returned nothing (delisted or renamed ticker) or threw, returned an empty list, discarding the cached closes. BITF has 478 cached closes covering its whole holding period (Nov 2025 - Jan 2026), but Yahoo now returns no data for BITF since Bitfarms became Keel Infrastructure (KEEL), so the Personal Investment chart valued the position at $0 for 48 days, producing the -64% max drawdown. It now falls back to the cached rows whenever Yahoo returns nothing. A `TICKER_RENAMES` map (`US:BITF` -> `KEEL`) in `toYahooTicker` also prices and refreshes renamed securities under their new ticker; Yahoo's KEEL history matches all 478 cached BITF closes. The BITF security, its trades and CGT records keep the ticker shown on the Moomoo statements. (`backend/src/services/market-data/yahoo.ts`)

- **IBTC valued at $0 for its whole holding period - partial Yahoo data replaced the cache** - IBTC moved from `IBTC.AX` (now "No data found") to Cboe Australia as `IBTC.XA`, for which Yahoo has no daily history and returns only today's live quote. Because IBTC's cache starts after the portfolio's first trade it is refetched on every request, and the one-row `.XA` result replaced its 498 cached closes, so every day it was held (2024-10-01 to 2025-07-29) was valued at $0 on the Personal Investment chart. `getHistoricalPrices` now merges fresh closes into the cached ones (fresh wins on shared dates) instead of returning only what Yahoo sent; the split re-base path still replaces the history wholesale. The cache query is also paged: PostgREST returns at most 1000 rows, so long histories (FANG, 1,600+ rows) always looked stale at the end and were refetched on every request, and a Yahoo failure would have fallen back to only the oldest 1000 closes. (`backend/src/services/market-data/yahoo.ts`)

### Added

- **Target portfolios - allocation pie chart** - The target portfolio and target group edit pages show an Allocation donut above the stock list ("Holdings" / "Planned allocation per stock"), drawn with the user's chart library and updating live as allocations are edited. Slices run clockwise from 12 o'clock, largest first, and anything short of 100% shows as a grey Unallocated slice. Each slice is labelled with its ticker and % beside the ring, joined by a leader line in the slice's colour; labels are stacked in a column on each side so they never overlap, and the chart grows taller for long plans (checked with 22 stocks). On narrow screens the ring shrinks and shifts sideways so the widest labels fit, measured in the app font (`frontend/src/lib/pieLabels.ts`; ECharts places its own labels but uses the same sizing). Each stock's row also carries a colour dot matching its slice. The colours repeat after 10 stocks. Slice borders now use the card background instead of white, so they no longer outline the slices in dark mode (this also applies to the Diversity report). The shared pie's tooltip now shows plain percentages (`12.0%`, previously `+12.0%`), which also affects the Diversity report, and the ECharts tooltip shows each slice's own % rather than its share of the slice total. (`frontend/src/lib/targetPlan.ts` `allocationPie`, `frontend/src/lib/pieLabels.ts`, `frontend/src/components/charts/DiversityChart.tsx`, `frontend/src/pages/targets/TargetPortfolioDetailPage.tsx`, `TargetGroupDetailPage.tsx`)

- **Target portfolios - sort stocks by name and allocation** - The target portfolio edit page adds a Symbol sort (column header on desktop, Sort button on phones) next to Category and Alloc %; like those, it reorders the rows and the order is saved. The group edit page's "Planned allocation per stock" list gets Name and Allocation sort buttons (view only, not saved; Name starts A-Z, Allocation starts largest first, a second click reverses). (`frontend/src/pages/targets/TargetPortfolioDetailPage.tsx`, `TargetGroupDetailPage.tsx`, `frontend/src/lib/targetPlan.ts`)

- **Target portfolio groups** - The Target Portfolios menu can now group several target portfolios into one plan, with a weight per portfolio and a saved investable amount:
  - List page: a "Groups" section above the portfolios (members with weights, investable amount, Active badge, Set Active / Rebalance / Edit / Delete) and a "New Group" button.
  - Group edit page (`/target-portfolios/groups/:groupId`): name, description, investable amount and currency, member portfolios with weight % (warns when weights do not total 100%), and a "Planned allocation per stock" list. Each stock's planned amount = investable x portfolio weight x stock %, merged when a stock is in several portfolios, with the contributing portfolios shown.
  - A target portfolio can belong to several groups, each with its own weight.
  - Rebalance (`/target-portfolios/groups/:groupId/rebalance`, and the existing single-portfolio page): compares against a real portfolio, or now a real portfolio group (e.g. Super Investment, AUD + USD converted to the group's base currency at today's rate). Targets can be sized from current value (self-funding, as before) or from the saved investable amount. Group rows show which target portfolios each stock's allocation comes from, and amounts use the comparison's currency instead of always `$`.
  - Active: exactly one plan is active overall. Activating a group clears any active target portfolio, and the reverse.
  - The investable amount on a single target portfolio is now saved with the portfolio (with a currency) instead of only in the browser. A value previously typed on this browser is used to pre-fill it until saved.
  - Both rebalance routes share one engine (`backend/src/services/rebalance/rebalance.ts`). A single target portfolio is a one-member plan at 100%, so its results are unchanged.
  - Checked on real data, read-only: a 40/30/30 group of the three existing target portfolios against Super Investment merges NVDA to 5.1% (30% x 9% + 30% x 8%) and values the group at A$346,264.
  - **Migration `014_target_portfolio_groups.sql` must be run before deploying this change.** It adds two tables and two columns on `target_portfolios`; until then, saving a target portfolio fails because the new investable columns are missing.
  
  (`supabase-central/migrations/014_target_portfolio_groups.sql`, `backend/src/routes/targetPortfolioGroups.ts`, `backend/src/routes/targetPortfolios.ts`, `backend/src/services/rebalance/rebalance.ts`, `frontend/src/pages/targets/*`, `frontend/src/hooks/useTargetPortfolioGroups.ts`, `frontend/src/lib/targetPlan.ts`)

- **Performance chart - warning for holdings with no price data** - A held symbol with no price at all up to a date (failed or empty Yahoo fetch, delisted ticker) is still valued at $0, which forward-filling cannot fix. Both performance endpoints now attach an optional `unpriced: string[]` to each point (`unpricedSymbols`, `backend/src/services/calculations/holdings.ts`; individual in `reports.ts`, group in `groups.ts` with each portfolio's last known list carried across dates it has no entry for), and `PerformanceChart` shows a notice above the chart listing each symbol, the number of days and the date span (`frontend/src/components/charts/PerformanceChart.tsx`, `frontend/src/lib/unpriced.ts`). The field is additive, so the response shape is unchanged for older frontends. Appears on the Performance page and both dashboards.

### Security

- **Dependency vulnerability patching** - Ran a full `npm audit` sweep across both projects, plus a web check for 2026 supply-chain compromises:
  - Backend: 2 critical / 4 high / 4 moderate --> 1 high / 20 moderate (`multer` 2.2.0 --> 2.4.0 fixes multipart field-name DoS, file-size-limit bypass and aborted-upload advisories; transitive `proxy-addr` 2.0.8 (IP spoofing via IPv4-mapped IPv6), `qs` 6.16.0, `ip-address` 10.7.3 patched; `handlebars`, `js-yaml`, `brace-expansion` patched in the `jest`/`ts-jest` dev toolchain). The 20 remaining moderates are a single `sprintf-js` chain inside `jest` (dev-only, no non-breaking fix).
  - Frontend: 4 high / 3 moderate --> 0 (`axios` 1.19.0 --> 1.20.0 fixes 12 prototype-pollution / header-injection / SSRF advisories; `vitest` + `@vitest/coverage-v8` 4.1.7 --> 4.1.11 fixes a path-traversal advisory; transitive `undici`, `source-map-js`, `brace-expansion` patched).
  - Added an `overrides` pin of `size-sensor` to `1.0.3` in `frontend/package.json`: `size-sensor@1.0.4` was published by the hijacked `atool` account in the May 2026 Mini Shai-Hulud wave and is still listed on npm (deprecated), inside the `^1.0.1` range `echarts-for-react` declares. Keep `echarts-for-react` pinned at exactly `3.0.6` (3.0.7 is the compromised release from the same wave).
- **`xlsx` (SheetJS) 0.18.5 --> 0.20.3** - Resolves the prototype-pollution (GHSA-4r6h-8v6p-xvw6) and ReDoS (CVE-2024-22363) advisories open since v0.6.6, both reachable through user-uploaded Moomoo annual-summary .xlsx files. SheetJS no longer publishes to npm, so `backend/package.json` now installs the tarball from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`; future upgrades must be made by changing that URL (`npm update` / `npm audit` will not pick them up).
- **Dev toolchain - `sprintf-js` DoS advisory cleared** - The last 20 backend moderates were one chain: `jest` --> `babel-plugin-istanbul` --> `js-yaml@3` --> `argparse@1` --> `sprintf-js` (no patched release exists). `js-yaml` only uses `argparse` in its CLI, which jest never runs, so a scoped `overrides` entry (`"js-yaml@3": { "argparse": "^2.0.1" }`) drops `sprintf-js` from the tree instead of the jest 25 downgrade `npm audit fix --force` proposes. Backend `npm audit` is now at 0.

### Fixed

- **Import - identical fills collapsed into one, and missing copies could never be re-imported** - A single order is often reported as several identical fills (e.g. three "sell 100 @ 4.71" lines the same day). The import's duplicate check treated "an identical row already exists" as "already imported", so on confirm every copy after the first was skipped, and on a later re-import the preview hid the copies that had been lost. Found because Super USD cash was $1,880.55 higher than Moomoo's from Jul 2026 - exactly one of two identical 27-share DRAM buys that never saved. Duplicate detection now counts occurrences at preview time: the Nth copy of a trade in a file is only "already imported" if the database holds at least N matching rows (`backend/src/services/import/dedupe.ts`, `backend/src/routes/trades.ts`). The confirm step no longer second-guesses the preview - it inserts exactly what it is sent (a per-trade existence check there cannot tell a genuinely missing copy of an identical fill from an already-saved one, and skipped the very copy a re-import was meant to restore) - and instead refuses the same batch submitted twice within a minute, which is what that check was really protecting against. First imports keep every fill, full re-imports still add nothing, and a re-import adds back only the copies that are missing. Checked against real statements: a re-preview of Super Jul 2026 offers exactly the one missing DRAM fill and nothing else, Aug 2026 offers nothing, and Sep 2026 keeps all 30 rows including three identical TE sells that the old check would have saved as one.

- **Group Tax Report ledger - outgoing FX transfers shown with a plus sign** - The Trade Ledger's cash-flow sign map (`backend/src/services/reports/groupTax.ts`) had no entry for the `fx_transfer_in` / `fx_transfer_out` types added earlier, so an outgoing transfer defaulted to positive. Added both (and the new withholding types).
- **Import - cash-line rows overwrote a security's real name with the statement comment** - Dividend rows carry the statement comment as their "security name" (e.g. "FANG CASH DIVIDEND"), and the import's security upsert wrote that over the real name (FANG's name in the database was "FANG CASH DIVIDEND"). Only buy/sell/drp rows can now rename a security; other rows reuse the existing one untouched. Existing wrong names are not rewritten automatically. (`backend/src/routes/trades.ts`)

- **Moomoo PDF import - withholding-tax reversal parsed as dividend income** - `parseCashSection` (`backend/src/services/pdf-parser/moomoo.ts`) skipped withholding-tax lines only when the amount was negative. Moomoo can refund tax it withheld earlier as a positive Corporate Action line ("WITHHOLDING TAX ... REVERSAL/ADJUSTMENT") and then re-apply a corrected amount; the refund line carries the stock symbol and a positive amount, so it was parsed as a dividend (a $5.22 and a $1.99 BITU "dividend" in the Mar 2026 statement). Now any line whose comment contains "withholding tax" is treated as withholding rather than a dividend, regardless of sign (superseded by the withholding-tax entry types under Added below, which record these lines instead of dropping them). Compared parser output before and after across 37 monthly statements: the only change is those two lines no longer appearing. They were not in the database, so no stored data was wrong; this prevents them from being added on a re-import.

- **Moomoo PDF import - trade fee silently dropped when a page break falls between a trade and its Subtotal line** - `parseTradesSection` (`backend/src/services/pdf-parser/moomoo.ts`) looks ahead from each trade for its `Subtotal:` line, but only scanned 8 lines. The carried-over "Buy"/"Sell" labels plus the page footer put 8 lines between some trades and their Subtotal, so the fee fell just outside the window and the trade imported with brokerage 0 (cost base understated, cash overstated by the fee). Widened the scan to 14 lines; it still stops at the next trade header, so it cannot pick up another order's fee. Compared the parser output before and after across 37 monthly statements (personal and super): exactly two trades change, both from fee 0 to 3.00 - an EOS buy in Apr 2026 (already imported, corrected in the database) and a Super IPX buy in Sep 2026 (not yet imported). Found while chasing an AUD cash balance that was off from Moomoo's own statement; the rest of that gap was a $1,000 Zepto deposit missing from the database since Jan 2025 (two same-day same-amount deposits, one lost), now restored.

### Added

- **Withholding tax tracked as its own entry** - Tax a foreign payer withholds from a dividend (Moomoo Corporate Action "WITHHOLDING TAX" lines) was skipped on import, so the cash balance read higher than the broker's by exactly the tax withheld, and the tax report had no foreign-tax figure. New `withholding_tax` (cash out) and `withholding_tax_refund` (cash in, for Moomoo's later "REVERSAL/ADJUSTMENT" refunds) trade types. The dividend is still recorded gross; withholding reduces cash and nothing else, is never counted as deposited capital or as a cost, and is excluded from the annual-summary reconcile (that file reports it only as a per-dividend net). The Tax Summary (individual and group), its XLSX/PDF export, and both tax pages now show **Foreign Tax Withheld** - net of refunds, converted at each payment's own date, and deliberately NOT deducted from taxable income: it is the basis for a foreign income tax offset claim. Cash calculations that recompute running cash inline (performance, drawdown, monthly profit, group statistics) handle the new types. Checked against 37 real statements: the parser output differs only by 8 added withholding rows and nothing else; for the personal USD account they net to the exact amount that account's cash balance had been off by. **Migration `013_withholding_tax.sql` must be run before deploying this change.** Historical withholding rows are not backfilled by the migration (they were never stored); insert them from the statements' withholding lines (a re-import is unsafe for statements containing identical same-day fills, because the import's duplicate check can miss them). (`supabase-central/migrations/013_withholding_tax.sql`, `backend/src/services/pdf-parser/moomoo.ts`, `backend/src/services/calculations/holdings.ts`, `backend/src/services/reports/groupTax.ts`, `backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`, `backend/src/services/export/groupTaxExport.ts`, `frontend/src/pages/reports/TaxPage.tsx`, `frontend/src/pages/groups/GroupTaxPage.tsx`)

- **Group dashboard - cash shown per currency** - The Group Dashboard's "Cash" card showed a single figure converted to the base currency, so a group holding both AUD and USD cash had no way to see how much USD cash it actually has (the individual portfolio dashboard already did). The card now lists cash by the currency it is held in (with the base-currency equivalent next to each foreign amount), and the portfolio breakdown table gains a "Cash" column in each portfolio's own currency. Uses the `cash_balance` / `cash_balance_base` values the group summary API already returned, so no backend change. (`frontend/src/pages/groups/GroupDashboardPage.tsx`)
- **"FX Transfer In" / "FX Transfer Out" trade types** - An internal conversion between an account's own AUD and USD cash sleeves (Moomoo's "Currency Exchange" line) was previously recorded as a plain `deposit`/`withdrawal`, identical to real bank transfers. Since it's not new external capital, this silently inflated/deflated `net_deposited` in every return calculation that uses it (TWR external flows, Modified Dietz monthly flows, drawdown, group statistics) - a portfolio's own currency-conversion housekeeping was making its reported gain % look better or worse than reality. Cash balance itself was always correct; only the "how much did I actually put in" tracking was wrong. New `fx_transfer_in`/`fx_transfer_out` trade types move cash exactly like before but are excluded from deposited/withdrawn and external-flow calculations everywhere they're used (`backend/src/services/calculations/holdings.ts`, `backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`), while the Cash Flows report (`frontend/src/pages/reports/CashFlowPage.tsx`) and both `/reports/cash-flows` endpoints still show them under their existing "FX Transfer" cards. The Moomoo monthly-PDF and annual-summary parsers (`moomoo.ts`, `moomoo-xlsx.ts`) both classify Currency Exchange / internal-transfer lines this way now. **Migration `012_fx_transfer.sql` must be run before deploying this change** - it extends the `trade_type` CHECK constraint and reclassifies existing rows (44 found across both portfolio groups, dating back to Dec 2024) that were recorded as deposit/withdrawal but are actually FX transfers. Found while reviewing the Personal Investment August 2026 import, where a real bank withdrawal was about to be conflated with a same-day currency conversion.

### Fixed

- **Moomoo PDF import - "Bank Transfer Withdrawals" silently dropped** - `parseCashSection`'s (`backend/src/services/pdf-parser/moomoo.ts`) line-matching regex only recognized the cash-flow Type string `"Bank Transfer Deposits"`; Moomoo labels an outbound transfer `"Bank Transfer Withdrawals"` instead, so the whole line failed to match and was silently excluded - no warning, no trace. Found while reviewing the Personal Investment August 2026 statement, which had a $5,727.00 AUD withdrawal that never reached the import preview. The regex and branch handling now recognize both Deposits and Withdrawals.
- **Moomoo PDF import - every dividend/interest/other-income row created a duplicate security keyed by currency instead of exchange** - Securities are uniquely keyed by `(symbol, exchange)` on upsert, but `parseCashSection` (`backend/src/services/pdf-parser/moomoo.ts`) set a cash-line trade's `exchange` field to the transaction's currency code (e.g. `"USD"`) rather than a real exchange (`"US"`). Every dividend therefore resolved to a phantom duplicate security distinct from the one its buy/sell trades use - e.g. a real "MU" holding on exchange `US` plus an invisible, disconnected "MU" dividend history on exchange `USD`. Now maps currency to the exchange it actually trades on in this account (AUD-->ASX, USD-->US, HKD-->HK) for any row referencing a real security, leaving the `CASH` placeholder symbol (deposits/withdrawals/FX transfers - not a real holding) unaffected. Found while reviewing the July 2026 USD import preview; historical duplicates already created for ATOM, BITU, and FANG were corrected directly in the database (4 dividend trades repointed to their correct security, 3 phantom security rows deleted).
- **Moomoo PDF import - DRIP share movements created a duplicate security and were misclassified as an outright purchase** - `parseMovementSection` (`backend/src/services/pdf-parser/moomoo.ts`) only recognized a movement's exchange/security-name context line when it contained the literal word "Other" (the Type shown for Gift Share promotions). A Dividend Reinvestment Plan (DRIP) movement's context line instead reads "Asset Adjustment", so the exchange was never captured and silently fell back to a hardcoded default of `US` - creating a second, phantom security record for a stock already held on `ASX` instead of adding to the existing holding. Detection is now based on the presence of an exchange code (`US`/`ASX`/`HK`) rather than a specific Type string. Separately, a comment containing "DRIP" is now classified as `trade_type: 'drp'` instead of `'buy'`, so it can be distinguished from an outright purchase in reports - the statement carries no dollar figure for the reinvested amount, so the true dividend income and cost base still need manual entry (the per-unit distribution rate can be checked against the fund's own dividend history). Verified against a real statement that had created a duplicate GDX security; the DB rows affected by this import were corrected directly (repointed to the real security, split into a dividend + drp pair).
- **Moomoo PDF import - Corporate Action dividends silently dropped when the comment wraps onto separate lines** - `parseCashSection` (`backend/src/services/pdf-parser/moomoo.ts`) only collected a cash-line's wrapped comment text (across the following 1-5 physical lines) for `Currency Exchange` entries. A `Corporate Action` dividend line can appear as just `"date time Corporate Action +6.75"` with nothing after the amount, with the actual description ("MU 45.00000000 SHARES\nDIVIDENDS 0.14999990 USD PER\nSHARE") wrapping onto the next lines - with no inline comment to extract a symbol from, the whole dividend was silently skipped. Generalized the wrapped-comment collection to apply to every cash-line type, not just Currency Exchange. Verified against a real statement that was dropping a $6.75 MU dividend, with byte-identical output on two previously-working statements (no regression).

## [v0.7.0] - 2026-09-06

### Fixed

- **Reconcile Against Moomoo - flagged manually-consolidated multi-fill orders as discrepancies** - A single order that fills across several partial executions can be recorded as one aggregated row on one side (e.g. a manually-entered trade merging same-price fills into one line - confirmed against real data by notes like "Manual" or "Update from 100 to 200 manually" on such rows) and as separate line items on Moomoo's file. The reconcile tool's 1:1 matching could never match these individually, so it flagged financially-identical trades as missing/unexpected. Added a second matching pass: leftover entries for the same (type, symbol) are date-clustered, and a cluster reconciles as a whole if the totals on both sides tie out exactly - shown in the UI as "matched as a consolidated order" rather than a discrepancy. Verified against a real annual export that surfaced exactly this case (two ASTS orders, 70 and 200 shares) - now correctly reconciles with zero discrepancies. (`backend/src/services/reconcile/annualReconcile.ts`, `frontend/src/pages/groups/GroupReconcilePage.tsx`)
- **Group Tax Report - dividends/interest converted at today's rate instead of each payment's own date** - The Tax Summary previously converted all foreign-currency dividends and interest to the base currency using a single flat "today" exchange rate, while the exported Trade Ledger converted each payment at its own transaction-date rate - so the same income showed two different totals depending on which part of the same report you read. Now both use the payment's own date, the same treatment already used for capital gains' disposal-date rate, so the Tax Summary and Trade Ledger always agree. A tooltip on the Dividends/Interest/Other Income stat cards (`GroupTaxPage.tsx`) explains the methodology. (`backend/src/services/reports/groupTax.ts`)
- **Moomoo annual "Financial Year Summary" parser - dividends double-counted and understated** - `parseMoomooAnnualSummary` (`backend/src/services/pdf-parser/moomoo-xlsx.ts`) used dividends' net-of-withholding-tax amount instead of the gross amount (understating assessable foreign dividend income, since AU tax residents gross up and claim a separate foreign-income-tax-offset rather than reducing income by the tax withheld), and would additionally re-emit every dividend a second time from the Cash Overview sheet's "CASH DIVIDEND"/"WITHHOLDING TAX" lines as generic deposits/withdrawals - silently double-counting income if this file were ever imported. Verified against a real full-FY export: reconciled all 215 buy/sell trades, 3 dividends, and 46 deposits/withdrawals to the cent against the database (two cosmetic-only quirks aside - Moomoo's own file rounds displayed "Avg Price" more coarsely than the actual transaction amount, and reports a handful of early-AEST-morning trades one calendar day earlier, apparently using UTC internally).
- **Moomoo PDF import - trades silently dropped when a security name wraps across 2+ lines** - `parseTradesSection` (`backend/src/services/pdf-parser/moomoo.ts`) only accounted for a security name wrapping onto a single extra line before the symbol. Long ETF names that wrap across two lines (e.g. "Global X Artificial Intllgnc Infras" / "ETF", or "Global X Copper Miners ETF" / "AUD Inc") caused the second name fragment to be misread as the symbol, and the trade was silently excluded from the import preview with no warning. Now consumes all consecutive wrapped name lines (up to 5, as a safety cap) and correctly treats the last one as the symbol. Verified against a real statement that was dropping 2 AUD sells worth $3,227.40 combined - both now parse correctly with no change to the 8 trades in an unaffected statement.
- **Import Trade Preview - sell proceeds shown inflated by 2x the fee** - The "Total" column on the import preview table (`frontend/src/pages/ImportPage.tsx`) computed every row as `amount + brokerage`, which is correct for a buy (fees add to cost) but backwards for a sell (fees reduce proceeds). A $424.00 EQR sell with a $3.00 fee displayed as $427.00 instead of the broker-confirmed net $421.00. Now branches on `trade_type`: subtracts brokerage for sells, adds it for buys/other types. Display-only - the underlying parser output and all saved trade/cost-basis calculations were already correct, so no re-import is needed for previously-confirmed trades.

### Added

- **Reconcile Against Moomoo** - New group-level report (`/groups/:id/reconcile`, linked from the Group Dashboard) that uploads Moomoo's annual "Financial Year Summary" .xlsx export and compares it against what's actually saved in the database - a read-only check, nothing is imported or modified. The single file covers the whole account (both AUD and USD legs); each portfolio in the group is automatically matched against the slice of the file in its own currency, the same way monthly PDF imports are currency-filtered per portfolio. Reports a clear pass/fail per portfolio plus itemized tables for anything in the file but missing from the database, anything in the database but missing from the file, and (informational only) trades that matched but landed on a different calendar date - this last case is expected for early-AEST-morning trades, where Moomoo's annual export appears to timestamp in UTC while the monthly statements it's derived from use local time. Formalizes the manual reconciliation process used to validate the FY2025-26 fixes above; verified against a real annual export with zero discrepancies on both portfolios. (`backend/src/services/reconcile/annualReconcile.ts`, `backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupReconcilePage.tsx`, `frontend/src/hooks/useGroupReports.ts`)
- **"Other Income" trade type** - Broker referral/incentive cash rewards (Moomoo's "Stock Cash Coupon" and "Cash Voucher") were previously imported as `interest`, which overstated interest income and disagreed with Moomoo's own annual tax summary (which reports these under neither Dividends nor Interest - its Interest total was correctly $0.00). New `other_income` trade type, added to the tax calculations (individual and group), the Group Tax Report export, the Trades page filter, and the manual trade-entry form. **Migration `011_other_income.sql` must be run before deploying this change** - it extends the `trade_type` CHECK constraint and reclassifies existing coupon/voucher rows that were previously stored as `interest`. (`supabase-central/migrations/011_other_income.sql`, `backend/src/services/pdf-parser/moomoo.ts`, `backend/src/services/reports/groupTax.ts`, `backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`, `frontend/src/pages/reports/TaxPage.tsx`, `frontend/src/pages/groups/GroupTaxPage.tsx`, `frontend/src/pages/TradesPage.tsx`, `frontend/src/components/forms/TradeForm.tsx`)
- **Group Tax Report export (XLSX / PDF)** - The consolidated Group Tax Report (`/groups/:id/tax`) now has **XLSX** and **PDF** export buttons next to the FY filters. New endpoint `GET /api/groups/:id/tax/export?fyStart=&year=&format=xlsx|pdf` returns:
  - **Tax Summary** - same totals as the on-screen report (dividends, interest, short/long-term CGT, CGT discount, taxable income), plus the per-portfolio breakdown.
  - **Trade Ledger** - every trade across all portfolios in the group for the selected FY, each converted to the group's base currency at **that trade's own trade-date FX rate** (not today's rate), so historical conversions stay accurate regardless of when the report is generated.
  - **Capital Gains** - the flattened FIFO CGT lot detail (buy/sell dates, cost base, proceeds, discount eligibility, net gain) converted at each lot's disposal-date rate, matching `/api/groups/:id/capital-gains`.
  - The existing `/api/groups/:id/tax` summary route was refactored to share this same computation (`backend/src/services/reports/groupTax.ts`) rather than duplicating the FX/CGT logic - its response shape is unchanged. XLSX generation reuses the existing `xlsx` dependency; PDF generation adds `pdfkit`. (`backend/src/services/reports/groupTax.ts`, `backend/src/services/export/groupTaxExport.ts`, `backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupTaxPage.tsx`, `frontend/src/hooks/useGroupReports.ts`)
- **Target Portfolio holdings - sortable columns** - On the target portfolio detail/edit page (`/target-portfolios/:id`), the **Category** and **Alloc %** column headers are now clickable to sort the holdings rows; clicking again toggles ascending/descending. Sorting is a one-shot reorder (rows don't jump while a cell is being edited) and the new order persists on **Save** via `sort_order`. Rows with a blank category always sort to the bottom. Sort logic is a pure `sortDraftItems` helper with unit coverage. (`frontend/src/pages/targets/TargetPortfolioDetailPage.tsx`, `frontend/src/pages/targets/sortDraftItems.test.ts`)
- **Target Portfolio holdings - dollar allocation column** - The detail/edit page header now has an **Investable** field (default `$100,000`, persisted per-portfolio in `localStorage` under `folio_target_investable_<id>`) representing hypothetical capital to deploy. A new read-only **Alloc $** column shows each row's `allocation_pct / 100 x investable`, and the holdings header shows the running allocated-dollar total against the investable figure. Pure `allocationValue` helper with unit coverage. (`frontend/src/pages/targets/TargetPortfolioDetailPage.tsx`, `frontend/src/pages/targets/sortDraftItems.test.ts`)


## [v0.6.6] - 2026-08-08

### Security

- **Dependency vulnerability patching** - Ran a full `npm audit` sweep across both projects and applied all in-range fixes:
  - Backend: 9 advisories --> 1 remaining (`multer` 2.1.1 --> 2.2.0 fixes two DoS advisories; `ip-address`, transitively pulled in by `express-rate-limit`, patched for SSRF/trust-boundary bypass advisories; `js-yaml`, `esbuild`, `brace-expansion`, `form-data` patched in the `jest`/`ts-jest`/`tsx` dev toolchain).
  - Frontend: 10 advisories --> 0 remaining (`axios` 1.16.1 --> 1.19.0 fixes prototype-pollution and proxy-leakage advisories; `react-router`/`react-router-dom` 7.15.1 --> 7.18.2 fixes a DoS and a CSRF-bypass advisory; `vite` 8.0.14 --> 8.2.1 fixes a dev-server path-traversal advisory; `undici`, `nanoid`, `postcss`, `@babel/core`, `brace-expansion`, `form-data` patched in the `eslint`/`jsdom`/`vite` dev toolchain).
  - All fixes landed inside existing `package.json` semver ranges (lockfile-only changes); `tsc --noEmit` and both test suites verified clean on each side.
- **Known issue - `xlsx` (SheetJS) has no fix available on npm**: `backend/package.json` pins `xlsx@^0.18.5`, used by [`moomoo-xlsx.ts`](backend/src/services/pdf-parser/moomoo-xlsx.ts) to parse user-uploaded Moomoo statement exports. Two high-severity advisories (prototype pollution, ReDoS) affect all npm-published releases - SheetJS stopped publishing fixed versions (0.20.2+) to npm and only distributes them via `cdn.sheetjs.com`. Remediation (CDN pin or migration to `exceljs`) is still open - tracked here rather than applied, since it needs verification against the Moomoo export format.
- Checked for recent supply-chain compromises (Axios RAT campaign, March 2026; Shai-Hulud "keyv/cacheable" worm, August 2026) - confirmed not applicable, all installed versions predate the compromised releases and no dependency range can resolve into them on a fresh install.


## [v0.6.5] - 2026-06-06

### Added

- **Target Portfolios** - New menu section to define named ideal stock allocations and compare them against actual holdings for rebalancing guidance. Key capabilities:
  - Create multiple target portfolios, each with a list of stocks, allocation percentages (must total 100%), exchange, and category labels.
  - One portfolio is active at a time; clicking **Set Active** deactivates all others.
  - **Rebalance analysis** (GET `/api/target-portfolios/:id/rebalance?portfolioId=xxx`) - compares target allocations against live holdings. Each stock is classified as BUY / SELL / HOLD / EXIT (+/-1% tolerance). For sells and exits, FIFO lot matching estimates short-term and long-term capital gains separately. Tax is estimated at SMSF accumulation-phase rates (15% short-term, ~10% long-term after 1/3 discount). Recommended sell order is: losses first --> long-term gains --> short-term gains (least tax first).
  - Three frontend pages: list view (`/target-portfolios`), detail/edit view (`/target-portfolios/:id`), and rebalance view (`/target-portfolios/:id/rebalance`).
  - SQL migration: `supabase-central/migrations/010_target_portfolios.sql` - **must be run manually in Supabase Dashboard** (creates `folio.target_portfolios` and `folio.target_portfolio_items` with RLS).
  - New API routes: `backend/src/routes/targetPortfolios.ts` registered at `/api/target-portfolios`.
  - New hooks: `frontend/src/hooks/useTargetPortfolios.ts`.
  - New types: `TargetPortfolio`, `TargetPortfolioItem`, `RebalanceAction`, `TaxTier`, `RebalanceRow`, `RebalanceTaxSummary`, `RebalanceResult` in `frontend/src/types/index.ts`.


## [v0.6.4] - 2026-06-02

### Added

- **Cash Flow report** - New page under Reports showing all deposits and withdrawals for any date range (YTD / 1Y / 2Y / All / Custom). Transactions are auto-classified from their notes: "Bank Transfer" and "FX Transfer" are detected by keyword; anything else falls into "Other". "Bank Transfer" and "Other" deposits are combined into a single **Bank Transfer Deposits** card (both represent cash-in from your bank - e.g. Zepto payments are classified the same as labelled bank transfers). FX transfers are grouped by **direction** (e.g. "FX Transfer (USD --> AUD)", "FX Transfer (AUD --> USD)") - direction is parsed from the notes field so new currency pairs appear automatically. Each direction card shows the deposit side (what arrived in the destination currency). All three cards include a hover tooltip explaining what is included. A category filter dropdown lets users drill into each type. A "Category" column is shown in the table. Supports Individual / Group toggle; Group view converts all amounts to the group base currency and shows a Portfolio column. (`backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`, `frontend/src/pages/reports/CashFlowPage.tsx`, `frontend/src/hooks/useReports.ts`, `frontend/src/hooks/useGroupReports.ts`, `frontend/src/components/layout/Sidebar.tsx`)

### Changed

- **Capital Gains: replaced FY year selector with standard date range picker** - The page now uses the same YTD / 1Y / 2Y / All / Custom picker as every other report, making it consistent and allowing arbitrary date ranges. The 50% CGT discount is still calculated based on hold period >= 365 days. A new `calculateCapitalGainsByRange()` function was added to the holdings calculation service; both individual and group endpoints now accept `start_date` / `end_date` params. (`backend/src/services/calculations/holdings.ts`, `backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`, `frontend/src/pages/reports/CapitalGainsPage.tsx`)

## [v0.6.3] - 2026-06-02

### Added

- **Holdings: Group view** - The Holdings page now has the same Individual / Group toggle used on every report page. In Group mode, holdings are aggregated across all portfolios in the selected group: the same symbol held in multiple portfolios is merged into one row, all values are converted to the group base currency via live FX rates, and cash balances across all portfolios are summed into a single CASH row. (`backend/src/routes/groups.ts`, `frontend/src/hooks/useGroupReports.ts`, `frontend/src/pages/HoldingsPage.tsx`)

## [v0.6.2] - 2026-06-02

### Fixed

- **Statistics: CAGR and Beta incorrect for long date ranges (2Y / All)** - Monthly returns were calculated as simple (end - start) / start on raw NAV. When portfolios were initially funded, the deposit month showed an inflated "return" (e.g. NAV $0 --> $200 K appeared as a gain) which distorted cumulative CAGR and skewed the mean portfolio return, causing Beta to blow up (e.g. -18). Fixed using the Modified Dietz method: `R = (end - start - CF) / (start + CF x 0.5)` where CF is the net external cash flow per month. Both group and individual statistics endpoints updated. (`backend/src/services/calculations/statistics.ts`, `backend/src/routes/groups.ts`, `backend/src/routes/reports.ts`)

- **Statistics: Beta / Correlation both 0.00 for "All" range** - Benchmark data was fetched from `2000-01-01`; Yahoo Finance fails silently for 26-year ranges, returning an empty series. `alignReturnMaps` then found no common months with the portfolio, yielding Beta = 0 and Correlation = 0. Fixed by anchoring the benchmark fetch to the portfolio's actual first data date instead of the date-range `fromDate`. (`backend/src/routes/groups.ts`, `backend/src/routes/reports.ts`)

- **Trades page: type filter and pagination broken** - The backend `trade_type` query param was silently ignored (only `from`, `to`, `page`, `limit` were read). The default limit was 50, capped at 200, so older trades never appeared. Both filters are now applied client-side after fetching up to 2 000 trades in a single request. (`backend/src/routes/trades.ts`, `frontend/src/hooks/usePortfolio.ts`, `frontend/src/pages/TradesPage.tsx`)

### Added

- **Transfer In trade type** - Shares received from another broker/account can now be recorded as `transfer_in`. Unlike a buy, no cash is deducted; unlike a deposit, shares are added to FIFO holdings at the recorded cost basis for CGT purposes. The type appears in the Add/Edit Trade form and Trades page filter dropdown. (`backend/src/routes/trades.ts`, `backend/src/types/index.ts`, `backend/src/services/calculations/holdings.ts`, `frontend/src/types/index.ts`, `frontend/src/components/forms/TradeForm.tsx`, `frontend/src/pages/TradesPage.tsx`)

- **Drawdown: "Time in Drawdown" card** - The card now shows the percentage of sessions in drawdown (e.g. "82.6%") as the headline, with the raw session counts in the subtitle ("218 of 264 sessions"). Previously showed a raw count labelled "total days" which was misleading - the denominator is portfolio valuation data points, not calendar days. Card renamed from "Days in Drawdown" to "Time in Drawdown". (`frontend/src/pages/reports/DrawdownPage.tsx`)

## [v0.6.1] - 2026-06-02

### Changed

- **Group dashboard: "Total Return" renamed to "Unrealised Gain"** - The label better describes what the metric actually is: the profit/loss on currently held open positions only (market value minus cost base), excluding closed trades and cash. The card now also shows an "Invested: A$X" subtitle indicating the current market value of open stock positions. (`frontend/src/pages/groups/GroupDashboardPage.tsx`)

- **Group dashboard: "Return %" card removed** - The percentage was already shown as the trend line directly under Unrealised Gain, making the standalone card redundant. Dashboard is now 4 cards: NAV - Unrealised Gain - YTD Return - Cash. (`frontend/src/pages/groups/GroupDashboardPage.tsx`)

### Added

- **Group dashboard: tooltips on all summary cards** - Hovering the ⓘ icon next to any card label shows a plain-English explanation of how the metric is calculated (NAV, Unrealised Gain, Return %, YTD Return, Cash). (`frontend/src/components/ui/StatCard.tsx`, `frontend/src/pages/groups/GroupDashboardPage.tsx`)

- **Group dashboard: Cash balance card** - A fifth summary card now shows total uninvested cash across all portfolios (converted to the group base currency) and its percentage of total portfolio value, so you can see your cash position at a glance. (`backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupDashboardPage.tsx`)

- **Group dashboard: Australian Financial Year (FY) YTD toggle** - The YTD Return card now has a CY/FY toggle. CY measures return from Jan 1 of the current calendar year; FY measures return from Jul 1 of the current Australian financial year (e.g. Jul 2025 for FY2026). Both values are computed server-side and returned in the summary payload. (`backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupDashboardPage.tsx`)

## [v0.6.0] - 2026-06-02

### Changed

- **Current Holdings page: portfolio name and currency shown in subtitle** - The holdings page now displays the active portfolio name and currency directly under the "Current Holdings" title (e.g. "Moomoo Personal AUD (AUD) - 6 positions"), matching the pattern used on the Import Trades page. (`frontend/src/pages/HoldingsPage.tsx`)

### Fixed

- **Portfolio switch via selector leaves stale data on all portfolio-specific pages** - Switching portfolios via the top-bar selector only updated `activePortfolio` in React context; it never navigated. The URL stayed at the old portfolio's route (e.g. `/portfolios/AUD_ID/holdings`), so `useParams` kept returning the old ID. Pages derive their data-fetch key from `id || activePortfolio?.id` - since the URL param is always truthy, `activePortfolio` was silently ignored for data. The result: the subtitle updated to the new portfolio name (from context) but all data remained from the previous portfolio. Fixed by navigating to the equivalent sub-path for the new portfolio whenever the switch happens on a portfolio-specific route (e.g. switching while on Holdings navigates to the new portfolio's Holdings). Dashboard, Groups, and Settings pages are unaffected. (`frontend/src/components/layout/PortfolioSelector.tsx`)

- **Group performance chart: ASX stocks looked up without exchange suffix, causing wrong prices** - The group `/performance` and drawdown endpoints called `getHistoricalPrices` without the `exchange` parameter. For ASX-listed symbols, this meant Yahoo Finance received the raw ticker (e.g. `EQR`) instead of the exchange-qualified form (`EQR.AX`), and returned the wrong company entirely - in this case Equity Residential (NYSE: EQR, ~A$61/share) instead of the small ASX stock (A$0.315/share). The 1,600-share EQR position was valued at ~A$97,600 instead of ~A$504, spiking the group TWR chart to +2250% on the day of purchase and creating a phantom -91% max drawdown when the position corrected. Fixed by passing `sec?.exchange` to all affected `getHistoricalPrices` calls, matching the pattern already used consistently in `reports.ts`. (`backend/src/routes/groups.ts`)

- **Price history cache contained wrong NYSE:EQR prices** - Even after the exchange parameter fix, the performance chart continued spiking because 494 stale price rows for `EQR` (fetched earlier as NYSE: Equity Residential, $58-$78/share) were cached in `price_history` under EQR's `security_id`. The cache check fires before the Yahoo Finance call, so the corrected `EQR.AX` fetch was never reached. Resolved by directly deleting all `price_history` rows for the EQR security; the next request will re-fetch via `EQR.AX` and cache correct ASX prices.

- **Group performance chart: early oscillations (e.g. -75% in first months) from dropped external flows** - The group TWR was using `extFlowByDate[date]` directly in the per-portfolio `dateMap`. Deposits/withdrawals on non-priceMap dates (weekends, holidays) had no priceMap entry and were silently dropped: `getCashAt()` already reflected the deposit in `totalValue`, but the extFlow neutraliser on the TWR denominator never fired. The next priceMap date would see the cash appear "for free" (no extFlow), inflating the multiplier and producing a large artificial spike. On display re-normalisation the chart start used this inflated multiplier as its baseline - so all subsequent normal market drops appeared as deep losses (up to -75% in the early chart). Fixed by remapping each portfolio's external flows to the next available priceMap date before building the `dateMap`, matching the pattern in `reports.ts` individual TWR. (`backend/src/routes/groups.ts`)

- **Performance chart: stale price cache causes artificial portfolio drop at end of chart** - The `price_history` cache check only validated that the cache started early enough (within 7 days of `fromDate`), but never checked whether the cache was fresh at the trailing end. When a security's cache ended on an older date (e.g. Friday May 29) while another holding had prices through a more recent date (e.g. Monday June 1), the combined `priceMap` included June 1 but the stale holding had no entry for that date. `calculateHoldings` returns `market_value: null` for any holding with no price, which collapses to `0` in the portfolio-value sum - producing an artificial drop in the TWR chart on every date where any holding is cache-stale. Fixed by adding an end-date staleness check: if the cache's last row is more than 3 calendar days before the requested `toDate`, the cache is bypassed and a fresh Yahoo Finance fetch is issued (upsert keeps the existing rows and adds the missing ones). (`backend/src/services/market-data/yahoo.ts`)

- **Group dashboard: NAV and YTD return excluded cash balance** - The group summary endpoint calculated NAV as the sum of stock market values only, ignoring cash balance. After a large selloff (e.g. liquidating most US positions in January 2026), the cash proceeds were invisible to the NAV calculation, causing a massive apparent drop in both Net Asset Value and YTD Return. The fix mirrors the individual portfolio logic: `totalValue = investedValue + cash_balance`, and the YTD start value similarly includes the cash balance at 01 Jan. (`backend/src/routes/groups.ts`)

- **PDF import: multiple same-day Bank Transfer Deposits collapsed into one** - When several bank deposits arrive on the same day for the same amount (e.g. 7x A$1,000 on 30 Dec 2025), the dedup key treated them as identical and imported only one. The cash section pattern now captures the HH:MM:SS timestamp for each row and appends it to `notes` for `Bank Transfer Deposits` entries (e.g. `"Bank Transfer Deposits 14:51:09"`), giving every transfer a unique identifier. `Cash In Out` entries already carry unique Zepto payment references and are unaffected. (`backend/src/services/pdf-parser/moomoo.ts`)

- **PDF import: sell trade skipped when date appears on its own line** - Some PDF layouts render the symbol/exchange/currency together on one line (e.g. `BFLY \t US \t USD`) and the trade date alone on the very next line, rather than as a 4th tab-separated token. The parser did not recognise this layout and silently skipped those trades. The most impactful case was a Butterfly Network (BFLY) sell of 400 shares on 2025-10-03 that was entirely absent from the imported trade history. Fixed by adding a fifth layout branch: if line 2 has exactly 3 tokens (symbol, exchange, currency) and the immediately following line is a bare `YYYY/MM/DD` date, consume that line as the date. (`backend/src/services/pdf-parser/moomoo.ts`)

## [v0.5.5] - 2026-06-01

### Changed

- **Import page: portfolio context shown in subtitle** - The Import Trades page now displays the target portfolio name and currency directly under the title (e.g. "Importing into **Moomoo Personal Portfolio** (AUD)"), making it immediately clear which portfolio will receive the imported trades. (`frontend/src/pages/ImportPage.tsx`)

### Fixed

- **PDF import: missing trade when symbol renders on its own line** - Some Moomoo PDF statements break the symbol token onto a separate line before the exchange/currency/date line (e.g. `"INUV\n"` then `"US\tUSD\t2025/08/08"`). The parser's 4-token check skipped these trades entirely (e.g. the INUV 500-share buy on 08 Aug 2025 was silently dropped). The parser now detects a single-uppercase-word line as a split symbol and reads the next line for exchange/currency/date. (`backend/src/services/pdf-parser/moomoo.ts`)

- **PDF import: trade missing when currency and date are space-merged on line 2** - Some PDF renders produce `"SYMBOL \t EXCHANGE \t CURRENCY DATE"` (3 tokens, currency and date joined by a space instead of a tab). The parser skipped these trades entirely (e.g. the BITU 27-share sell on 04 Sep 2025). Added a branch that detects this layout and splits the last token to recover the currency and date. (`backend/src/services/pdf-parser/moomoo.ts`)

- **PDF import: Bank Transfer Deposits not recognised** - Direct bank deposits recorded as `Bank Transfer Deposits` in the Changes in Cash section were silently ignored. Added the type to the cash-section pattern; positive amounts are imported as `deposit` trades. (`backend/src/services/pdf-parser/moomoo.ts`)

- **PDF import: Corporate Action cash dividends not parsed** - ETF cash distributions recorded as `Corporate Action` in the Changes in Cash section (e.g. BITU per-share dividend payout) were silently ignored because the pattern only matched `Asset Adjustment | Coupon | Cash In Out | Currency Exchange`. Added `Corporate Action` to the pattern: positive amounts are imported as `dividend` for the named security; negative amounts (withholding tax) are skipped since the gross dividend is the authoritative income figure. (`backend/src/services/pdf-parser/moomoo.ts`)

### Fixed

- **XLSX import: brokerage always $0** - The Moomoo annual XLSX uses the column name `Transaction Fee(Inc.GST)` but the parser was looking for `Bokerage(Inc.GST)` / `Brokerage(Inc.GST)` (both incorrect). Every trade imported via XLSX had brokerage = $0, which understates the cost base and overstates capital gains. Fixed by adding `Transaction Fee(Inc.GST)` as the primary lookup with the old names retained as fallbacks for older file formats. 39 of 49 trades in the 2024-25 file had non-zero fees affected. (`backend/src/services/pdf-parser/moomoo-xlsx.ts`)

- **XLSX import: Cash Overview not parsed** - Bank deposits (ZEPTO_PR PayID references), AUD<-->USD internal account transfers, and Moomoo cash vouchers from the Cash Overview sheet were silently ignored. These are external cash flows required for accurate TWR / Modified Dietz calculations. They are now parsed as `deposit` or `withdrawal` trades based on the sign of the amount, with the Comment stored as `notes` for display and deduplication. Stock Cash Coupons are intentionally skipped because they are already captured as dividend/interest trades via the monthly PDF import. (`backend/src/services/pdf-parser/moomoo-xlsx.ts`)

- **XLSX import: multiple same-day same-amount deposits collapsed** - The dedup key for deposit/withdrawal trades was `date|symbol|type|qty|price`, which caused multiple deposits of the same amount on the same day (e.g. three separate $1,000 Zepto transfers) to be treated as duplicates of each other. Both parse-time and confirm-time dedup now include the `notes` field (i.e. the payment reference) for deposit/withdrawal trades, so entries with different Zepto references or transfer comments are correctly treated as distinct trades. (`backend/src/routes/trades.ts`)

- **XLSX import: `mapMarket` never handled `ASX` directly** - Newer Moomoo files emit `Market: "ASX"` while the parser only had explicit cases for `"AU"` --> ASX. The `default` branch happened to return `"ASX"` anyway, but the case is now explicit for clarity. (`backend/src/services/pdf-parser/moomoo-xlsx.ts`)

## [v0.5.4] - 2026-06-01

### Changed

- **Report page layout: time-range controls moved below the title** - Monthly Profit, Statistics, Dividends, Drawdown, and Capital Gains pages now follow the same two-row layout as Portfolio Diversity: the Individual / Group switcher stays in the top-right corner of the header, while the date-range picker (YTD / 1Y / 2Y ... / Custom) and the Capital Gains FY selectors appear on a second row directly underneath the title. (`frontend/src/pages/reports/MonthlyProfitPage.tsx`, `StatisticsPage.tsx`, `DividendsPage.tsx`, `DrawdownPage.tsx`, `CapitalGainsPage.tsx`)

## [v0.5.3] - 2026-06-01

### Fixed

- **Portfolio Diversity Sector / Type / Country always showing "Other" / "Unknown"** - The `securities` table only stores `symbol`, `name`, `exchange`, and `currency` at trade-import time; `sector`, `asset_type`, and `country` were permanently null. Both the individual and group Diversity endpoints now lazily enrich missing metadata on first load: they call Yahoo Finance `assetProfile` (sector, country) and `quoteType` (Equity / ETF / Mutual Fund ...) modules in parallel, persist the results back to the `securities` table, and return enriched data for the current request. Subsequent loads use the cached DB values so there is no extra latency. Country falls back to an exchange --> country mapping (ASX --> Australia, NYSE/NASDAQ --> United States, etc.) for ETFs and other instruments that have no `assetProfile`. (`backend/src/services/market-data/yahoo.ts`, `backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`)

### Changed

- **Report pages default to Group view** - When a user has at least one portfolio group the Individual / Group switcher now opens in Group mode instead of Individual mode, so the aggregate view is the first thing seen. (`frontend/src/hooks/useReportViewSwitcher.ts`)

### Fixed

- **Dividends page showing CASH transactions** - Deposits, withdrawals, and broker cash-management entries recorded against the synthetic CASH security were appearing in the Payment History table. Both the individual and group endpoints now exclude any transaction whose security symbol is `CASH`. (`backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`)

- **Individual / Group switcher layout inconsistency** - In Individual mode the portfolio dropdown was wrapping to a second line while in Group mode the group dropdown stayed inline. Removed `flex-wrap` from the switcher container so the toggle and dropdown are always side-by-side. (`frontend/src/components/ui/ReportViewSwitcher.tsx`)

## [v0.5.2] - 2026-06-01

### Added

- **Option A: Individual / Group context switcher on all 8 report pages** - Every report page now shows an "Individual - Group" toggle (visible only when the user has at least one portfolio group). Switching to Group aggregates data across all portfolios in the selected group and converts amounts to the group's base currency. New group-level backends added for all previously missing reports: Dividends, Diversity, Drawdown, and Statistics. Existing group Performance, Monthly Profit, Capital Gains, and Tax backends are reused. The switcher auto-selects the group the current portfolio belongs to when switching modes. (`frontend/src/components/ui/ReportViewSwitcher.tsx`, `frontend/src/hooks/useReportViewSwitcher.ts`, `backend/src/routes/groups.ts`)

### Fixed

- **Individual portfolio report pages all returning empty data** - Capital Gains, Tax, Dividends, Diversity, and Upcoming Dividends pages were silently broken: their hooks call `/reports/` prefix API paths (e.g. `/api/portfolios/:id/reports/capital-gains`) but the backend only exposed the old paths without that prefix (e.g. `/:id/capital-gains`). Additionally, the old routes returned wrong response shapes (`{ lots, summary }` instead of `CapitalGain[]`, `{ items, total }` instead of `DividendSummary`, etc.). Added five correct `/reports/` prefix routes with properly shaped responses matching the frontend types. (`backend/src/routes/reports.ts`)

- **TaxPage stat cards showing dollar amounts as trend percentages** - Same `trend={dollar_amount}` bug fixed for Capital Gains in v0.5.0 and Monthly Profit in this cycle. Removed `trend` from all six stat cards in TaxPage. (`frontend/src/pages/reports/TaxPage.tsx`)

### Added

- **Monthly Profit report: backend route was completely missing** - `GET /api/portfolios/:id/reports/monthly-profit` did not exist, causing every Monthly Profit page to silently show empty data. Now implemented using Modified Dietz: `profit = end_value - start_value - net_flows`, `return_pct = profit / (start_value + 0.5 x net_flows) x 100`. Both invested value and cash balance are included. (`backend/src/routes/reports.ts`)

- **Drawdown report: backend route was completely missing** - `GET /api/portfolios/:id/reports/drawdown` did not exist. Now implemented as a rolling peak-to-trough percentage: the peak is tracked from full history so the rolling maximum is accurate even when the display range starts mid-portfolio. (`backend/src/routes/reports.ts`)

- **Group Monthly Profit page** - New `GET /api/groups/:id/monthly-profit` endpoint aggregates month-by-month P&L across all portfolios, converting each to the group's `base_currency` at today's FX rate. Frontend: new `GroupMonthlyProfitPage` at `/groups/:id/monthly-profit`, linked from the group dashboard (header link row and table footer). (`backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupMonthlyProfitPage.tsx`, `frontend/src/hooks/useGroupReports.ts`)

## [v0.5.1] - 2026-06-01

### Added

- **Report pages now show active portfolio name in subtitle** - All 8 report pages (Performance, Monthly Profit, Statistics, Tax, Dividends, Capital Gains, Diversity, Drawdown) append the active portfolio name to their subtitle, e.g. "Portfolio returns over time - Moomoo Personal USD". Resolves confusion when switching between portfolios - it's no longer ambiguous which portfolio's data is being displayed. Group report pages are unchanged (the group name already appears in the back-navigation link). (`frontend/src/pages/reports/*`)

### Fixed

- **AUD portfolio chart: overdraft-leverage zombie resumption (-99.17% crash)** - After the AUD-->USD FX withdrawal, the cash balance went deeply negative (-A$13,522) while ASX stocks still held positive value (A$14,000), leaving a net portfolio of only A$478. Because both `adjustedBase` and `totalValue` were positive on the withdrawal day, `chainBroken` never fired - the TWR chain continued. As ASX stocks subsequently fluctuated, the portfolio oscillated between barely-positive and negative `totalValue`. Every time `totalValue` went negative the null branch fired and `prevValue` was frozen at the prior small value (e.g. A$478). The next day a slight stock recovery pushed `totalValue` barely positive (e.g. A$35), computing a catastrophically small factor (35/478 = 0.073 --> -93% single-day drop). A subsequent recovery then computed a massive positive factor (478/35 = 13.7x), creating the oscillating zombie chart. Fixed by adding a third chain-break condition checked *before* the valid/null branch split: `cashBalance < 0 && totalValue < -cashBalance` - fires when negative cash (from any source) is larger than the total portfolio value. `cashBalance` is now exposed from `portfolioValues` for this purpose. (`backend/src/routes/reports.ts`)

### Changed

- **Group Capital Gains + Tax: FX conversion now uses disposal-date rate (ATO-compliant)** - Previously the group `/capital-gains` and `/tax` endpoints fetched a single "today's rate" per currency and applied it to every lot regardless of when it was sold. The ATO requires the exchange rate at the date of each disposal. Now each CGT lot is converted at its own `sell_date` FX rate. Unique `(currency, sell_date)` pairs are collected upfront and fetched in parallel (deduplicated) so the Yahoo Finance API is called at most once per pair - no extra latency for portfolios with no foreign-currency CGT. The `fx_rate` field on each lot now reflects the disposal-date rate; the per-portfolio display `fx_rate` in the Tax report remains today's rate (informational only). Dividend/interest income in the Tax report continues to use today's rate (income is not a disposal). (`backend/src/routes/groups.ts`)

## [v0.5.0] - 2026-06-01

### Fixed

- **Group Capital Gains total incorrect for multi-currency groups** - The stat cards summed `net_gain` values from all portfolio lots (AUD + USD) as if they were the same currency, producing a mixed-currency total. E.g. A$2,420 + US$1,867 = 4,287 (wrong) instead of A$2,420 + A$2,597 (FX-converted) = A$5,017. Fixed by fetching current FX rates in the group capital gains endpoint and adding `fx_rate`, `net_gain_base`, and `gross_gain_base` fields to each lot. The frontend stat cards now sum `net_gain_base` so the total matches the Tax Report. (`backend/src/routes/groups.ts`, `frontend/src/pages/groups/GroupCapitalGainsPage.tsx`)

- **Capital Gains / Tax Report stat cards showing dollar amounts as percentage trend** - `trend={shortTerm}` passed a dollar amount (e.g. 4286.55) to `StatCard.trend`, which formats it as a percentage "+4286.55%". These trend indicators make no sense for capital gain dollar totals. Removed `trend` from all capital gains and tax stat cards. (`frontend/src/pages/groups/GroupCapitalGainsPage.tsx`, `frontend/src/pages/groups/GroupTaxPage.tsx`)

- **Default financial year was January-December instead of July-June (AU)** - New users without a saved preference defaulted to calendar-year FY, so the Capital Gains and Tax pages opened on the wrong year type. Changed the fallback in `SettingsContext` from `'jan-dec'` to `'jul-jun'`. (`frontend/src/contexts/SettingsContext.tsx`)

- **Individual portfolio Capital Gains page: DateRange picker was non-functional** - The backend `/reports/capital-gains` endpoint only reads `fyStart` and `year` query params, but the frontend was sending `start_date`/`end_date` via `dateRangeToParams`. The date range was silently ignored and all gains always used the backend defaults. Fixed `useCapitalGains` hook to send `fyStart`+`year`. Replaced the non-functional DateRange picker on `CapitalGainsPage` with FY Type + Year selectors matching the group page. Reads preferred FY type from `SettingsContext`. Removed bogus `trend` props from stat cards. (`frontend/src/hooks/useReports.ts`, `frontend/src/pages/reports/CapitalGainsPage.tsx`)

- **TypeScript build failure: `net_gain_base` / `gross_gain_base` missing from `GroupCapitalGain` type** - Added `fx_rate`, `net_gain_base`, and `gross_gain_base` fields to the `GroupCapitalGain` interface. (`frontend/src/types/index.ts`)

- **AUD portfolio chart: zombie TWR resumption after overdraft (permanent-overdraft detection)** - The original `chainBroken` check (`extFlow < 0 && adjustedBase <= 0`) only fires when the withdrawal directly exceeds `prevValue`. In the AUD case `prevValue` was inflated by +150% TWR growth, so `adjustedBase` stayed positive even after the A$14,022 withdrawal. The chain kept running through the subsequent ASX stock decline; once stocks dropped far enough to make `totalValue <= 0` the chain froze, then "zombie-resumed" whenever prices briefly pushed `totalValue` back above zero, producing catastrophic downward factors. Fixed by adding a second break condition: when `totalValue <= 0 AND getNetDepAt(date) < 0` (more has been withdrawn than deposited), the chain is permanently broken. This specifically targets permanent overdraft portfolios (netDep < 0) while leaving normal portfolios that simply experience a temporary price dip unaffected. (`backend/src/routes/reports.ts`)

- **AUD portfolio chart: zombie TWR resumption after overdraft withdrawal** - After an FX withdrawal drove `adjustedBase <= 0` (withdrawal exceeded portfolio value), the chain was frozen with a large `prevValue` from the portfolio's peak. On later dates when ASX stock prices briefly pushed `totalValue` slightly positive (overcoming the deeply-negative cash balance), the chain would resume and compute `factor = tiny_totalValue / large_prevValue` --> catastrophic downward spike (e.g. -87%). Fixed by introducing a `chainBroken` flag: once `extFlow < 0 && adjustedBase <= 0` (a withdrawal exceeded the last valid portfolio value), the chain is permanently terminated and all subsequent dates push null. The AUD portfolio chart now correctly shows valid data from Aug-Nov 2024, then a permanent gap - no phantom crash values. (`backend/src/routes/reports.ts`)

- **Group chart: start display from last valid run - skip pre-gap AUD-only history** - The group `portfolioGain` series has two valid segments: Jun-Nov 2024 (AUD stocks only) and Jan 2025+ (USD-dominated after the FX transfer). Selecting "All" range was displaying both segments connected by a dashed null line, producing a confusing chart with a -100% dip and a jump. Added "last-run-start" detection: after computing `portfolioGain`, find the last null-->non-null transition in the series and use that date as the effective `displayFrom`. Benchmarks are fetched from the same date so they also start at 0% at the same reference point. Short-range views (1Y, YTD) are unaffected because their `fromDate` already falls within the last valid run. For groups with no null gaps (normal case), the last run start is the `chartStartDate` itself - identical to prior behaviour. (`backend/src/routes/groups.ts`)

- **Group chart: reverted weekend-remapping in group extFlow to restore same-day FX-transfer cancellation** - The weekend-remapping added in the previous fix (`f663089`) shifted each portfolio's flows to its own next price date. Because the AUD and USD portfolios have different trading calendars (ASX vs NYSE), the same-date FX transfer (AUD withdrawal + USD deposit recorded on the same day) was remapped to two *different* dates - breaking the natural cancellation that makes the group chart smooth. Removed the per-portfolio weekend remapping from the group performance endpoint and restored the direct `extFlowByDate[date]` lookup (matching the `44c0efb` state). Flows on non-price-date days are silently absent from the priceMap and dropped from extFlow, which is acceptable at the group level because `getCashAt()` still captures their economic effect in `totalValue`. (`backend/src/routes/groups.ts`)

- **Portfolio dashboard showed "No performance data" for portfolios with old active periods** - The portfolio overview page used a hard-coded `range: '1Y'` for its performance chart. For the AUD portfolio, whose only valid TWR data is Aug-Nov 2024 (before the FX withdrawal pushed the adjusted base negative), the 1Y display window (Jun 2025-Jun 2026) contains zero valid data points --> `dispIdx = -1` --> empty response --> "No performance data". Fixed by changing the dashboard default to `range: 'ALL'` so every portfolio's historical active period is visible. (`frontend/src/pages/DashboardPage.tsx`)

- **TWR null-gap prevValue strategy finalised** - After testing three approaches that all produced astronomical values (+1650%, +315,000%) in the AUD portfolio and group chart, reverted to the correct original behaviour: **freeze prevValue in all null-gap branches**. Mutating prevValue during null periods (either to `totalValue` or to `prevValue + extFlow`) causes the first valid day after the gap to see a near-zero `adjustedBase` relative to a large `totalValue`, producing enormous factors. Frozen prevValue correctly measures recovery relative to the last valid portfolio state - which is the GIPS-compliant TWR baseline. The AUD portfolio shows valid data for Aug-Nov 2024 (before the FX overdraft), then a null gap permanently. The group chart shows a step-adjust on the USD deposit day (the net book cost of the mismatched FX transfer timing), then gradual recovery to the correct +22.5%. (`backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`)

- **AUD portfolio "No performance data" + group chart spikes (stale price-history cache)** - `getHistoricalPrices` had the same coverage-check gap as `getBenchmarkPrices` (fixed earlier). When the performance endpoint now requests prices from `earliestTradeDate` (Aug 2024), the Supabase query returns whatever is cached >= fromDate. If the cache was populated by a previous 1Y query it only holds recent data (e.g. Jun 2025+). The function saw `cached.length > 5` and returned the short window, leaving the full pre-history empty. For the AUD portfolio this meant the priceMap had zero entries before the FX-withdrawal date, so every portfolioValues entry had negative totalValue and `chartStartIdx = -1` --> "No performance data". In the group, the AUD portfolio's dateMap was missing all pre-Jun-2025 entries; remapped AUD flows were all dumped on the first AUD price date (Jun 2025), creating phantom multi-thousand-dollar extFlows --> group chart spikes. Fixed by adding the same 7-day coverage check to `getHistoricalPrices`: if the first cached row is more than 7 days after fromDate, the cache is considered stale and a fresh Yahoo Finance fetch is performed. (`backend/src/services/market-data/yahoo.ts`)

- **AUD portfolio chart wild +100%/-100% oscillations and -85% period return** - Root cause: deposits and withdrawals recorded on weekends or public holidays have a `trade_date` that does not exist in the price history map (no market data on those days). `getCashAt(nextTradingDay)` correctly included the weekend flow in the cash balance, but `externalFlowsByDate[nextTradingDay]` was 0 - the denominator (`adjustedBase`) never saw the adjustment. Result: a Saturday deposit of $10k would show as a fake +200% gain on Monday (cash jumped without a denominator change), and a Saturday withdrawal showed as a matching fake crash. Multiple such transactions across the AUD portfolio history created the oscillating chart shape. Fixed in both `reports.ts` and `groups.ts` by remapping every external flow to the **next available price date** on or after its trade date, so the denominator always matches the cash balance. (`backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`)

### Added

- **Group dashboard accessible from sidebar** - Portfolio groups now appear in the left sidebar under a "Groups" section, each linking directly to that group's consolidated dashboard. Previously the only entry point was the tiny "Dashboard" link on the Portfolios page. (`frontend/src/components/layout/Sidebar.tsx`)

- **NASDAQ (and ASX 200) benchmark toggles on Group dashboard** - The group performance chart previously had S&P 500 only with no way to switch. Same toggle-pill UI as the individual Performance page; defaults to NASDAQ on. (`frontend/src/pages/groups/GroupDashboardPage.tsx`)

### Fixed

- **AUD portfolio showed "No performance data available" after date-range fix** - The individual portfolio performance endpoint was using `MAX(fromDate, earliestTrade)` for the historical price fetch start. With 1Y range (fromDate = May 2025) and AUD trading starting Aug 2024, this took May 2025 - so allDates started May 2025 where AUD netDep is permanently negative (FX withdrawals exceeded deposits). `chartStartIdx` returned -1 --> empty chart. Fixed: price history is now always fetched from `earliestTradeDate` (the portfolio's very first investment trade) so the TWR chain always finds its starting point. The result is then filtered and re-normalised to the user's selected display window (sub-period TWR: first displayed date = 0%). (`backend/src/routes/reports.ts`)

- **Group chart benchmark lines invisible (NASDAQ / S&P 500 not drawing)** - Two root causes: (1) The benchmark Supabase cache stores data from previous 1Y queries (May 2025 onward), but `getBenchmarkPrices` returned cached rows even when the requested `fromDate` was much earlier (e.g. Aug 2024). The cache rows started months after `fromDate`, so `benchMap` forward-fill had no values for the portfolio's date range --> all null --> lines absent. Fixed by checking that the first cached row is within 7 days of `fromDate`; if not, the cache is stale and a fresh Yahoo fetch is performed. (2) Group benchmark fetches now happen AFTER the TWR computation, using `[displayFrom, toDate]` (the actual visible window) rather than the raw user `fromDate` - avoiding 26-year fetches for 'ALL' range. (`backend/src/services/market-data/yahoo.ts`, `backend/src/routes/groups.ts`)

- **Date range selector ignored by performance endpoints - always showing ALL data** - The frontend computes the actual start/end dates from the selected range and sends them as `start_date` / `end_date` query params (via `dateRangeToParams`). Both `reports.ts` and `groups.ts` were reading `range` / `from` / `to` - names that never matched - so they always defaulted to `range = 'ALL'` (2000-01-01 to today). This caused: (1) 26 years of historical price data fetched on every request; (2) benchmark data cached for 1Y but queried for 26Y --> cache miss --> Yahoo Finance fetch for 26Y --> timeout --> empty array --> benchmark lines invisible; (3) custom date ranges completely ignored. Fixed by reading `start_date` / `end_date` directly in both endpoints. (`backend/src/routes/reports.ts`, `backend/src/routes/groups.ts`)

- **Group performance chart showed +4500% spikes** - chart used only holdings market value (no cash) as the group value base. The first stock purchase in Aug 2024 was a small amount (the base), and when large USD deposits arrived in Nov 2024 the group value jumped enormously relative to that base, producing astronomical % readings. Replaced the simple indexed approach with a proper **Time-Weighted Return (TWR)** chain identical to the individual portfolio implementation: each portfolio's daily value is holdings + cash (converted to base_currency); deposits/withdrawals across all portfolios are treated as external flows; FX transfers cancel out (AUD withdrawal + USD deposit = zero net group flow). The TWR chain starts from the first date where group `netDep > 0 AND totalValue > 0`, and pushes `null` gaps when the adjusted base is non-positive. (`backend/src/routes/groups.ts`)

- **Group benchmark lines (NASDAQ / S&P 500) not appearing** - the S&P 500 and NASDAQ use US market trading days, while the AUD sub-portfolio uses ASX trading days. When portfolio dates fell on ASX days that were not US market days, `benchMap[date]` was `undefined` --> `null` --> the chart line broke. Fixed by forward-filling benchmark values across all portfolio dates: the last available US market price is carried forward to any subsequent ASX-only date. (`backend/src/routes/groups.ts`)

- **Group performance chart showed data from year 2000 with a flat line** - Historical price fetches used `fromDate = 2000-01-01` for the ALL range; stocks like UA have Yahoo Finance data going back to the early 2000s, so `priceMap` contained thousands of pre-portfolio dates all with `value = 0`. The chart started from the first date (year 2000) and divided by zero, producing either a flat 100-indexed line or no meaningful data. Fixed by skipping leading dates where combined portfolio value = 0 and starting the chart from the first date the group had any holdings. (`backend/src/routes/groups.ts`)

- **Group performance chart used 100-indexed scale instead of 0-based % gain** - Backend was returning values like 100, 95, 110 (Normalised to 100 style); the shared `PerformanceChart` component expects 0-based values like 0, -5, +10. This caused the Y-axis to show "+100%" at the start and the tooltip to show nonsensical values. Changed to `(value / baseValue - 1) x 100` (same convention as individual portfolio TWR). Benchmarks also aligned to `chartStartDate` with the same 0-based formula. (`backend/src/routes/groups.ts`)

- **Group YTD return always showed A$0.00** - The group summary was valuing both the current portfolio AND the YTD-start portfolio using the same `currentPrices`, so their difference only captured changes in position composition (new buys/sells) not price movement. Fixed by fetching actual historical prices for the first trading day of the current year and using those to value the Jan 1 portfolio, matching the approach used by the individual portfolio summary endpoint. (`backend/src/routes/groups.ts`)

- **Performance chart tooltip invisible in dark mode** - Recharts tooltip rendered with no background/text colour, so the date and values were illegible on dark backgrounds. ECharts tooltip HTML also lacked explicit colour styling. Both now read CSS custom properties (`--c-canvas`, `--c-ink`, `--c-border`) and apply them explicitly so the tooltip is always readable in both light and dark themes. (`frontend/src/components/charts/PerformanceChart.tsx`)

- **TWR null-gap chain corrupted by prevValue advancing during gap periods** - when `totalValue <= 0` (e.g. large IBTC buy exceeded available cash on 2024-11-08), the code pushed `null` (gap) but still set `prevValue = totalValue` (negative). On the next valid day, `adjustedBase = prevValue_negative + extFlow` computed a severely distorted factor, causing the chart to show a flat line at -98% for months after the gap. Fixed: `prevValue` is now only updated inside the `if (adjustedBase > 0 && totalValue > 0)` branch, so the TWR chain resumes from the last valid portfolio value after any gap. (`backend/src/routes/reports.ts`)

- **TWR implementation produced inverted chart (portfolio at -56% despite +58% overall gain)** - TWR formula `value_t / adjustedBase` is mathematically inverted when either value is <= 0: negative/negative gives a "positive" factor even when portfolio worsened; positive/negative explodes the chain. The original code started the chain from Aug 2024 with USD portfolio value ~ -$3 (small stock positions funded before any deposits), making every subsequent factor inverted. Fixed by: (1) finding the first chart date where BOTH `net_deposited > 0` AND `totalValue > 0` - this skips pre-deposit periods entirely; (2) when `adjustedBase <= 0` or `totalValue <= 0` during the chart (e.g. large FX withdrawal depletes AUD portfolio), push `null` (chart gap) instead of an undefined value. `PerformancePoint.portfolio_value` is now `number | null` to support gaps. (`backend/src/routes/reports.ts`, `frontend/src/types/index.ts`, `frontend/src/pages/reports/PerformancePage.tsx`)

- **Performance chart showed large spikes (e.g. -149% in one day) due to P&L formula sensitivity** - the simple `(total_value - net_deposited) / net_deposited` formula creates extreme swings when `net_deposited` is small relative to position sizes (e.g. AUD swing trades of A$5k against A$3k net deposits). Also, depositing cash without investing would artificially stabilise the %, making the metric "gameable". Replaced with **Time-Weighted Return (TWR)**: chains daily returns `value_t / (value_{t-1} + external_flows_on_t)` so that deposits, withdrawals, and Transfer-In events (broker share transfers at $0 cost) have zero effect on the performance line. TWR is the industry standard (GIPS-compliant). (`backend/src/routes/reports.ts`)

- **Performance chart showed +373,000% / +599,900% (astronomical gain)** - root cause: the chart was normalising `portfolio_total_value` (holdings + cash) against an early-period base that was near-zero (small stock positions funded by negative cash before any deposits arrived). Any later value divided by ~$0 produces infinite %. Switched the chart to a true **P&L gain % baseline**: `(total_value - net_deposited) / net_deposited x 100` - the same formula as the "Overall Gain %" stat card, so the chart end-point always matches the dashboard number. Dates before the first deposit (where `net_deposited <= 0`) are skipped entirely. Benchmarks now use the same 0%-baseline (`(price / start_price - 1) x 100`) so all series are directly comparable. (`backend/src/routes/reports.ts`, `frontend/src/components/charts/PerformanceChart.tsx`, `frontend/src/pages/reports/PerformancePage.tsx`)

## [v0.4.0] - 2026-05-31

### Fixed

- **FX transfers not tracked; USD portfolio showed negative cash** - `parseCashSection` previously ignored `Currency Exchange` entries so AUD<-->USD transfers were invisible to the cash position calculation. The parser now captures these entries as `deposit` (positive amount, funds arriving) or `withdrawal` (negative amount, funds leaving). The multi-line FX comment (containing direction and rate, e.g. `AUD --> USD, rate 0.621`) is collected via look-ahead. Both sides of each FX transfer are in the same PDF; the existing currency filter routes each side to the correct portfolio on import automatically - no manual deposit trades needed. Re-importing Dec-2024 through Jun-2025 statements will fully account for all AUD<-->USD funding. (`backend/src/services/pdf-parser/moomoo.ts`)

- **Frontend build failure - unused CardHeader import** - Removed `CardHeader` from the `DashboardPage.tsx` import after it was no longer used in the Performance card redesign. (`frontend/src/pages/DashboardPage.tsx`)

- **Dashboard performance chart appeared flat** - Benchmarks (S&P 500, NASDAQ) were normalised to 100 at their own start date (2000-01-01) while the portfolio was normalised from its first trade (2024). S&P 500 was already at ~380 when the portfolio started, making the portfolio line look completely flat. Fixed by clamping the benchmark fetch date to the portfolio's earliest investment trade date so all series start together. (`backend/src/routes/reports.ts`)

- **YTD return always showed $0** - When no trades exist in the current calendar year, both the current-value and YTD-start-value used identical `currentPrices`, giving a difference of $0. Fixed by fetching actual historical prices for the first trading week of the current year and using those to value the Jan 1 portfolio position. (`backend/src/routes/reports.ts`)

- **Overall Gain % and YTD Return % showed misleading "+0.00%"** - when `net_deposited <= 0` (e.g. AUD portfolio where FX withdrawals exceed deposits) or YTD start value <= 0, percentage calculations produce meaningless results. Both endpoints now return `null` instead of `0`, and the frontend renders `-` for null trends. (`backend/src/routes/reports.ts`, `frontend/src/pages/DashboardPage.tsx`)

- **YTD Return label had no period context** - renamed from "YTD Return" to "YTD Return (2026)" (dynamic current year) so it is immediately clear the metric covers the calendar year, not the Australian financial year. (`frontend/src/pages/DashboardPage.tsx`)

- **Performance chart showed astronomical % (e.g. +565,948%) for portfolios with pre-deposit trades** - When stock buys occur before any cash deposits are recorded (e.g. Oct 2024 USD trades funded by a pre-existing balance), cash runs deeply negative and total portfolio value ~ $0 on day 1. Dividing later values by near-zero gives astronomical normalised percentages. Fixed by skipping to the first day where total portfolio value > $1 (`chartStart`) and normalising all series (portfolio + all benchmarks) from that same date, so the 100-baseline is always anchored to a real, stable starting point. (`backend/src/routes/reports.ts`)

- **Performance chart y-axis showed dollar amounts instead of % return** - The chart data is normalised to an index (100 = portfolio start value) so the y-axis should show percentage return (e.g. `+50%`), not currency amounts (e.g. `$600K`). Fixed by replacing `formatCurrency` with a percentage formatter (`fmtReturn`, `fmtReturnAxis`) in both the Recharts and ECharts chart implementations. Tooltips also now show `+50.1%` rather than `$50.10`. (`frontend/src/components/charts/PerformanceChart.tsx`)

- **Performance chart spiky for swing-trading portfolios** - Daily portfolio value only included invested holdings, not cash. When a position was sold, the holding vanished from the chart and cash dropped to $0, creating dramatic spikes. Fixed by pre-computing a running cash balance from the trade history (no extra DB queries) and adding it to the daily invested value so the total portfolio value stays smooth when positions are opened or closed. (`backend/src/routes/reports.ts`)

- **PerformancePage stats showed meaningless dollar amounts** - The stat cards were calling `formatCurrency` on indexed values (where `150` means `+50%` return, not `$150`). Changed "Period Return" and "Peak Value" cards to format as `%`. Added a fourth card showing the selected benchmark's return for the same period. (`frontend/src/pages/reports/PerformancePage.tsx`)

### Added

- **Interactive benchmark toggles on Dashboard** - Performance chart now has clickable S&P 500 / NASDAQ / ASX 200 toggle buttons instead of hardcoded props. NASDAQ is enabled by default. Each button animates to show the benchmark colour when active. (`frontend/src/pages/DashboardPage.tsx`)

- **Parser missed trades when security name wraps to its own line** - Some PDF pages break between the direction line and the symbol/exchange line, pushing the security name onto a standalone line with no tabs. The parser previously misread the security name as the symbol/exchange line, skipping the entire trade (e.g. FANG buy on 2025-04-22 was silently dropped). Fixed by detecting a standalone name-only line and consuming it before reading the symbol/exchange line. (`backend/src/services/pdf-parser/moomoo.ts`)

- **Parser missed trades with space-merged symbol+exchange** - Some tickers (e.g. `IONQ`) render their Line 2 as `IONQ US\tUSD\tDATE` instead of the normal `IONQ\tUS\tUSD\tDATE`. The missing tab collapsed symbol and exchange into one token (3 tokens instead of 4), causing the trade to be silently dropped. Fixed by detecting the 3-token case and splitting on `lastIndexOf(' ')` to recover symbol and exchange. Normal 4-token trades are unaffected. (`backend/src/services/pdf-parser/moomoo.ts`)

## [v0.3.9] - 2026-05-31

### Fixed

- **Statistics page blank screen** - Three root causes: (1) `PortfolioStatistics` type had `max_drawdown_monthly` but the backend returns `max_drawdown`, causing `undefined.toFixed()` to crash; (2) deposit/withdrawal trades were feeding a synthetic `CASH` security into the Yahoo Finance historical-price lookup; (3) no React error boundary meant a single page crash unmounted the entire app including the sidebar. Fixed field name, added `?? 0` guards on all `.toFixed()` calls, filtered deposit/withdrawal from the statistics symbol list, and added `PageErrorBoundary` in `AppLayout` so future page errors show an inline message with a Try Again button. (`frontend/src/types/index.ts`, `frontend/src/pages/reports/StatisticsPage.tsx`, `backend/src/routes/reports.ts`, `frontend/src/components/layout/AppLayout.tsx`)

### Added

- **Import preview: zero-price dedup + Import Another File button** - Zero-price parsed trades (e.g. SI IN transfers) now dedup on date+symbol+type+quantity only, so manually price-corrected transfers aren't re-surfaced on re-import. Added "Import Another File" button to the 0-trade result state. (`backend/src/routes/trades.ts`, `frontend/src/pages/ImportPage.tsx`)

- **Import preview dedup at parse time** - Preview no longer shows already-imported trades. The parse endpoint now checks existing portfolio trades before returning results, so "6 trades found" means 6 genuinely new trades, not "6 including duplicates". A warning banner counts how many were skipped. Zero-trade result shows a context-aware message. (`backend/src/routes/trades.ts`, `frontend/src/pages/ImportPage.tsx`)

- **Cash position & deposit tracking** - PDF parser now captures `Cash In Out` entries as `deposit`/`withdrawal` trade types. `calculateCashPosition()` computes running cash balance from all trades. Holdings API injects a synthetic CASH row so cash appears in the Holdings table and future pie charts. Portfolio summary now includes `cash_balance`, `total_deposited`, `total_withdrawn`, `net_deposited`, `overall_gain`, `overall_gain_pct`. Dashboard shows "Overall Gain" (market value + cash vs total deposited) and "Invested Return" (unrealised gain on securities). New trade types `deposit` and `withdrawal` added throughout (DB migration 008, backend schema, frontend types, TradeForm, filter dropdown). (`supabase-central/migrations/008_cash_trades.sql`, `backend/src/services/calculations/holdings.ts`, `backend/src/services/pdf-parser/moomoo.ts`, `backend/src/routes/reports.ts`, `frontend/src/pages/DashboardPage.tsx`)

## [v0.3.8] - 2026-05-30

### Added

- **ASX .XA fallback for Yahoo Finance** - Some ASX-listed securities trade on Cboe/Chi-X Australia and use `.XA` suffix on Yahoo Finance instead of `.AX` (e.g. `IBTC.XA`). `getCurrentPrice` and `getHistoricalPrices` now try `.AX` first, then fall back to `.XA` automatically. (`backend/src/services/market-data/yahoo.ts`)

- **Holdings show - instead of -100% when price data unavailable** - When Yahoo Finance has no data for a security (e.g. newly-listed ETFs like IBTC.AX), holdings now show `-` for Current Price, Market Value, Unrealized Gain, and Gain % rather than misleading $0.00 / -100%. Total row excludes unpriced holdings from the gain calculation. (`backend/src/services/calculations/holdings.ts`, `backend/src/types/index.ts`, `backend/src/routes/reports.ts`, `frontend/src/pages/HoldingsPage.tsx`)

- **Edit & delete trade routes fixed** - PUT and DELETE were registered as `/trade/:id` but the frontend called `/:portfolioId/trades/:id`. Both backend routes now use the consistent `/:portfolioId/trades/:id` pattern matching GET/POST. (`backend/src/routes/trades.ts`)
- **Edit trade** - Trades page now has a pencil icon per row that opens the trade form pre-populated with existing values. Supports editing any field including price (useful for correcting broker transfer-in cost bases). (`frontend/src/pages/TradesPage.tsx`, `frontend/src/components/forms/TradeForm.tsx`, `frontend/src/hooks/usePortfolio.ts`)

### Fixed

- **Holdings Total row shows A$NaN for Unrealized Gain** - `calculateHoldings()` returns `cost_base` but the frontend `Holding` type and `HoldingsPage.tsx` expected `total_cost`. Since `total_cost` was `undefined`, the reduce sum became `NaN`. Backend now maps `cost_base --> total_cost` in the API response; frontend also adds `?? 0` null guard as defence. (`backend/src/routes/reports.ts`, `frontend/src/pages/HoldingsPage.tsx`)

- **Holdings showing $0.00 price / -100% gain for ASX stocks** - Yahoo Finance requires an `.AX` suffix for ASX-listed tickers (`FANG` --> `FANG.AX`). Without it, price lookups return nothing (or the wrong US stock). Added `toYahooTicker(symbol, exchange)` helper; all current-price and historical-price calls now pass the exchange so the correct Yahoo ticker is constructed. (`backend/src/services/market-data/yahoo.ts`, `reports.ts`, `groups.ts`)
- **yahoo-finance2 v3 API break** - Package updated from v2 (singleton default export) to v3 (class-based, requires `new YahooFinance()`). Fixed the import to instantiate the class. (`backend/src/services/market-data/yahoo.ts`)

- **PDF trade parsing broken by pdf-parse v2** - `parseTradesSection` was written for pdf-parse v1's newline-per-field output. v2 renders PDF table cells tab-separated on the same line. Rewrote the function for the new 3-line-per-trade format (`Direction<TAB>Name` / `Symbol<TAB>Exchange<TAB>Currency<TAB>Date` / `Time<TAB>Price<TAB>Qty<TAB>Amount`). Also handles grouped trades sharing one subtotal and page-break lines between a trade and its subtotal. (`backend/src/services/pdf-parser/moomoo.ts`)

### Added

- **Gift Share & broker transfer-in import** - The PDF parser now captures all inbound movements from the `Movement - Securities` section, not just "Gift Share" promotions. Any `In` direction entry with a positive quantity is imported as `trade_type='buy'` at `price=0`. Gift Shares get `notes='Gift Share from Moomoo'`; broker transfers (e.g. `SI IN`) get `notes='Transfer In (SI IN) - update cost base'` as a reminder to set the correct cost base. Multiple entries for the same symbol on the same date are aggregated. (`backend/src/services/pdf-parser/moomoo.ts`)

### Fixed

- **XLSX exchange mapping** - The XLSX annual summary parser was mapping US market --> `"NYSE"` and HK market --> `"HKEX"`, which diverged from the PDF parser (which uses `"US"` and `"HK"` respectively). Both parsers now use the same codes, preventing duplicate security records when the same stock is imported from both file types. (`backend/src/services/pdf-parser/moomoo-xlsx.ts`)

## [v0.3.7] - 2026-05-30

### Added

- **Per-portfolio currency filter on import** - When parsing a Moomoo PDF or XLSX that contains both AUD and USD trades, the backend now filters to only trades matching the portfolio's base currency. Filtered-out trades appear as a yellow warning banner with instructions to import the same file to the other portfolio. (`backend/src/routes/trades.ts`)

## [v0.3.6] - 2026-05-30

### Added

- **XLSX import support** - The import page now accepts Moomoo AU annual financial-year summary `.xlsx` files in addition to monthly PDFs. The new parser reads three sheets: `Transaction Overview` (buy/sell), `Estimated Dividend Overview` (dividends), and `Interest Overview` (interest), normalising Moomoo's date format and column typo (`Bokerage` --> brokerage). (`backend/src/services/pdf-parser/moomoo-xlsx.ts`)

### Fixed

- **Import response shape** - `POST /api/portfolios/:id/import/parse` was returning `{ trades, count }` but the frontend `ImportPreview` type expects `{ filename, parsed_count, trades, errors }`. The backend now returns the correct shape, fixing undefined `parsed_count` and `errors` in the preview. (`backend/src/routes/trades.ts`)
- **Trade deduplication on confirm** - `POST /api/portfolios/:id/import/confirm` now skips trades that already exist (keyed on `trade_date + security_id + trade_type + quantity + price`), preventing double-import when a monthly PDF and an overlapping annual XLSX cover the same trades.
- **Import 0-trade UX** - Uploading a file with no importable trades (e.g. account-opening month with only cash deposits) now shows a clear explanatory banner instead of a broken Confirm button. (`frontend/src/pages/ImportPage.tsx`)
- **pdf-parse v2 compatibility** - `pdf-parse` package updated from v1 (bare function export) to v2 (class-based `PDFParse`). Fixed `pdfParse is not a function` runtime crash that was breaking all PDF imports. (`backend/src/services/pdf-parser/moomoo.ts`)

## [v0.3.5] - 2026-05-30

### Added

- **Group-level consolidated reports (Step 3)** - Each portfolio group now has a full reporting suite that aggregates data across all member portfolios and converts non-base currencies at current forex rates.

  - **DB migration `007_group_base_currency.sql`** - Adds `base_currency` (3-char, default `AUD`) to `folio.portfolio_groups`. All group-level reports are expressed in this currency.
  - **`GET /api/groups/:id/summary`** - Consolidated NAV, total return, YTD return, and a per-portfolio breakdown with FX rates applied. (`backend/src/routes/groups.ts`)
  - **`GET /api/groups/:id/performance`** - Consolidated daily performance time series, normalised to 100, with S&P 500 / ASX 200 / NASDAQ benchmarks. Each portfolio's values are converted to the group's base currency at the current forex rate; a carry-forward approach fills dates where one portfolio has no price data. (`backend/src/routes/groups.ts`)
  - **`GET /api/groups/:id/capital-gains`** - All CGT disposal lots from every portfolio in the group, combined into a single list labelled with their source portfolio. Cost base and proceeds use the trade-date exchange rate already stored on each trade. (`backend/src/routes/groups.ts`)
  - **`GET /api/groups/:id/tax`** - Consolidated tax report (dividends, interest, short/long-term CGT, 50% CGT discount) across all portfolios, expressed in base currency. Includes a per-portfolio breakdown. (`backend/src/routes/groups.ts`)
  - **`GroupForm` base currency selector** - Group create/edit modal now includes a base currency dropdown (defaults to AUD). (`frontend/src/components/forms/GroupForm.tsx`)
  - **`useGroupReports` hooks** - `useGroupSummary`, `useGroupPerformance`, `useGroupCapitalGains`, `useGroupTax`. (`frontend/src/hooks/useGroupReports.ts`)
  - **Group Dashboard** (`/groups/:id`) - Consolidated stat cards, performance chart with date range picker, and portfolio breakdown table with FX rates and per-portfolio contributions. (`frontend/src/pages/groups/GroupDashboardPage.tsx`)
  - **Group Capital Gains** (`/groups/:id/capital-gains`) - Combined CGT table with portfolio labels, summary stat cards, FY type/year selector. (`frontend/src/pages/groups/GroupCapitalGainsPage.tsx`)
  - **Group Tax Report** (`/groups/:id/tax`) - Consolidated tax waterfall plus per-portfolio breakdown cards. FY type/year selector. (`frontend/src/pages/groups/GroupTaxPage.tsx`)
  - **PortfoliosPage group header** - Each group section now has a "Dashboard" quick-link that navigates to `/groups/:id`. (`frontend/src/pages/PortfoliosPage.tsx`)

## [v0.3.4] - 2026-05-30

### Added

- **Portfolio Groups** - Users can create named groups (e.g. "Moomoo") and bundle multiple portfolios into them (e.g. "Moomoo AUD" + "Moomoo US"). Groups enable consolidated performance and tax reporting across related accounts.

  - **DB migration `006_folio_groups.sql`** - New `folio.portfolio_groups` table; nullable `group_id` FK on `folio.portfolios` (ON DELETE SET NULL so deleting a group un-groups its portfolios without touching trade data); full RLS.
  - **`GET/POST/PATCH/DELETE /api/groups`** - Full group CRUD; `GET` nests the group's portfolios in the response. (`backend/src/routes/groups.ts`)
  - **Portfolio PATCH route** - `PATCH /api/portfolios/:id` added (frontend uses PATCH; only PUT existed before). `group_id` added to portfolio schema. (`backend/src/routes/portfolios.ts`)
  - **`useGroups` hook** - `useGroups`, `useCreateGroup`, `useUpdateGroup`, `useDeleteGroup`, `useAssignPortfolioToGroup`. (`frontend/src/hooks/useGroups.ts`)
  - **`GroupForm` modal** - Create / edit a group (name + description). (`frontend/src/components/forms/GroupForm.tsx`)
  - **`PortfolioForm` group selector** - Optional "Group" select field appears when the user has at least one group. (`frontend/src/components/forms/PortfolioForm.tsx`)
  - **`PortfolioSelector` grouped dropdown** - Topnav portfolio picker now shows section headers per group and an "Ungrouped" section below. Flat view when no groups exist. (`frontend/src/components/layout/PortfolioSelector.tsx`)
  - **`PortfoliosPage` grouped layout** - Groups render as labelled sections with Edit/Delete buttons; portfolios appear as cards inside. Ungrouped portfolios shown at the bottom. "New Group" button in header. (`frontend/src/pages/PortfoliosPage.tsx`)

## [v0.3.3] - 2026-05-30

### Changed

- **Dark mode is now the default** - First-time visitors (no saved preference) get dark mode instead of light. The no-flicker inline script in `index.html` and `useTheme` hook both treat a missing `folio-theme` localStorage key as `dark`. Returning users who explicitly chose light are unaffected. (`frontend/index.html`, `frontend/src/hooks/useTheme.ts`)

## [v0.3.2] - 2026-05-30

### Added

- **Forex rate lookup** - `GET /api/forex?from=USD&to=AUD&date=YYYY-MM-DD` endpoint returns the historical exchange rate for any currency pair using Yahoo Finance. Searches a +/-5-day window so weekends and market-close days are handled. Falls back to the inverse pair (`USDAUD=X` --> `AUDUSD=X` inverted) if the direct symbol is unavailable. (`backend/src/routes/forex.ts`, `backend/src/services/market-data/yahoo.ts`)

- **TradeForm forex section** - When a trade's currency differs from the portfolio's base currency, the Add Trade form now shows an FX Conversion panel. The exchange rate is auto-fetched for the selected trade date and pre-filled. Users can override it manually. The AUD-equivalent amount is shown live alongside a note that it is used for the CGT cost base (ATO requirement). (`frontend/src/components/forms/TradeForm.tsx`, `frontend/src/hooks/useForex.ts`)

- **PDF import forex enrichment** - The `/import/parse` (and legacy `/import`) endpoint now auto-fetches historical forex rates for each foreign-currency trade in the PDF. The preview table shows an FX Rate column when the statement contains multi-currency trades. (`backend/src/routes/trades.ts`, `frontend/src/pages/ImportPage.tsx`)

### Fixed

- **Blank page after portfolio creation / on dashboard load** - `useHoldings` returned the full `{ holdings, summary }` response object instead of the array. Both `DashboardPage` and `HoldingsPage` called `.filter()` / `.reduce()` on it immediately, throwing `r.filter is not a function` and crashing the render tree. Fixed by extracting `data.holdings` in the hook. (`frontend/src/hooks/usePortfolio.ts`)

- **Dashboard recent-trades columns showing stale field names** - `DashboardPage` still referenced pre-refactor Trade fields (`direction`, `symbol`, `amount`). Updated to `trade_type`, `security?.symbol`, and computed total (`price x quantity + brokerage`). (`frontend/src/pages/DashboardPage.tsx`)

- **CGT calculation ignoring exchange rates** - `calculateCapitalGains` and `calculateHoldings` now apply `exchange_rate` to compute AUD-equivalent cost bases (buy side) and proceeds (sell side), matching ATO requirements: cost base uses the exchange rate at the time of purchase; proceeds use the rate at the time of sale. (`backend/src/services/calculations/holdings.ts`)

- **Import parse URL mismatch** - Frontend called `/import/parse` but the backend only had `/import`. Added `/import/parse` as the canonical route with `/import` as a legacy alias. (`backend/src/routes/trades.ts`)

- **`useTrades` returning paginated object instead of array** - Backend wraps trades in `{ data, total, page, limit }` but the hook returned the whole object. Fixed to extract `data.data`. (`frontend/src/hooks/usePortfolio.ts`)

- **Frontend Trade type misaligned with backend schema** - Frontend had a divergent Trade interface (with `direction`, `amount`, `fees`, old `TradeType` enum). Aligned to the exact backend schema (`trade_type: BackendTradeType`, `brokerage`, `gst`, `exchange_rate`, joined `security` object). Updated TradesPage columns accordingly. (`frontend/src/types/index.ts`, `frontend/src/pages/TradesPage.tsx`)

- **ParsedTrade type misaligned with backend parser output** - Updated to match the actual Moomoo parser output (`trade_type` as backend enum, `brokerage`, `gst`, `exchange_rate`). (`frontend/src/types/index.ts`)

## [0.3.1] - 2026-05-30

### Added

- **Stripe-inspired design system** - Full design overhaul replacing the Apple-inspired palette. All 44 frontend files migrated from hardcoded Apple hex values (`#0066cc`, `#1d1d1f`, `#f5f5f7`) to semantic CSS custom properties (`--c-primary`, `--c-ink`, `--c-canvas-soft`). New Stripe color tokens: indigo primary (`#533afd`), deep navy ink (`#0d253d`), cloud-white canvas (`#f6f9fc`).

- **Dark / light mode toggle** - `useTheme` hook (`frontend/src/hooks/useTheme.ts`) backed by `localStorage` key `folio-theme`. Preference persists across sessions. An inline `<script>` in `index.html` applies the saved theme before first paint - no flash of wrong theme. Toggle button (Sun/Moon icon) lives in the top-right of the topnav.

- **Plus Jakarta Sans font** - Replaced `system-ui / SF Pro` with `Plus Jakarta Sans` (body, headings) + `JetBrains Mono` (monospace/numeric cells), loaded via Google Fonts. Matches the moat-finder app.

- **`frontend/src/lib/colors.ts`** - Typed `C.*` token constants exposing all `var(--c-*)` CSS properties for use in inline styles and ECharts/Recharts theme configs. Includes `gainColor(value)` helper.

- **`frontend/src/hooks/useTheme.ts`** - `{ dark, toggle }` hook. Sets `data-theme="dark"` on `<html>`; all design tokens switch automatically via CSS custom property overrides in `[data-theme="dark"]`.

### Changed

- **Topnav** - Black bar replaced with white/dark-aware header with Stripe-style hairline border. Sun/Moon toggle added. All hardcoded colors replaced with CSS var tokens.
- **All UI primitives** (Button, Card, Badge, Input, Select, Modal, Table, StatCard, Toast, DateRangePicker, LoadingSpinner) - Stripe color palette; dark mode aware.
- **All pages and charts** - Stripe palette; chart series colors updated to Stripe green/red/amber/indigo.

## [0.3.0] - 2026-05-30

### Fixed

- **Google OAuth login stuck on "Authenticating..." forever** - Root cause was a circular deadlock introduced by Supabase JS v2's newer `_notifyAllSubscribers` awaiting subscriber callbacks. The Axios request interceptor called `supabase.auth.getSession()`, which awaits `initializePromise`, which awaits the `onAuthStateChange` callback, which awaited `fetchProfile()`, which awaited `api.post()`, which hit the interceptor again - infinite loop. Fixed by replacing the async `getSession()` interceptor with a synchronous token store (`setAuthToken()`/`_authToken`) updated directly in the `onAuthStateChange` callback before any async work. (`frontend/src/lib/api.ts`, `frontend/src/contexts/AuthContext.tsx`)

- **Profile bootstrap never completing (profiles table permanently empty)** - The Railway-->Supabase auth API call (`getUser()`) was not slow by itself; it was blocked by the deadlock above, causing 30-second axios timeouts before any DB work could begin. The profiles table was always empty because the INSERT code was never reached. Fixed by resolving the deadlock. (`backend/src/routes/auth.ts`)

- **Profile role/status overwritten on every re-login** - `POST /api/auth/profile` used `upsert()` with all fields including `role` and `status`, resetting the admin profile to `role=standard, status=pending` on each sign-in after the first. Fixed: existing profiles now only update metadata (`email`, `full_name`, `avatar_url`); role and status are preserved. (`backend/src/routes/auth.ts`)

- **Content Security Policy blocking Supabase JS and Cloudflare Bot Management** - Added `frontend/public/_headers` to override stale Cloudflare-cached CSP. Added `'unsafe-eval'` (Supabase JS requirement) and `'unsafe-inline'` (Cloudflare Bot Management inline script injection) to `script-src`. Added `Cross-Origin-Opener-Policy: same-origin-allow-popups` for Google OAuth.

- **Duplicate CSP headers from Cloudflare dashboard rule** - Two simultaneous `Content-Security-Policy` headers caused browsers to enforce the intersection (most restrictive), blocking `'unsafe-eval'` even when the `_headers` file allowed it. Resolved by updating the Cloudflare rule to match `_headers`.

- **`detectSessionInUrl: false` forcing implicit OAuth flow** - Setting caused Supabase to skip PKCE and deliver `#access_token=` in URL hash instead of `?code=` query param. Removed; library now handles PKCE automatically. (`frontend/src/lib/supabase.ts`)

- **Double `fetchProfile()` calls on initial load** - `getSession()` + `onAuthStateChange` both firing on subscribe caused concurrent profile requests. Removed the redundant `getSession()` call; added `fetchingRef` guard. (`frontend/src/contexts/AuthContext.tsx`)

- **401 auto-signout loop on profile endpoint** - Response interceptor was signing out the user on any 401, including transient errors on `POST /api/auth/profile`. Excluded `/auth/profile` from the auto-signout path. (`frontend/src/lib/api.ts`)

### Performance

- **Local JWT verification for HS256 tokens** - Backend now attempts local HMAC-SHA256 verification before falling back to the Supabase `getUser()` network call. Detects ES256 tokens (migrated projects) and routes them to the network fallback automatically. Supabase displays the JWT secret as base64url; key is decoded before use. (`backend/src/lib/verifyJwt.ts`)

- **Eliminated Railway-->Supabase latency bottleneck** - Once the frontend deadlock was fixed, profiling confirmed the `getUser()` network call from Railway is fast (<500ms). The 30-second hangs were entirely caused by the client-side deadlock, not network latency.

### Added

- `backend/src/lib/verifyJwt.ts` - In-process HS256/ES256-aware JWT verifier using Node's built-in `crypto` module. No external JWT library needed.
- `backend/src/app.ts` - `/health/db` endpoint measuring Railway-->Supabase PostgREST latency (23ms); `/health/jwt` endpoint confirming `SUPABASE_JWT_SECRET` is loaded.
- `backend/package.json` - Added `typecheck` script (`tsc --noEmit`).
- `SUPABASE_JWT_SECRET` Railway environment variable - Required for local JWT verification fast path.

---

## [0.2.1] - 2026-05-29

### Fixed

- **Cloudflare deployment serving "Hello World" / redirect loop** - `frontend/wrangler.toml` used the deprecated `[site]` format (Wrangler v3+ deploys a stub worker with this config). Migrated to `[assets]` format with `not_found_handling = "single-page-application"` for React Router deep-links. Removed `public/_redirects` (`/* /index.html 200`) - that rule is Cloudflare Pages syntax and causes error 100324 (infinite redirect loop) in Workers Assets.

- **Google OAuth sign-in returning to login without a session** - The `/auth/callback` route was wired to `<Navigate to="/" replace />`, which immediately navigated away and discarded the `?code=` PKCE parameter before Supabase could exchange it for a session. Added `AuthCallbackPage.tsx` that calls `supabase.auth.exchangeCodeForSession(code)` before navigating, completing the Supabase v2 PKCE flow correctly.

---

## [0.2.0] - 2026-05-29

### Added

**Infrastructure**

- `supabase-central/migrations/001_schemas.sql` - shared schema bootstrap for coredb; creates `folio`, `signal`, `moat` schemas with grants (idempotent, `CREATE SCHEMA IF NOT EXISTS`)
- `supabase-central/migrations/002_folio.sql` - full `folio` schema DDL: tables, triggers, `folio.is_admin()` JWT-based function, RLS policies, explicit grants (replaces standalone `supabase/migrations/001_initial.sql`)
- `backend/railway.json` - Railway build/start/healthcheck config; build command `npm install --include=dev && npm run build` ensures `tsc` is available despite `NODE_ENV=production`
- `backend/.nvmrc` - pins Node.js to 22 LTS; Nixpacks reads this to stop defaulting to Node 18

**Security**

- `folio.is_admin()` reads JWT `app_metadata.role` claim instead of querying `folio.profiles` directly - prevents PostgreSQL error 42P17 (RLS infinite recursion)
- Backend `POST /api/auth/profile` now calls `supabase.auth.admin.updateUserById` when creating the first admin user, embedding `{ role: 'admin' }` in `raw_app_meta_data` so `folio.is_admin()` works from the next sign-in

### Fixed

- **Railway WebSocket crash** - `@supabase/supabase-js` requires Node.js 20+ for native WebSocket; Railway defaulted to Node 18, causing `Error: Node.js 18 detected without native WebSocket support` at startup. Fixed by `.nvmrc` --> `22`
- **Railway build failure** - `tsc: not found` during Railway build because TypeScript is a `devDependency` and Railway sets `NODE_ENV=production`, skipping devDeps. Fixed by explicit `buildCommand` in `railway.json`
- **RLS infinite recursion** - `folio_profiles_admin_select` and `folio_profiles_admin_update` policies originally contained a direct `folio.profiles` subquery, triggering 42P17 when the authenticated Supabase client hit the table. Replaced with `folio.is_admin()` JWT lookup
- **Idempotent migrations** - `002_folio.sql` now uses `DROP TRIGGER IF EXISTS` and `DROP POLICY IF EXISTS` before each creation, making it safe to re-run without errors

### Changed

- Migrated from standalone Supabase project to **coredb** (`lcqsatefkutiakhgexue`) - the shared Supabase project used by all loopnestdev apps. Data stored in `folio` schema; auth is shared across apps (one Google sign-in works everywhere)
- `backend/package.json` - added `engines.node: ">=22"` as belt-and-suspenders alongside `.nvmrc`
- Frontend `.env` and backend `.env` updated to point to coredb URL and keys
- `FRONTEND_URL` in backend `.env` set to `https://folio.ailab.build` for production CORS

---

## [0.1.0] - 2026-05-24

### Added

**Infrastructure**

- Monorepo structure: `frontend/`, `backend/`, `supabase/`
- Supabase migration `001_initial.sql` - tables, RLS policies, new-user trigger
- First registered user is automatically granted admin + approved status
- Subsequent users start as pending and require admin approval

**Backend**

- Express 4 + TypeScript API server (Railway-ready)
- JWT authentication middleware via Supabase `getUser()`
- Portfolio CRUD endpoints with ownership enforcement
- Trade CRUD endpoints with manual entry and PDF import
- Moomoo AU monthly statement PDF parser (trades, dividends, interest)
- Holdings calculation - FIFO cost basis per security
- Capital gains calculation - Australian CGT rules with 50% discount for assets held > 12 months
- Performance data endpoint - portfolio value time series with date range presets (YTD, 1Y, 2Y, 3Y, 5Y, ALL, custom)
- Benchmark data - ASX 200 (^AXJO), S&P 500 (^GSPC), NASDAQ (^IXIC) via yahoo-finance2
- Statistics endpoint - Sharpe ratio, Sortino ratio, Beta, Max Drawdown, Correlation vs S&P 500, Winning Months %, Standard Deviation
- Tax report endpoint - configurable financial year (Jul-Jun or Jan-Dec)
- Dividend report endpoint
- Diversity report endpoint - sector, type, country breakdowns
- Monthly profit endpoint
- Admin endpoints - list users, approve, reject
- Rate limiting, CORS, Helmet security headers
- 26 backend tests (Jest + ts-jest), all passing

**Frontend**

- Vite 8 + React 18 + TypeScript SPA (Cloudflare Pages-ready)
- Tailwind CSS with Apple-inspired design system
- Google OAuth login via Supabase Auth
- Pending-approval page for unapproved users
- Dashboard - portfolio summary, top holdings, quick-add trade
- Portfolios - create, edit, delete, switch active portfolio
- Trades - list, filter, add manually, delete
- PDF Import - upload Moomoo statement, preview parsed trades, confirm
- Holdings - current positions with cost base, unrealised P&L, weight
- Performance - line chart with benchmark overlay, date range picker
- Monthly Profit - bar chart of month-by-month profit/loss
- Drawdown - area chart of portfolio drawdown over time
- Statistics - full metrics panel (Sharpe, Sortino, Beta, etc.)
- Tax report - income summary by financial year
- Dividends - dividend and interest payment history
- Capital Gains - CGT report with long/short term breakdown
- Diversity - pie charts by sector, asset type, country
- Admin - user list with approve/reject actions
- Settings - chart library toggle (Recharts / ECharts, live-switch), financial year preference
- Recharts (default) and Apache ECharts chart implementations - all chart pages render in both
- 59 frontend tests (Vitest), all passing

**Documentation**

- `README.md` - setup, architecture, deployment guide
- `CHANGELOG.md` - this file
- `PROMPT.md` - original product specification
