# Design review: Phone lookup and lookup results (screens 06 and 07)

- **Date:** 2026-12-12
- **Export:** `docs/design/exports/phonelookup/TraceGH Phone Lookup (standalone).html`, one page covering both screens
- **Method:** extracted the bundled template and checked the wording. Rendered a scratch copy (the original is untouched) with each state selected, in headless Chrome at 1440 (dark and light) and a true 390px viewport (light).
- **States in the export:** default, typing, invalid (not Ghana, wrong length, not a number), submitting, result found with no, limited or multiple reports, signal unavailable, allocation unknown, rate limited (429), history empty and offline. That covers everything the brief lists for 06 and 07.
- **Verdict:** accepted. No regeneration is needed. Items 1–3 below are handled in implementation, and items 4–5 need the owner's decision.

## What passes

- **Same shell as the Overview:** the sidebar, the persistent sharing bar with Stop, and the header.
- **No map or location anywhere.** The subtitle says "Never a location, owner or current carrier", and a "What a lookup can tell you" panel lists what is and isn't returned.
- **Lookup form:** a +233 prefix field, live format feedback, the three input errors worded as in the brief, and "Save to my history" off by default (masked only, 7 days).
- **Quota:** remaining lookups shown under the form plus a "Lookup allowance" panel (proposed 10 per minute and 100 per day, labelled proposed). The 429 state shows a countdown, the limits, the error code and a request ID, and disables Look up.
- **Result card:** normalized number, national format, possible and valid format, number type, saved yes/no, and the original allocation with prefix, dataset `NCA-NNP-2021-11`, source and effective date. Unknown allocations show "No assignee in the cited source", the current carrier shows "Not available" with an explanation, and the report signal badge has text and an icon. The four disclaimers appear **verbatim**, with "Look up another" and "Report this number" actions.
- **History:** masked entries with "Deletes in N d", "View all" and a red outlined "Clear history" button.
- **Operator names** match the dataset as published.
- **Layout:** works in both themes, and the 390px view is one column with no horizontal overflow.

## Implementation notes (no redesign needed)

1. **Wrong wording for "Unavailable".** The design says "The report service did not respond". In the API, `UNAVAILABLE` means the report signal is not configured (no HMAC key), not that something failed. The app will say "Report signal is not available right now."
2. **The 059 example shows "Valid format: Yes".** The real format check (libphonenumber metadata) reports `059 000 0000` as an invalid pattern (Phase 3, decision 8). The app shows whatever the API returns.
3. **Look up stays enabled while the input is invalid.** The app will keep it enabled and validate on submit, as designed, while making sure the error is announced to screen readers.

## Decisions for the owner

4. **The result shows the number both masked and in full.** The headline is masked (`+233 54 *** **06`), but the fields below show the full normalized and national numbers. The person typed the number, so showing it in full is fine, but the mix is confusing. Recommendation: make the national format the headline and show the mask only as "Saved to history as +233 54 *** **06".
5. **Red for "Multiple moderated reports".** The danger colour and warning triangle can read as "this number is dangerous", which goes beyond "allegations, not proof". Recommendation: amber for both "limited" and "multiple", told apart by icon and text, and keep red for errors and destructive actions. The Overview's signal chart would follow the same choice.

## Owner decisions recorded (2026-12-12)

- **Decision 4:** full national format as the result headline; the masked form appears only as "Saved to history as +233 54 \*\*\* \*\*06".
- **Decision 5:** amber plus icon and text for both "Limited reports" and "Multiple moderated reports"; red stays reserved for errors and destructive actions. Applies to the Overview signal chart too.
- **Scope:** the owner chose to finish all 23 screen designs before any frontend implementation. No tokens, primitives, shell or screens are built yet.
