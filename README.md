# Paycheck calculator

Enter gross salary or a gross bonus for a quick take-home estimate. Choose itemized earnings for hourly pay, overtime and multiple earnings lines. Federal elections, state and local taxes, and benefits update the itemized estimate as you type. Calculations run in the browser and paycheck entries stay on the device.

[Open the calculator](https://paycheck.kairodevlab.com/)

## Tax coverage

Federal withholding uses the 2025 and 2026 IRS Publication 15-T automated percentage method, including current and legacy W-4 elections. Social Security and Medicare use the selected pay date and prior taxable wages. Enter deductions for the paycheck after applying your plan’s eligibility and annual contribution limits.

All 50 states, DC and Puerto Rico are selectable. The 2026 release includes automatic rules for Alaska, Arizona, California, Florida, Illinois, Indiana, Iowa, Kentucky, Louisiana, Michigan, Nevada, New Hampshire, New York, North Carolina, Pennsylvania, South Dakota, Tennessee, Texas, Washington and Wyoming, plus qualifying private-sector Puerto Rico residents. North Carolina uses the NC-30 annualized method for regular 2026 wages under NC-4 or NC-4 EZ. For bonuses and NC-4 NRA, enter the deductions for one check. Indiana uses WH-4 elections and the 92 county rates, including the October Boone County change. Kentucky and Michigan calculate state withholding and ask about local deductions. Kentucky separate bonus checks use pay-stub inputs. Coverage varies by year, locality, insurance election and residence. Examples with local withholding include NYC and Yonkers, and Philadelphia residents working in Philadelphia.

The result labels partial estimates and explains missing rules. You can enter known deductions from a pay stub where prompted. The app does not resolve home and work addresses or guarantee nationwide local-tax coverage. Expand **Assumptions and tax sources** in the result for agency references.

## Run locally

Use Node.js 24 to run `npm test` and `node --check dist/app.mjs`. Use `npm start` with Python 3 available to serve the site at `http://127.0.0.1:4173`. Both commands first build the static pages. Run `npm run build` directly after editing page templates or state content. The build uses Node.js with no external dependencies.

GitHub Actions tests pull requests and publishes the tested contents of `dist/` to GitHub Pages on pushes to `main`.

## Organic search measurement

The homepage defaults to Washington for work and residence. The state directory links to all 50 calculators. Washington retains its existing guide URL. Each page has a self-canonical, a working calculator, a reproducible example and links to withholding guidance. The sitemap includes all 53 canonical pages. The generator reads Q2 2026 average weekly wages from BLS QCEW Table 3 in the [December 2 release](https://www.bls.gov/news.release/archives/cewqtr_12022026.htm). Coverage and sample amounts come from the payroll engine. Update the contents of `templates/` and `content/`, then rebuild. The root-level IndexNow key file proves site ownership for URL-change notifications. In Google Search Console, use the HTTPS URL-prefix property's **Performance → Search results** report for queries, impressions, clicks and click-through rate. To compare all state calculators, filter pages by the regex `/states/[^/]+/|/washington-paycheck-deductions/` and select the Pages or Queries tab. Search Console reports the site’s own positions. A head-to-head ranking comparison requires separately observing the same state query, country and device for both domains.

The **Paycheck Calculator** GA4 property measures visits on the production hostname after a visitor allows analytics. **Reports → Acquisition → Traffic acquisition** shows traffic by session channel. Filter to **Organic Search** and use the `estimate_updated` event to count consenting visits with a successfully recalculated estimate. The event fires at most once per page load after an input edit. The tag receives no pay amounts, elections or benefit values. Enhanced measurement is off. Visitors can change their choice in **Analytics settings**. Search Console clicks include visitors who decline analytics, so the two totals can differ.
