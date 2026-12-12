# Agent-designed screens (design gate, Phase 4)

On 2026-12-12 the owner decided that the agent designs the remaining 20 screens itself, using the tokens and components of the two approved Claude Design exports (`docs/design/exports/Overview`, `docs/design/exports/phonelookup`). No further Claude Design exports are expected. The owner reviews and approves each screen here, one at a time.

**All 23 screens approved on 2026-12-12; the Phase 4 design gate is passed.**

- `_kit/shell.js` builds the app sidebar, mobile drawer and persistent sharing bar. `_kit/map.js` and `_kit/ghana.js` draw the Ghana region map (simplified from the Overview export's geoBoundaries data, CC BY-SA 2.0) with controls, legend, scale and attribution. Map points are synthetic.
- `_kit/kit.css` holds the tokens copied from the approved exports. `_kit/kit.js` adds the theme switch, the state switcher and Lucide icons.
- Open any file in a browser. The black **Review** bar (bottom-left) switches theme and state; it is not part of the product. Add `?clean` to hide it, and `?theme=light` or `#<state>` to pick directly.
- Prototype-only: Inter from Google Fonts and Lucide 0.468.0 from unpkg, the same sources as the approved exports. Production bundles both locally.

| # | Screen | File | Status |
|---|---|---|---|
| 01 | landing | `01-landing.html` | Approved 2026-12-12 |
| 02 | login | `02-login.html` | Approved 2026-12-12 |
| 03 | register | `03-register.html` | Approved 2026-12-12 |
| 04 | account-recovery | `04-account-recovery.html` | Approved 2026-12-12 |
| 05–07 | overview, phone-lookup, lookup-results | `docs/design/exports/` (Claude Design) | Accepted earlier |
| 08 | live-tracking | `08-live-tracking.html` | Approved 2026-12-12 |
| 09 | share-location | `09-share-location.html` | Approved 2026-12-12 (viewer's name hidden until they accept) |
| 10 | viewer-invitation | `10-viewer-invitation.html` | Approved 2026-12-12 |
| 11 | location-history | `11-location-history.html` | Approved 2026-12-12 (own trails only) |
| 12 | devices | `12-devices.html` | Approved 2026-12-12 |
| 13 | lost-device | `13-lost-device.html` | Approved 2026-12-12 |
| 14 | scam-checker | `14-scam-checker.html` | Approved 2026-12-12 |
| 15 | submit-report | `15-submit-report.html` | Approved 2026-12-12 |
| 16 | my-reports | `16-my-reports.html` | Approved 2026-12-12 |
| 17 | notifications | `17-notifications.html` | Approved 2026-12-12 |
| 18 | settings | `18-settings.html` | Approved 2026-12-12 |
| 19 | telecom-lab | `19-telecom-lab.html` | Approved 2026-12-12 |
| 20 | admin-overview | `20-admin-overview.html` | Approved 2026-12-12 |
| 21 | moderation | `21-moderation.html` | Approved 2026-12-12 |
| 22 | audit-logs | `22-audit-logs.html` | Approved 2026-12-12 |
| 23 | system-states | `23-system-states.html` | Approved 2026-12-12 |
