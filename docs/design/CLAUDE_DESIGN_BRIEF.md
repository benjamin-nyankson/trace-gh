# TraceGH: Claude Design brief

This brief is for the project owner to use in Claude Design. Generate the designs there, then put the exports in this folder as described in section 9. The agent has not run Claude Design and cannot run it. Frontend work stays blocked until the exports are reviewed and you record your approval in PROGRESS.md.

To use it, attach `design-reference.jpeg` (in the repository root), then paste sections 1–8 as the prompt. If one prompt is too long, generate the screens in the batches listed in section 6.

---

## 1. Product and non-negotiable truths

TraceGH is a web PWA for Ghana. It offers phone number intelligence, digital safety reporting and location sharing that only works with consent. It is a proof of concept, and every figure on every screen is **synthetic demo data, labelled as such**.

Every screen must respect these rules:

- **A phone number is never a location.** No screen may show, suggest or offer to find where a phone number, or the person who owns it, is. No "track this number" field, no search-a-number-on-the-map, no pin attached to a lookup result.
- **Original allocation is not the current carrier.** Number lookups show which operator the number *range* was originally assigned to, according to a dated, cited NCA source. The current carrier always shows as "Not available". Subscriber identity is never shown.
- **Location sharing needs consent from both people.** A device owner shares with one named viewer, for a fixed time and scope, and can stop at any moment. While sharing is on, a sharing indicator and a Stop sharing button stay visible on every screen.
- **Reports are allegations, not proof.** Show only moderated counts, using neutral labels: "No reports", "Limited reports" or "Multiple moderated reports". Never use words such as "scammer", "fraudster", "criminal" or "dangerous".
- **Admins cannot see private locations.** Admin and moderation screens show aggregates and redacted records only, never coordinates.
- **The Telecom lab is fiction.** It uses its own map style, a permanent "SYNTHETIC SIMULATION, not real network data" banner, and fictional towers and devices. It never accepts real phone numbers.
- **No fake real-world heatmaps.** Regional report aggregates appear only where at least 10 reports exist. Smaller counts show as "Not enough data". Report regions come from what reporters volunteered, never from a number prefix.
- **Example numbers are fictional and masked**, for example `+233 24 *** **00` or `024 000 0000`. Never a real-looking full number for a person.

## 2. Visual direction

Match the attached reference closely in composition and density, and apply it to TraceGH content:

- a fixed left sidebar with the logo, navigation, map layer toggles and a data-source footer
- a header row with title, subtitle, date and Filters
- a row of 6 compact KPI cards
- a dominant map taking about two thirds of the middle row, with two stacked panels on the right
- a bottom row of four analytics panels

Replace Spain with Ghana and its 16 regions. Use a dark navy surface, green for selected and positive states, and blue as the accent. The look should be compact and calm, with no decorative gradients, no giant hero cards and no excess whitespace.

The reference's satellite imagery and tourism heat map are **not** to be copied. Use a plain vector basemap (dark style in the dark theme, light style in the light theme) with map attribution visible. Show "Satellite" and "Terrain" as disabled layer toggles with the tooltip "Unavailable: no free licensed imagery source".

## 3. Tokens

| Token | Dark (default) | Light |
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

These values are approximate readings of the reference, not measured tokens. Adjust any that fail WCAG AA contrast, especially green and amber text on navy, and list each adjustment.

- **Type:** Inter. Body 12–14px, page titles 18–22px, KPI values 22–28px, tabular figures for numbers.
- **Shape and spacing:** 4–8px radii, a 4px spacing scale and 8–16px card padding.
- **Icons:** Lucide.
- **Status labels:** status is always shown as text plus icon, never by colour alone.
- **Theme:** dark is the default. Include a theme toggle in Settings and the header menu.

## 4. Layout and responsive rules

- **Desktop, 1440px (reference target):** sidebar about 220px (collapsed 64px). Lay everything out on CSS grid, with no absolute pixel positioning. Put map controls top-left (zoom, rotate/compass, reset to Ghana, fullscreen), the legend bottom-right and attribution at the bottom.
- **Tablet, 1024px and 768px:** the sidebar collapses to icons and the right rail stacks under the map.
- **Mobile, 390px:** the sidebar becomes a drawer and everything is one column. The map is at least 320px tall, charts stay readable (horizontal bars, not tiny donuts with tiny labels) and nothing overflows the page horizontally.
- **Sidebar order:** Overview, Phone Lookup, Live Tracking, My Devices, Location History, Fraud Intelligence, Telecom Lab, Reports, Settings. Moderation and Audit logs appear in a separate "Admin" group shown only to moderator or admin roles. Map layer toggles sit below the navigation, as in the reference.
- **Map layers:** Ghana regions, Roads, Shared locations (authorized only), Accuracy circles, Opted-in trails, Regional report aggregates (10 or more reports), and Satellite and Terrain (disabled).
- **Sidebar footer:** "Data: NCA numbering plan (Nov 2021) · Demo data" and the last updated time in Africa/Accra.

## 5. Real content to use (from the working API)

**Phone lookup result fields:** normalized number (E.164), national format, masked number, "Possible format" yes/no, "Valid format" yes/no, number type (Mobile / Unknown), original allocation (FOUND with operator name, prefix, dataset version "NCA-NNP-2021-11", source "NCA Numbering Plan for Ghana", effective "Nov 2021"; or UNKNOWN "No assignee in the cited source"), current carrier "Not available", report signal label, and a "Saved to history" yes/no.

**Example allocation rows** (operator names as published by the NCA, which may have changed): 024/054/055 MTN Ghana; 020/050 Ghana Telecom; 026/056 Airtel Ghana Ltd; 027/057 Millicom Ghana Ltd.; 023 GLO Mobile Ghana; 028 Kasapa Telecoms Ltd; 059 and 053 show Unknown.

**Disclaimers.** Show these on the result screen exactly as written:

1. "Original allocation shows which operator the number range was assigned to in the cited NCA dataset. Numbers can be ported, so it is not the current carrier."
2. "Operator names are shown as published in the source dataset and may have changed since."
3. "The current carrier, subscriber identity and location are not available and are never inferred from the digits."
4. "Report counts include moderated community reports only. They are allegations, not proof."

**Report signal labels:** No reports · Limited reports (1–2 moderated) · Multiple moderated reports (3 or more) · Unavailable.

**Rate limit (proposed):** 10 lookups per minute and 100 per day per account. Show a 429 state such as "Lookup limit reached. Try again in 60 seconds."

**Input errors:** "Not a Ghana number", "A Ghana number has 9 digits after 0 or +233", "That doesn't look like a phone number".

**Lookup history:** opt-in per lookup ("Save to my history", off by default). Stores masked numbers only, keeps them for 7 days, and has a "Clear history" button with confirmation.

**Report statuses:** Pending review, Approved, Rejected, Withdrawn. **Dispute statuses:** Open, Upheld, Dismissed. **Sharing session statuses:** Pending, Active, Revoked, Expired. **Roles:** User, Moderator, Admin.

**Report categories** (proposed, not yet final): Mobile money scam, Impersonation, Fake prize or lottery, Investment scam, Phishing SMS or link, Other.

## 6. Screen inventory, content and required states

Every screen also needs the shared states where they apply: **loading** (skeletons, not spinners over blank pages), **empty**, **API error** (with request ID and Retry), **disabled**, **permission denied**, **expired** and **offline** (a banner, with cached non-sensitive UI only).

### Batch A: Public and account

| # | Screen id | Content | Extra states |
|---|---|---|---|
| 01 | landing | What TraceGH does and what it does not do (no number tracking, no identity lookup), three capability cards (Lookup, Consent sharing, Safety reports), Sign in / Create account CTA, privacy note | n/a |
| 02 | login | Email + password, "Continue with Google", link to register and recovery | field validation, loading, wrong credentials, rate limited, Google error (`?auth=error`) |
| 03 | register | Display name, email, password with strength rules (min 12), Google option, terms/privacy note | validation, loading, email already registered |
| 04 | account-recovery | Request reset and verify email screens | "Email delivery not configured for this demo" state (we cannot fake sending), plus link-expired and success states for when delivery exists |

### Batch B: Core app

| # | Screen id | Content | Extra states |
|---|---|---|---|
| 05 | overview | 6 KPIs scoped to the signed-in user, each labelled "Demo": My lookups (7 days), Saved history, Enrolled devices, Active shares, My reports (pending/approved), Unread alerts. Ghana map with regions plus authorized shared points only. Right rail: "Active sharing" (sessions with countdown and Stop) and "Recent activity". Bottom row: "Original allocation of my lookups" bar chart (subtitle "Not current carrier"), "Moderated report categories" bar chart (platform-wide, demo), "Report signals in my lookups" donut with legend, "Recent alerts" list | new user (all empty), no active shares on map, loading, error |
| 06 | phone-lookup | Number field with +233 prefix hint, live format feedback, "Save to my history" checkbox (off), Look up button, remaining-quota hint, masked recent history list with Clear history | invalid input variants, submitting, rate limited (429 with countdown), history empty |
| 07 | lookup-results | Result card: masked number, valid/possible format, number type, original allocation with source/date/dataset version, current carrier "Not available" with info icon, report signal badge, the 4 disclaimers, actions "Report this number" and "Look up another". **No map, no location** | allocation FOUND, allocation UNKNOWN, report signal levels (none/limited/multiple/unavailable) |
| 08 | live-tracking | Map of sessions the user is authorized to view, with session list (viewer/owner, expiry countdown). Each point shows accuracy circle, "Captured 14:02:31 (12 s ago)", accuracy "±18 m" | waiting for first point, stale (over 2 min: greyed point, "Last update 6 min ago, not live"), disconnected/reconnecting, session ended/revoked (map cleared), no sessions |
| 09 | share-location | Stepper: choose own enrolled device, then named viewer (by account email), duration (15 min / 1 h / 4 h / 8 h), scope (live only, or live plus history), history opt-in, explicit consent checkbox with plain-language summary, Start sharing, then a browser permission prompt explanation. Once active: persistent top bar "Sharing with Ama · 52 min left · Stop sharing" on every screen | no enrolled device (CTA to enroll), viewer not found, browser permission denied (session stays inactive, no fallback), pending viewer acceptance, active, stopped |
| 10 | viewer-invitation | Who is inviting, which device label, scope, duration and expiry, history yes/no, Accept / Decline | expired invitation, already accepted, declined |
| 11 | location-history | Trail for a session where history consent exists, time filter (last hour / today / custom within retention), point list with timestamps and accuracy, Delete history (owner) | no history consent, empty range, expired/retention purged, delete confirmation |
| 12 | devices | Own enrolled devices (label, browser, enrolled date, last seen), Enroll this device (short-lived one-time code flow), Revoke with confirmation explaining that active shares stop | none enrolled, enrollment code expired, revoke confirmation, revoked |
| 13 | lost-device | Select own device, last known timestamp (and location only if still authorized and retained), official recovery links (Google Find My Device, Apple Find My), incident notes, mark resolved, export incident (no coordinates unless owner chooses) | no last known data, data expired, incident open/resolved |

### Batch C: Safety and fraud intelligence

| # | Screen id | Content | Extra states |
|---|---|---|---|
| 14 | scam-checker | Check a number against moderated reports: signal label, approved count bucket, categories (aggregated), caveats, "Report this number" | no reports, limited, multiple, rate limited |
| 15 | submit-report | Number, category, description (with "do not include personal data of others" warning), optional incident date and optional region (voluntary), review step, confirmation "Submitted for moderation, not published until reviewed" | validation, duplicate report warning, submitted |
| 16 | my-reports | Own reports with status, withdraw, request correction; disputes I raised with status | empty, withdrawn, rejected with reason |
| 17 | notifications | Safe events only (report reviewed, share invitation, share ended, new sign-in), read/unread, mark all read. No coordinates in any notification | empty, all read |
| 18 | settings | Profile, theme (dark/light/system), privacy (history default off), active sign-in sessions with revoke, export my data, delete account (re-authentication and typed confirmation) | export ready, delete confirmation, session revoked |

### Batch D: Lab, admin and system

| # | Screen id | Content | Extra states |
|---|---|---|---|
| 19 | telecom-lab | Permanent synthetic banner, distinct map style (for example a grid on neutral grey, clearly not the real basemap), fictional towers with coverage circles, fictional devices with illustrative uncertainty ellipses, play/pause/step/speed, scenario list, Reset (deterministic) | empty scenario, running, paused, reset confirmation |
| 20 | admin-overview | Aggregate operational metrics only (counts of users, lookups per day, reports by status, active sessions *count*), all labelled demo. No map of private points | loading, error, forbidden for non-admins |
| 21 | moderation | Pending queue table, report detail with redacted reporter and masked number, approve/reject with mandatory reason, dispute queue | empty queue, reason required validation, decision recorded |
| 22 | audit-logs | Redacted events table (time, actor masked, action, outcome Success/Failure/Denied, request ID), filters (action, outcome, date), cursor pagination | empty, filtered empty, forbidden |
| 23 | system-states | 403 forbidden, 404 not found, offline, generic API error with request ID, location permission denied, session expired (sign in again) | n/a (each is a state) |

## 7. Components to define

Provide variants (default, hover, focus-visible, active, disabled, loading, error) for each of these:

- **Navigation:** sidebar item (with selected green state), collapsed sidebar, mobile drawer, top bar.
- **Data display:** KPI card (value, delta, "Demo" tag), panel/card with title and subtitle, data table with sorting and pagination, horizontal bar chart, donut with legend, alert list item.
- **Badges and banners:** status badge (text plus icon), report signal badge, persistent sharing bar, synthetic banner, offline banner.
- **Form controls:** button (primary, secondary, ghost, danger, icon), text input, phone input, select, checkbox, radio, toggle, date range.
- **Overlays:** dialog (confirm and destructive), toast.
- **Map controls:** map control group, layer toggle list, legend, attribution, accuracy circle and stale point styles.
- **States:** empty state, error state with request ID, skeletons.

Annotate keyboard behaviour (tab order, Esc closes dialogs and the drawer, arrow keys in menus), focus rings, reduced-motion alternatives for map animation and countdowns, and minimum hit sizes (40px on desktop, 44px on mobile).

## 8. Output required

1. **Default state:** every screen in **desktop 1440 and mobile 390**, each in **dark and light** (4 frames per screen).
2. **Extra states:** every extra state listed in section 6, at least once in desktop dark and once in mobile light.
3. **Tablet:** overview, live-tracking, lookup-results and location-history also at **1024 and 768** in dark.
4. **Component sheet** with all variants, in both themes.
5. **Specs:** token definitions (CSS variables or JSON), the type scale, the spacing scale and responsive rules.
6. **Annotations:** interaction notes and the list of contrast adjustments.
7. **Editable design or HTML/CSS reference** plus PNG screenshots and any assets. Use no paid map imagery and no unlicensed fonts, icons or illustrations.
8. **Design review checklist** (section 10), filled in.

Use fictional, masked numbers and synthetic metrics labelled "Demo" everywhere.

---

## 9. Where to put the exports (for the project owner)

```text
docs/design/
  CLAUDE_DESIGN_BRIEF.md          (this file)
  reference/                      optional copy of design-reference.jpeg
  exports/
    <screen-id>/<screen-id>--<width>--<theme>--<state>.png
      e.g. exports/lookup-results/lookup-results--1440--dark--default.png
           exports/lookup-results/lookup-results--390--light--allocation-unknown.png
    components/components--<theme>.png
  source/                         editable file or HTML/CSS export, unmodified
  tokens/                         tokens.css or tokens.json
  assets/                         icons/illustrations actually used (with licence note)
  checklist.md                    the filled checklist from section 10
```

`<width>` is 1440, 1024, 768 or 390. `<theme>` is dark or light. `<state>` is default or the state name from section 6, in kebab-case. If Claude Design names files differently, put them in `exports/` as they are and the agent will map them.

## 10. Review checklist (agent reviews against this; Claude Design should self-check too)

- [ ] All 23 screen ids present, with 4 default frames each
- [ ] Every extra state from section 6 present
- [ ] Tablet frames for the four map- and data-heavy screens
- [ ] Reference fidelity: sidebar width, KPI row, map about 2/3 with stacked right rail, bottom analytics row, navy surfaces, green selection
- [ ] Ghana, not Spain; 16 regions; vector basemap with visible attribution; satellite and terrain shown disabled
- [ ] No screen shows or offers location for a phone number; no map on lookup results
- [ ] Current carrier is always "Not available"; allocation shows source and date; the 4 disclaimers appear verbatim
- [ ] Neutral report labels only; counts are moderated; aggregates under 10 suppressed
- [ ] Persistent sharing bar with Stop on every app screen while sharing; countdown visible
- [ ] Stale and disconnected locations never look live; accuracy and timestamp always shown
- [ ] Admin and moderation screens show no coordinates; reporter identities redacted
- [ ] Telecom lab has distinct map style and permanent synthetic banner
- [ ] All numbers fictional and masked; all metrics labelled "Demo"
- [ ] WCAG AA contrast in both themes; status never by colour alone; visible focus states
- [ ] Mobile 390: no horizontal overflow, map at least 320px tall, readable charts, drawer navigation
- [ ] No decorative gradients, giant hero cards or excess whitespace
- [ ] No paid or unlicensed imagery, fonts or icons
