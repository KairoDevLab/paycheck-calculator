# Paycheck calculator

Enter gross salary or a gross bonus for a quick take-home estimate. Choose itemized earnings for hourly pay, overtime and multiple earnings lines. Federal elections, state and local taxes, and benefits update the itemized estimate as you type. Calculations run in the browser and paycheck entries stay on the device.

[Open the calculator](https://paycheck.kairodevlab.com/)

## Tax coverage

Federal withholding uses the 2025 and 2026 IRS Publication 15-T automated percentage method, including current and legacy W-4 elections. Social Security and Medicare use the selected pay date and prior taxable wages. Enter deductions for the paycheck after applying your plan’s eligibility and annual contribution limits.

All 50 states, DC and Puerto Rico are selectable. The 2026 release includes automatic rules for Alaska, Arizona, California, Florida, Illinois, Indiana, Iowa, Kentucky, Louisiana, Maryland, Massachusetts, Michigan, Missouri, Nevada, New Hampshire, New York, North Carolina, Ohio, Pennsylvania, South Dakota, Tennessee, Texas, Washington, Wisconsin and Wyoming, plus qualifying private-sector Puerto Rico residents. Coverage varies by year, locality, insurance election and residence. Separate bonuses in Kentucky, Massachusetts, North Carolina, Ohio and Wisconsin use pay-stub inputs. North Carolina uses NC-30 for regular wages under NC-4 or NC-4 EZ.

**City and local taxes** opens the location section from Pay details. The directory also searches supported cities. For 2026 the calculator includes Indiana counties, Maryland counties and Baltimore City, Michigan’s 24 income-tax cities, Ohio municipalities and taxing school districts, Kansas City, St. Louis, New York City, Yonkers, Philadelphia and selected cities in Alabama, Colorado, Delaware, Kentucky, Oregon and West Virginia. Ohio data comes from the two Ohio Department of Taxation Finder files linked in `dist/ohio-rates.mjs`. Keep the effective dates, five-digit municipal codes, four-digit district codes and earned-income flags when refreshing those tables. Use custom local inputs for unlisted cities, special districts or withholding on split work. For Maryland combined pay-stub withholding, include the local amount only once.

For Pennsylvania, choose the workplace and residence from the 2,627 municipality and school district combinations in the 2026 DCED register. Use the address lookup to confirm boundaries. The calculator applies the higher EIT rate outside Philadelphia, handles the Philadelphia wage tax separately, and asks how the employer collects local services tax. Use actual amounts for special exemptions and multiple jobs. To refresh the data, export the statewide [DCED real-time register](https://dced.pa.gov/local-government/local-income-tax-information/psd-codes-and-eit-rates/) as CSV and run `python3 scripts/import-pa-rates.py PATH_TO_CSV`. Verify the year, column layout, midyear changes and register totals before publishing. The importer excludes collector contact details. Its combined municipality and school IDs are internal keys, not PSD codes.

The result labels partial estimates and explains missing rules. You can enter known deductions from a pay stub where prompted. The app does not resolve home and work addresses or guarantee nationwide local-tax coverage. Expand **Assumptions and tax sources** in the result for agency references.

The Kentucky city options use regular pay and require separate county and school deductions after any payroll credits outside the combined Louisville and Lexington calculations. The Portland area options estimate equal payroll deductions over a full year for Metro, Multnomah County or both. Alabama cities sourced only from the municipal league survey require confirmation before a rate applies. Changing the city clears the confirmation.

## Run locally

Use Node.js 24 to run `npm test` and `node --check dist/app.mjs`. Use `npm start` with Python 3 available to serve the site at `http://127.0.0.1:4173`. Both commands first build the static pages. Run `npm run build` directly after editing page templates or state content. The build uses Node.js with no external dependencies.

GitHub Actions tests pull requests and publishes the tested contents of `dist/` to GitHub Pages on pushes to `main`.

## Organic search measurement

The homepage defaults to Washington for work and residence. The state directory links to all 50 calculators. Washington retains its existing guide URL. Each page has a self-canonical, a working calculator, a reproducible example and links to withholding guidance. The sitemap includes all 53 canonical pages. The generator reads Q2 2026 average weekly wages from BLS QCEW Table 3 in the [December 2 release](https://www.bls.gov/news.release/archives/cewqtr_12022026.htm). Coverage and sample amounts come from the payroll engine. Update the contents of `templates/` and `content/`, then rebuild. The root-level IndexNow key file proves site ownership for URL-change notifications. In Google Search Console, use the HTTPS URL-prefix property's **Performance → Search results** report for queries, impressions, clicks and click-through rate. To compare all state calculators, filter pages by the regex `/states/[^/]+/|/washington-paycheck-deductions/` and select the Pages or Queries tab. Search Console reports the site’s own positions. A head-to-head ranking comparison requires separately observing the same state query, country and device for both domains.

The **Paycheck Calculator** GA4 property measures visits on the production hostname after a visitor allows analytics. **Reports → Acquisition → Traffic acquisition** shows traffic by session channel. Filter to **Organic Search** and use the `estimate_updated` event to count consenting visits with a successfully recalculated estimate. The event fires at most once per page load after an input edit. The tag receives no pay amounts, elections or benefit values. Enhanced measurement is off. Visitors can change their choice in **Analytics settings**. Search Console clicks include visitors who decline analytics, so the two totals can differ.
