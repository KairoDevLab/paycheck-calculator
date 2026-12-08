# Paycheck calculator

Enter gross salary or a gross bonus for a quick take-home estimate. Choose itemized earnings for hourly pay, overtime and multiple earnings lines. Federal elections, state and local taxes, and benefits update the itemized estimate as you type. Calculations run in the browser and paycheck entries stay on the device.

[Open the calculator](https://paycheck.kairodevlab.com/)

## Tax coverage

Federal withholding uses the 2025 and 2026 IRS Publication 15-T automated percentage method, including current and legacy W-4 elections. Social Security and Medicare use the selected pay date and prior taxable wages. Enter deductions for the paycheck after applying your plan’s eligibility and annual contribution limits.

All 50 states, DC and Puerto Rico are selectable. The 2026 release includes automatic rules for Alaska, Arizona, California, Florida, Illinois, Iowa, Louisiana, Nevada, New Hampshire, New York, Pennsylvania, South Dakota, Tennessee, Texas, Washington and Wyoming, plus qualifying private-sector Puerto Rico residents. Coverage varies by year, locality, insurance election and residence. Examples with local withholding include NYC and Yonkers, and Philadelphia residents working in Philadelphia.

The result labels partial estimates and explains missing rules. You can enter known deductions from a pay stub where prompted. The app does not resolve home and work addresses or guarantee nationwide local-tax coverage. Expand **Assumptions and tax sources** in the result for agency references.

## Run locally

Use Node.js 24 to run `npm test` and `node --check dist/app.mjs`. Use `npm start` with Python 3 available to serve the site at `http://127.0.0.1:4173`. There are no package installation or build steps.

GitHub Actions tests pull requests and publishes the tested contents of `dist/` to GitHub Pages on pushes to `main`.

## Organic search measurement

The homepage defaults to Washington for work and residence. The pay-frequency and Washington deduction guides have their own canonical URLs, worked examples and calculator links. All three pages are listed in `/sitemap.xml`. The root-level IndexNow key file proves site ownership for URL-change notifications. In Google Search Console, use the HTTPS URL-prefix property's **Performance → Search results** report for queries, impressions, clicks and click-through rate.

The **Paycheck Calculator** GA4 property measures visits on the production hostname after a visitor allows analytics. **Reports → Acquisition → Traffic acquisition** shows traffic by session channel. Filter to **Organic Search** and use the `estimate_updated` event to count consenting visits with a successfully recalculated estimate. The event fires at most once per page load after an input edit. The tag receives no pay amounts, elections or benefit values. Enhanced measurement is off. Visitors can change their choice in **Analytics settings**. Search Console clicks include visitors who decline analytics, so the two totals can differ.
