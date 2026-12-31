# SLINK PDA Dashboard

## 0.4.318 · Startup recovery

If new code fails to parse or misses readiness during a visible launch, the launcher can restart once with verified working code. It remembers the failed version and offers a recovery report after startup. Review, copy, send or dismiss it. Sending is optional. This requires a launcher update. No player settings or keys are sent.

On Torn’s Stocks page, load stock data to compare selling one holding to fund a benefit block. On Bank, compare base, TCI, full merits and combined payouts. APR trends use observed days only. PDA keeps additional observations for the current session.

Efficiency checks Torn’s news ticker for newspaper announcements during alert refresh. The first successful check is silent. The on/off switch in Alert settings lasts for the current PDA session.

## 0.4.317 · Shared mobile runtime

The updated launcher checks the signed shared core and PDA adapter, reuses verified downloads and retains a previously working release for recovery. Older launchers keep receiving compiled bundles. This update changes the runtime cache only. Settings and player credentials stay in place.

## Installation and runtime updates

2026-12-31 · Item Market shows available Fair Fight scores on Weaver seller cards. Backup estimates carry a dagger. No Market Watch tier is required.

2026-12-31 · Swipe or drag the Item Market seller strip. Use × to hide a seller across items for 5 minutes, 1 hour, 3 hours or 12 hours. Quality of Life → Page Tools lets you change the default, ask each time or restore hidden sellers. Auto-refresh of your own Weaver bazaar is off by default. Choose 10 or 30 minutes, 1, 3 or 12 hours, or daily at 00:00 TCT. While SLINK is active the first eligible check after a missed interval sends only your player ID. Manual refresh is also available on Bazaar Add and Manage. Each installation waits at least 10 minutes between attempts, including failures.

2026-12-31 · CORE-03 · Company, Racing, Museums, Abroad Stocks, Travel Safety, Events, Money & Property, Faction Officers and chat highlights now share their models across the extension, PDA and Android. The same fixtures run against all three copies. Host adapters retain mobile markup, account storage, request transport and lifecycle hooks. The launcher picks up this revision through the existing update route.

PDA installs and updates the launcher, runtime, and add-ons from Cloudflare.
**Copy report** checks the configured Cloudflare manifest. Builds use the
source repository on the server.

- [Stable Cloudflare installer](https://assets.sharedliveintelligencenetwork.app/pda/dashboard.user.js)
- [Stable Cloudflare runtime manifest](https://assets.sharedliveintelligencenetwork.app/pda/manifest.json)

Torn PDA stores native data per installed script. An in-place remote update
keeps that entry's storage. Removing an entry deletes its native storage.

### Boing

Choose Boing or Off in Access → Companion settings. Existing companion choices take precedence. Tap Boing’s face to bounce, or open Meet Boing’s friends to play a guest scene. Turn off Occasional guest appearances to keep just the previews. Automatic guest visits require a current account and a quiet home page. They pause while the dashboard or Help is open.

This runtime update uses the existing launcher and preferences. To test the WebView fallback with the approved artwork, set SLINK_EXTENSION_ROOT to a SLINK-Browser-Extension checkout and run `node qa/boing.browser.cjs`.

### Cloudflare build

From this folder, run `npm ci`, `npm run test:distribution`, and
`npm run build:distribution -- --out <new-directory>` to validate the
compiled manifest and bundles locally. Add `--origin <https-origin>` to
generate the Cloudflare launcher alongside the bundles.

A push to `main` that changes this directory triggers stable publication.
Check the manifest's `sourceCommit` against the pushed revision.
The launcher downloads changed bundles and keeps a verified working fallback.

Launcher 0.4.310 defers hidden startup and keeps runtime code in browser CacheStorage. An offline page can start the latest successfully published runtime after verifying its retained hashes. Native settings remain protected while storage is unavailable. [Repair acceptance](LAUNCHER-REPAIR-ACCEPTANCE.md)

### Bazaar Seller Assistant

With Page tools enabled, focus an item price on Bazaar **Add** or **Manage**
and choose **Check price** beside the price field. Open the item's details if
the ranked bonuses or quality are missing. Ranked estimates use completed Torn
auctions. A warning appears when the entered price is more than 15% below the
median of at least three close sales. Prices and quantities are entered through
Torn's own controls.

## 0.4.300 — Saint Slick companion

Saint Slick is available in Companion settings for Christmas 2026 theme holders. It shares the Extension registry, approved idle and Dump streak artwork, and private asset delivery. Some reactions need approved art or upstream events.

## 0.4.299 — Accessible Christmas Town map

Enable **Accessible map summary** in Christmas Town settings for a touch- and keyboard-accessible summary of visible objects. The status region supports screen-reader announcements. VoiceOver and TalkBack playback still need testing in Torn PDA.

## 0.4.298 — Christmas Town collection and Garland

Christmas Town adds the local Garland assistant, collection, map favorites, Christmas Bucks planner, and seasonal companion hooks. Current board, vendor and collection markup still require live verification.

## 0.4.297 — Christmas Town helper suite

Christmas Town now includes map cues, local chest and word-game assistance, visual mini-game cues, a daily checklist, and Town earnings. Current event markup and native-device behavior still require live verification.

## 0.4.296 — Christmas seasonal foundation

Quality of Life → Events now includes Christmas guides, settings, and Duke’s Dump history.
Live tracking requires a published or manually configured giveaway window and an actively viewed Dump page. The 2026 native result view still requires live verification.

## 0.4.72 — direct startup source loading

The installed userscript is now a small startup launcher. On each page start it
downloads the authored files listed in `source-manifest.json` directly from
GitHub, assembles them in the declared order, and starts SLINK without waiting
for a generated runtime bundle. The files are requested in parallel.

After a successful start, the exact source bundle is saved locally as the
last-known-working runtime. Download failures use that cached copy. If a newly
downloaded runtime fails before becoming ready, PDA reloads once into the cached
working copy instead of repeatedly attempting the broken update.

The generated `SLINK_PDA_Runtime.js` and add-on bundles remain only so older
installed launchers continue working until they update. New launchers do not use
them. The former build-and-publish GitHub Action has been removed.

## 0.4.42 — PDA loader recovery

The published userscript is now compressed during the repository build so PDA
parses a substantially smaller self-contained file. The readable modular source
remains under `src/`; no code is fetched at runtime. The build also rejects
syntax failures and output above 400,000 bytes.

Travel Safety is fully ungated and no longer contains a stale permission lookup.

## 0.4.41 — Modular source and permission sweep

The installable userscript remains one self-contained PDA file. Its maintainable
source is now split into ordered build-time fragments under `src/`; PDA never
loads those fragments over the network. Run `npm run build` after editing the
fragments and `npm test` before publishing. The build rejects stale output,
syntax errors, and output above the 500,000-byte safety ceiling.

This release also fixes the Company and Museums tabs silently returning to
Racing, applies explicit feature permissions throughout PDA, and preserves
`admin.*` as a universal feature override. Organized Crime Travel Safety is a
built-in background safeguard and has no visible tab or permission gate.

## 0.4.25 — Attack-frame safety

Attack-result mug reporting is now one-shot per Torn result node and no longer
recursively refreshes War state when no active war is returned. DOM scans are
throttled while Torn animates or replaces the result dialog. Player status and
Hospital/Jail/Travel timer scraping is hard-gated to the exact
`/profiles.php` page; attack and log pages are never inspected for timers.


## 0.4.23 — Mugging Phase 10

PDA contributor observations now synchronize into the shared Mugging R2
intelligence pool. Results are deduplicated locally by player and uploaded no
more than once every six hours in batches of up to 100. The PDA removes only
report IDs acknowledged by the Worker; failed or unacknowledged observations
remain queued for retry.

The synchronized payload can improve shared status, bounty, battle-stat, and
Fair Fight knowledge. Uploads require the live backend-managed `slink.mugging`
permission and do not create per-target D1 rows.

The pre-Phase-10 rollback point is branch
`backup/pre-mugging-sync-phase10-2026-10-06`.

## 0.4.22 — Mugging Phase 9

Mugging contributors now use the shared PDA Torn API ledger. The scheduler offers
up to 10 player-intelligence checks per minute while the Mugging panel has been
used within five minutes, then reduces to 5 low-priority checks per minute.
Known timers and recent shared player-intelligence cache entries skip redundant
requests. Inactive contributors keep their cached assignments but do not receive
new personal assignments. New observations are deduplicated locally and marked
pending for the Phase 10 shared synchronization step.

This release also fixes a Phase 8 parse-time JavaScript error that prevented the
entire PDA dashboard from loading. The Mugging test now compiles the complete
userscript so a syntax failure cannot pass unnoticed again.

The pre-Phase-9 rollback point is branch
`backup/pre-mugging-contributors-phase9-2026-10-05`.

This is the mobile-first SLINK dashboard for Torn PDA, installed as a small startup launcher. It uses
the existing SLINK Cloudflare permission gateway and product sessions while
sharing one locally coordinated Torn API budget across its modules.

## Try it in Torn PDA

1. Open Torn PDA's custom userscript manager.
2. Add the complete contents of
   `SLINK_PDA_Dashboard.user.js` as a new script.
3. Use document-end injection.
4. Open any Torn page and tap the movable SLINK bubble.

The launcher bubble is shown only while the dashboard is minimized. Minimize
using the top-bar button, Escape, `Alt+Shift+S`, or a downward swipe on the
header. The bubble position is saved locally and clamped onscreen after rotation
or resizing. Reset Layout is available under Access.

## Modules

The Armory Recaller uses the retrieval and pagination flow from Considious
Armory Recaller 1.2.6 within SLINK's existing interface. Each tap retrieves one
eligible item, checks Torn's confirmation every 50 ms for up to one second,
and immediately releases the button afterward. Concurrent taps are ignored.
Whitelist exclusions, ranked-item modes, and known member levels are checked
before retrieval. Next Page includes the original script's hash-route fallback.
Roster lookups continue to use SLINK's existing cache and shared API budget.

The Armory also includes a small TCT (UTC) date/time converter. Enter the date
and time from Torn, check the preview in your device's local timezone, and tap
**Copy relative timestamp** to get Discord's `<t:UNIX:R>` format (“in X hours”
or “X hours ago”). The starting value is the current TCT time. All conversion
happens locally, including daylight-saving adjustments.

Version 0.4.4 adds **Start 24h timer** and **Enable Stack mode** under
Efficiency / Alerts. The separate countdown survives page reloads and can be
restarted or cancelled; completion stays visible until dismissed. Stack mode
pauses both full-energy and energy-refill notifications until a fresh API
reading is below 150E, then automatically restores normal reminder checks.
It has no 24-hour expiry. Existing five-minute API checks detect the energy
drop; the countdown uses the local clock without additional API calls.
PDA must keep the WebView alive to deliver a notification on time; a timer
that expires while suspended is recognized when the script runs again.

Version 0.4.5 changes **$1 Bazaars** to one row per seller. Each row uses
Weaver's complete bazaar market value and links to the seller's bazaar.

Version 0.4.14 adds the shared player-intelligence foundation used by
Bounties and future Target List / Mugging features. Status observations now merge
into one persistent cache, known Hospital/Jail/Travel timers suppress redundant
API checks until near expiry, and concurrent requests for the same player share
one in-flight Torn API call. Bounty DOM status collection remains restricted to
profile pages deliberately opened from the Bounty module.

Version 0.4.15 adds the reusable **Combat / Targets** list. Players are
saved only by an explicit user action and deduplicated by Torn ID. Each saved
target supports multiple tags, local notes, source metadata, cached status and
timer display, Last Seen Mugged and bounty summaries when known, Profile/Attack
links, editing, removal confirmation, and smart manual refresh through the
shared player-intelligence cache.

Version 0.4.16 adds explicit **Save Target** actions to Leveling,
Bounties, ranked-war targets, and Outside Targets. Source saves merge into the
same Torn-ID-deduplicated Target List, retain source context and tags, and reuse
already-visible status and estimate data without making a new API call. Nothing
is imported automatically.

Rollback baseline: the completed PDA Target List release before source
integrations is commit `0d8547e8432e2731bde904dd71b7bd9c0f2632f7`, preserved
on `backup/pre-target-list-integrations-phase3-2026-10-05`.

Version 0.4.17 adds shared DOM-first player intelligence. When a
Bounty or Target List profile link deliberately opens a visible, focused Torn
profile, reliable status and Hospital/Jail/Travel timer information is merged
into the shared cache. Target List refresh checks the matching active profile
before using Torn's API, and known timers continue to suppress redundant calls.
DOM and API observations now have separate timestamps. Attack-result pages and
hidden/background pages are never used for this status collection.

Rollback baseline: the completed PDA source-integration release before
DOM-first collection is commit `862c101d6e2ec10f427eeff9cca4472d0d3d5560`,
preserved on `backup/pre-dom-status-phase4-2026-10-05`.

Version 0.4.18 adds configurable rolling Target List polling. Users can
enable or disable automatic checks, select a 1–1440 minute cycle, and optionally
limit automatic checks to targets tagged **Mug**. Checks are distributed across
the interval rather than fired in one burst. Every scheduled check reuses fresh
DOM/cache information, known timers, in-flight requests, and the shared Torn API
limiter before considering a new API call. PDA polling operates only while Torn
PDA keeps the userscript WebView alive; manual refresh remains available for all
saved targets.

Rollback baseline: the completed PDA DOM-first release before rolling polling
is commit `a8140c3c97ff0906b2d1b77abd8166190cf3ef3d`, preserved on
`backup/pre-target-polling-phase5-2026-10-05`.

Version 0.4.19 adds Phase 6 Stakeout monitoring and alert integration. Any
saved Target List entry can be placed on Stakeout with a configurable 10–3600
second evaluation interval. Stakeouts sort to the top and are visually
distinguished. They reuse live DOM observations, cached status, in-flight
lookups, and known Hospital/Jail/Travel timers before consuming a Torn API
request. Meaningful status changes and new bounties feed the existing Alerts
screen and PDA notification path, with Profile/Attack links and the normal
snooze controls. Stakeout is evaluated only while Torn PDA keeps this userscript
WebView alive, and the UI displays the estimated maximum evaluation rate.

Rollback baseline: the completed rolling Target List release before Stakeout is
commit `9394b793bdb90d2bd31d4a4668f00ca91c1a723d`, preserved on
`backup/pre-stakeout-phase6-2026-10-05`.

Version 0.4.20 adds the permission-gated **Combat / Mugging** interface. The
tab and panel are completely hidden unless the current authenticated backend
session contains `slink.mugging`. This phase adds a local enable switch, a
cache-preserving result shell, profile/attack actions, and the existing explicit
Save Target handoff. It intentionally makes no Mugging API or FFScouter calls;
rough Fair Fight assignment and active/inactive contributor scheduling remain
Phases 8 and 9.

Rollback baseline: the completed PDA Stakeout release before Mugging UI is
commit `4c52c14651115b8e9509cd602787a73d2554c713`, preserved on
`backup/pre-mugging-ui-phase7-2026-10-05`.


- **Combat / Mugging:** shown only with the backend-managed `slink.mugging`
  scope. Phase 7 provides the local enable/cache interface without starting
  target assignment or contributor API work.
- **Combat / Leveling:** live, read-only SLINK recommendations. This combined
  dashboard does not claim contributor checks.
- **Combat / War:** the complete ranked-war workspace with separate opponent,
  outside-target, and med-out-claim views; live retals; item requests; local mug
  reporting; target filters and faction-chat sharing. PDA participates in the
  shared Worker collector election while the WebView is alive. Armory, logs,
  and faction-wide settings are visible only to `slink.war.officer` or
  `admin.*` users.
- **Combat / Stats:** private direct-Torn-API daily player statistics.
- **Efficiency / Alerts:** direct-Torn-API reminders, including the shared
  100-city-item daily cap, local 5-minute/1-hour snoozes, launcher count, and
  notifications for newly active alerts. The city reminder can also be hidden
  until the next Torn daily reset. The local Google Play Points reminder opens
  the Play Store app directly on Android, gives the Google Play Games claim path
  on Windows, and explains the unsupported iOS case. It returns seven days after
  the weekly prize is marked claimed.
- **Efficiency / Market:** the extension's API-only Torn Item Market, Weaver
  Bazaar, and Points Market watches. Permission tiers allow 5–40 watches. The
  searchable item list loads automatically and includes item IDs and city-shop
  sell prices. High/normal/low priority budgets, Torn cache-delay scheduling,
  deal dismissal, copy/faction sharing, page highlights, and the native-control
  SLINK Buy overlay match the extension behavior.
- **Efficiency / Merits:** one next incomplete medal or honor per milestone
  family, with later thresholds summarized on that tile, filters, pagination,
  and up to three local pins.
- **Efficiency / $1 Bazaars:** Weaver's public JSON feed, sorted by highest
  total market value, with direct seller-bazaar links. PDA stores the last
  successful top-100 snapshot locally, refreshes it at most once per hour, and
  also provides a manual refresh button. This feed uses neither Torn API quota
  nor Market Watch slots.

## Safety and usage boundaries

- no `@require` dependency; the small launcher downloads verified runtime and add-on bundles from Cloudflare and retains a last-known-working local cache;
- no Torn navigation or reload; the optional SLINK Buy button only acts after a
  trusted user tap and forwards that tap to Torn's own highlighted buy/cart
  control;
- one Shadow DOM host so Torn styles cannot garble the dashboard;
- starts minimized after every new page load.
- Leveling remains read-only. War sends the same shared Worker heartbeat as the
  extension and contributes opponent-status or faction-attack checks only when
  that session is elected as the appropriate collector;
- alerts check every five minutes and Market Watch follows each API source's
  cache/rate schedule while Torn PDA keeps the Torn page/WebView
  alive, even when the SLINK panel is minimized; mobile operating systems can
  suspend or terminate the WebView after PDA is closed, so a userscript cannot
  guarantee fully closed-app polling;
- Torn API requests pass through one shared 60-per-minute local ledger. Market
  high uses available capacity, normal reserves 10 calls/minute, and low
  reserves 20 calls/minute for other modules;
- Weaver prices come only from the public `weav3r.dev/api/marketplace`,
  `/api/pricelist/{userId}`, and `/api/dollar-bazaars/bazaars` JSON endpoints.
  One all-item marketplace summary screens both saved SLINK watches and the
  optional Weaver price list locally; seller details are fetched only for
  qualifying item IDs. The $1 Bazaar feed performs one API request per hourly
  refresh. The DOM observer never scrapes market or bazaar prices for watch
  decisions;
- API keys and session tokens stay in the userscript's local storage.

Access accepts separate Torn and FFScouter keys. Each can independently use the
key injected by Torn PDA, with the saved value serving as the fallback. Theme
choices are loaded from the same validated Worker catalog used by the extension,
so Dragon's Breath and future themes arrive without updating this script. Theme
permissions accept their normal `slink.theme.*` scopes or an `admin.*` grant.
The raw scope list is collapsed by default; it is diagnostic metadata rather
than an authorization secret.

Open **Access** first, load and accept the current terms, then authenticate. The
Contribution Worker remains the canonical feature-permission source; Leveling
and War establish their own product sessions only after the required scope has
been granted.


## Rollback baseline

The last pre-foundation PDA release is **0.4.13** at commit
`e921cec301c0f8acf24c39c02d5d480139e30ecb`. GitHub branch
`backup/pre-mugging-foundation-2026-10-04` preserves that exact version.

### Phase 2 rollback point

The completed PDA shared-intelligence foundation before Target List is preserved
at commit `7fa6f29ba94476140b30c81cf2486f5d512ad64f` on branch
`backup/pre-target-list-phase2-2026-10-05`.


Version 0.4.21 adds Phase 8 rough Fair Fight assignments. A manual **Find
targets** action reads the requesting player’s own battle-stat total through
PDA’s shared Torn API limiter, then asks the permission-session authenticated
Mugging Worker to filter its existing cached target estimates. The minimum and
maximum rough FF plus result count are configurable, every estimate is labeled
as rough, and cached assignments load immediately. This phase does not start
active/inactive contributor scheduling and does not automatically save targets.

Rollback baseline: the completed permission-gated Mugging UI before rough
assignment is commit `93f9eb134086635d98568d12c39742e8b5a6a0b3`, preserved
on `backup/pre-mugging-assignments-phase8-2026-10-05`.

## 0.4.314 startup recovery

Update the existing SLINK PDA Dashboard script in place. Injection time is now END. If PDA retains a manual START setting, edit the existing script and select END. Theme colors may appear later as the page opens.

When PDA cannot supply settings and a usable recovery copy exists, the dashboard opens in read-only mode. The copy may be out of date. Changes on that page will not be saved. Reload Torn to reconnect to the saved settings. Without a usable copy, the existing recovery controls remain available. Do not delete the script or clear storage to resolve a startup error.

### Crime helpers · 2026-12-28

The seven helper switches start on when no choice is saved. Saved Off preferences and access checks still apply. Enabled Arson and Cracking helpers retain their existing sharing of confirmed in-game recipes and answers. The Uniques button shows the active crime reminder count and hides the number when clear. This runtime change uses the existing launcher.

### Shared runtime · CORE-01

The cross-client source catalog is in SLINK-Browser-Extension/tools/shared-runtime.json. Keep the PDA crime lifecycle here and edit mapped fragments at their canonical paths in the extension repository. In the three-project workspace run `python3 ../SLINK-Browser-Extension/tools/shared-runtime.py --write` from Torn-Scripts, then repeat without the flag to check. This refreshes the PDA source revision. No launcher or storage migration is required. Runtime 2026-12-28 shares the fault-isolated lifecycle, generates controller registration and defaults, and uses text nodes for Arson timing labels.

### Crime services · CORE-02 · 2026-12-28

The mapped 00-crime-service.part owns validation, authorization checks and dispatch. The PDA adapter in 90-shell-bootstrap.part supplies the active session, setting, existing recipe journal and request transport. The launcher and storage protocol are unchanged. Use test-crime-settings.mjs to check the adapter with synthetic responses. The paired pre-migration and pre-service rollback points are in the [checkpoint ledger](https://github.com/Considious/SLINK-Browser-Extension/blob/main/docs/CORE-CHECKPOINTS.md).

### CORE-03 · Module registration and Access · 2026-12-28

Edit the module catalog in SLINK-Browser-Extension/src/core/module-catalog.js. Run the shared runtime generator to update src/00-module-catalog.part. PDA binds its renderers and legacy storage names in 00-runtime-core.part. The catalog supplies group membership, labels, visibility grants, navigation fallback and the shared Access switches. Registered add-ons can require extra scopes. Access-only add-ons stay outside navigation. PDA keeps its full War grant requirement and KAL stays opt-in.

Run `node --test test-module-catalog.mjs test-permissions.mjs test-storage-resilience.mjs` before distribution. Confirm real-device permission loss, saved switches, account changes and late add-on restoration separately. This runtime revision keeps the existing launcher.

### CORE-03 · Shared Crimes panel · 2026-12-28

Edit SLINK-Browser-Extension/src/core/crime-panel.js and regenerate src/00-crime-panel.part with the shared runtime generator. The same code supplies helper tabs and guides, switches, the Uniques count, progress rows, eligibility and refresh requests. The PDA adapter retains the existing saved settings, permission and active-account checks, sequential API scheduling, notification controls and display classes. The launcher stays unchanged.

Run test-crime-tab.mjs, test-shoplifting-unique-parity.mjs and test-crime-settings.mjs here. Run tests/crime-panel.browser.mjs from the extension with the three clients in the shared workspace.

### Efficiency Alerts · 2026-12-28

Edit SLINK-Browser-Extension/src/core/adhd.js and regenerate src/00-efficiency.part with tools/shared-runtime.py --write from the extension. The engine supplies grouped settings, alert cards, refresh inputs and notification changes. Keep Torn PDA transport, notification delivery and saved cityItems IDs in the adapter. The existing ten-minute cooldown confirmation limit and fifteen-minute snapshot cutoff still apply. The launcher stays at 0.4.316.

### Market Watch · 2026-12-29

Edit SLINK-Browser-Extension/src/core/market.js and regenerate src/00-market-watch.part with tools/shared-runtime.py --write from the extension. The shared engine calculates target prices, deadlines, deal identities and notification changes. The PDA adapter keeps existing tier checks, imported-list settings, storage, request permissions, timers and notification delivery. The launcher remains at 0.4.316.

### Dollar Bazaars · 2026-12-29

The shared Market Watch source also owns the separate $1 Bazaars module's seller totals, cache deadlines, merge rules, filters and source controls. Regenerate src/00-market-watch.part from the extension. PDA keeps its compact seller cards, request budget, permission checks and page scheduler.

Weav3r runs hourly. Enabling the optional Torn directory adds calendar and directory calls using the saved Torn key. Black Friday Mode requires a separate choice during a verified event window. It changes the Torn directory interval to ten minutes. Pausing in Access stops checks. The launcher remains at 0.4.316.

### Merits · 2026-12-29

The 0.4.316 launcher loads the shared award and progress engine from src/00-merits.part. Edit SLINK-Browser-Extension/src/core/merits.js and regenerate with tools/shared-runtime.py --write. The open Merits panel respects its refresh interval and pause setting. Cards show available personal stats, remaining counts and partial War Machine data. One batched request can fill missing weapon counts. The cached player and catalog fields remain available to the prayer reminder. No launcher reinstall is required.

### Shared Player Stats, War discovery and Leveling · 2026-12-29

Launcher 0.4.316 receives these changes through the existing stable channel. The three generated parts 00-player-daily, 00-ranked-war and 00-leveling-targets come from extension src/core. Edit the shared sources, regenerate and run test-shared-stats-war-level.mjs.

Player Stats reads previous mobile caches and uses the common daily reset and faction balance formats. War rechecks discovery on schedule even when opening an empty panel and advances the phase on cached matches. Leveling requests the shared 40-target list with the same Fair Fight range, filtering and estimates. It uses the shared personal stats provider and can continue without local battle stats. PDA keeps the five-minute refresh, read-only role, mobile controls and launcher. No automated Torn actions were added.

### Shared combat logic · 2026-12-29

Launcher 0.4.316 continues to use the stable bundle. Target List polling and stakeouts, bounty scanning and filters, Mugging assignments and reports, and War attack tracking come from extension src/core via tools/shared-runtime.py. Regenerate the 00-*.part sources before publishing.

During an active war SLINK can read the player's own attacks once per minute even when someone else is collecting faction attacks. The personal feed stays local. Faction uploads require the assigned heartbeat and faction scope. Limited keys can still display the war snapshot. The mobile adapter keeps its request budget, controls and storage. Run test-shared-stats-war-level.mjs to check permission changes, overlapping feeds and delayed payouts.

### War controls, Access and Quality of Life · 2026-12-29

Stable launcher 0.4.316 loads the generated 00-access-policy and 00-ranked-war fragments and the updated qol-core add-on. Explicit product grants stay separate from administrative access. PDA still checks session validity. War claims use the shared request builder. Retals respect the current server mode, full opponent roster, expiry, dismissals and PDA snoozes.

Inventory, armory and trade item information now comes from the shared item view. The PDA host still manages page activity, inventory remounts, storage, focus and user gestures. Run test-shared-controls.mjs, test-alert-controls.mjs and test-qol-adapter.mjs alongside the full suite.

### Stock benefit planner · 2026-12-29

Launcher 0.4.316 loads stocks-model before Money & Property. The common stock model calculates the next benefit tier, cash needed, estimated payout and affordability. The planner adds the player's positive faction balance to wallet cash. The trade input warning still checks the wallet alone.

The stock page leaves text search to Torn and retains saved ownership filters. Select monthly ROI, ROI per payout, weekly dollars or monthly dollars. Show all expands the three recommendations. Repeating benefits use the extra shares required for each tier as the ROI basis. Payments are averaged over seven days or 30.4375 days. Item payouts use the loaded market estimates.
