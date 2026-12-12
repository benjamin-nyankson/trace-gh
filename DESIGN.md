# TraceGH — Design specification and Claude Design brief
Primary reference: `design-reference.jpeg` supplied by user. Preserve its compact geospatial dashboard hierarchy, fixed sidebar, navy surfaces, green selected states, top KPI row, dominant map, stacked right analytics and bottom chart row. The reference shows only the overview; other screens must extend the same language. Colors below are approximate visual interpretations, not measured source tokens.

## Tokens
| Token | Dark | Proposed light |
|---|---|---|
| background | #061923 | #F1F5F7 |
| sidebar | #081F2C | #E6EEF1 |
| surface | #102936 | #FFFFFF |
| border | #294451 | #CBD5E1 |
| primary | #238B57 | #166534 |
| accent | #3289DB | #1D4ED8 |
| warning | #EAB308 | #A16207 |
| danger | #EF4444 | #B91C1C |
| text | #E2E8F0 | #102936 |
| muted | #94A3B8 | #475569 |

Inter; compact 12–14px body, 18–22px page titles, 22–28px KPI values; 4–8px radii; 4px spacing scale; 8–16px card padding. Validate contrast, especially green/amber text. Dark default; persist preference, no theme flash. No decorative gradients, giant hero cards or excessive whitespace. Use Lucide icons, semantic status labels, not color alone.

## Desktop layout
At 1440px reference target: sidebar approximately 220px (collapsed 64px); main header with title/subtitle/date/filter; five or six compact KPI cards; map occupies about two thirds of middle row, right rail one third with two stacked panels; bottom four analytics panels. Map controls top-left, legend bottom-right, attribution visible. Use CSS grid and flexible sizing, not absolute pixel positioning. Sidebar includes Overview, Phone Lookup, Live Tracking, My Devices, Location History, Fraud Intelligence, Telecom Lab, Reports, Settings; moderation/audit only for authorized roles. Map layer toggles in sidebar or map panel. On tablet collapse sidebar and stack right rail; mobile use drawer and single column, map with usable minimum height, charts horizontally readable, no page overflow.

## Screen inventory for Claude Design
| Screen | Required content |
|---|---|
| Landing | clear capabilities and limits, sign-in CTA |
| Login/register | email/password, Google, validation, loading |
| Account recovery | reset/verification states, no fake delivery |
| Overview | scoped KPIs, Ghana map, activity, network allocation distribution, report categories, risk signals, alerts |
| Phone lookup | +233 input, format validation, submit, rate-limit state |
| Lookup results | original allocation, source/date, current carrier unknown, moderated report counts, no location inference |
| Live tracking | authorized sessions, map, accuracy, timestamp, stale/disconnected state |
| Share location | named viewer, duration, scope, history opt-in, explicit consent, persistent stop button |
| Viewer invitation | accept/decline, scope and expiry |
| Location history | authorized trail, time filters, deletion, empty/expired state |
| Devices | own devices, enrollment, revoke confirmation |
| Lost device | own-device selection, last known timestamp, official recovery links, incident export |
| Scam checker | moderated signals, caveats, no-report state |
| Submit report | category, description, optional region, privacy warning, confirmation |
| My reports/disputes | review status, withdrawal/correction |
| Telecom lab | synthetic-only banner, fictional towers/devices, controls, reset |
| Notifications | safe events, read state |
| Settings | profile, theme, privacy, sessions, deletion/export |
| Admin overview | aggregate operational metrics, no private coordinates |
| Moderation | queue, redacted evidence, review reason, disputes |
| Audit logs | redacted events, filters, pagination |
| System states | 403/404, offline, API error, permission denied, session expired |

## Copy-ready Claude Design brief
Design TraceGH, a Ghana phone intelligence and consent-based location sharing web PWA. Use the attached reference as the primary visual source, closely matching the compact dark navy geospatial dashboard composition. Replace Spain with Ghana and original environmental metrics with scoped phone lookup, device, sharing and moderated fraud metrics. Produce every screen in the inventory above in desktop and mobile layouts, dark and light themes, including loading, empty, error, disabled, permission-denied, expired and offline states. Provide reusable component variants, token definitions, typography, spacing, responsive rules and interaction annotations. Use fictional masked numbers and synthetic metrics explicitly labeled demo. Never depict unauthorized subscriber location as available. Keep simulation visibly separate. Export editable design or HTML/CSS reference plus screenshots and assets with clear screen names. Do not use paid map imagery or unlicensed assets. Preserve dense layout and accessible contrast. Provide design review checklist.

## Approval and integration
User generates designs in Claude Design and supplies exports under docs/design. Agent checks inventory, states, accessibility, both themes, responsive behavior and reference fidelity. Record explicit approval in PROGRESS.md before implementing frontend. Compare screenshots at 1440, 1024, 768 and 390px. Any missing screen or major deviation requires user decision. Use actual API data after integration; demo fixtures must be labeled. Satellite imagery and terrain are optional pending free licensed sources.
