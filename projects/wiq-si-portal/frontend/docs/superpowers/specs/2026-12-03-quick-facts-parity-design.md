# Quick Facts Parity Completion Design

**Status:** Approved design; implementation has not started.

**Goal:** Close the confirmed Quick Facts behavior and style gaps against the
reviewed Angular source while preserving the existing React feature boundaries
and API contracts.

**Architecture:** Keep data interpretation in the existing Quick Facts API,
hooks and pure utilities; keep card behavior in the existing page and
components. Add no new framework or shared abstraction unless source evidence
requires reuse. Work on an isolated branch from `origin/dev-branch`, leaving
the active Quick Assist checkout and its uncommitted work untouched.

## Reviewed baseline and scope

Before implementation, refresh the Angular `master` reference and record the
exact source commit alongside React `origin/dev-branch`. The December 2 audit
used Angular `f70043094228af5cd369786314a32338b6a80181`; verify that it remains
the intended comparison point.

### Confirmed implementation baselines — December 3, 2026

Compared Angular `origin/master` at
`f70043094228af5cd369786314a32338b6a80181` with React starting at
`aedc6c11f79930a51d8cba184072b0c73c4cd721`. The checked Angular files match
that master commit. Confirmed the approved scope against:

Paths below are relative to Angular `store-insights/src/app/`:

- `sqf/services/sqf-cards.service.ts`: hierarchy and case-insensitive
  department/proposition/labour_department axis resolution.
- `sqf/components/shared/sqf-summary-home/sqf-summary-home.component.{ts,html}`
  and `sqf/components/shared/sqf-details-home/sqf-details-home.component.html`:
  summary status gating, structured errors, 64px summary loading, and the null
  details-card loading path.
- `sqf/components/sqf-metric-card/sqf-details-card/sqf-details-card.component.html`:
  50px details spinner.
- `sqf/components/sqf-metric-card/sqf-summary-card/sqf-summary-card.component.{ts,html,scss}`:
  API SVG header logo, valid-viewBox aspect ratio, quoted title suffix only
  when the logo exists, and logo/header layout.
- `sqf/components/sqf-metric-card/sqf-expandable-list-card/sqf-expandable-list-card.component.{ts,html}`:
  initially collapsed list with user toggle.
- `sqf/components/shared/widget-card/widget-card.component.scss`: 56px, 52px
  and 44px dial breakpoints and narrow-screen caption wrapping.

These behaviors match the approved design; no scope change is required.

This slice includes the confirmed, code-fixable Quick Facts gaps:

- Resolve department-axis children for `department`, `proposition` and
  `labour_department` keys, case-insensitively, without changing unrelated
  dimensions or fallback behavior.
- Render the optional API card-header SVG and Angular title/suffix treatment
  on Quick Facts summary cards.
- Render only cards available for the summary view according to the card
  status response; preserve source sequence and existing seasonal/profile
  gates.
- Match Angular's summary and details loading presentation and distinguish
  structured API summary errors from ordinary metric cards and transport
  failures.
- Port current title-widget and highlighted-card header styles, including
  compact mobile sizing, caption wrapping and narrow-screen rules.
- Characterize expandable-list initial state against the reviewed Angular
  behavior; retain accessible user-driven expand/collapse after load.

The generic bar-animation repair already integrated in `dev-branch` is a
baseline behavior and must not regress.

## Data flow and failure behavior

The existing query hooks continue to own server state. Summary response
normalization must preserve the distinction between card arrays, the optional
widget payload and Angular's structured page-level error response. Do not
silently convert malformed or failed responses into an empty successful
summary. Keep seasonal and store-profile payloads on their existing adapters.

The summary page applies the availability configuration before rendering
generic cards, then orders visible configured cards using the existing source
sequence logic. Axis selection remains a projection of the API's configured
child cards; unsupported axes continue to show the established filter-error
state rather than stale content.

Loading, page-level errors and per-card no-data errors remain distinct states.
Transport failures must be surfaced through the repository's error treatment,
not presented as a successful empty result. Existing API HTML trust/sanitizing
boundaries and export IDs remain unchanged.

## Validation and acceptance

- Add focused regressions for every changed branch before changing its
  implementation; cover key casing/aliases, configured versus unconfigured
  cards, widget presence, structured error payloads, loading and expandable
  behavior.
- Run the focused Quick Facts tests, `npx tsc -b`, `npm run docs:check` and
  `npm run check:code` from the frontend directory. Keep the existing 95.01%
  line-coverage gate unchanged.
- Compile/inspect SCSS and compare the affected card/widget states in a
  browser at relevant desktop and mobile widths. Unit tests alone do not
  establish visual parity.
- Record the React and Angular commits, changed traceability cases and
  evidence boundary. Do not claim all-BU qualification without authorized
  identity/configuration and paired acceptance evidence.

## Sequencing and boundaries

This is the first of three separately reviewed slices: Quick Facts parity;
Weekly Facts/My Plan table and shared-action parity; then frontend identity,
permissions and account/cache readiness against an existing approved backend
contract. Each later slice gets its own design and plan after this one.

Optional Weekly Facts/My Plan Graph and Map routes are expressly deferred by
the user on December 3, 2026. They are not implementation requirements or
acceptance blockers for these slices unless the user reopens that scope.
Backend identity changes, invented authentication protocols, Cloud Build/GCP
changes, unrelated Quick Assist changes and live feedback/recognition/
subscription mutations are outside this design.
