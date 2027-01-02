# Torn activity · 0.19.231

SLINK page readers require visible, focused Torn and recent input in that pane. Focus loss immediately invalidates the session. After three minutes without input, interact with Torn to resume. The timeout is a SLINK precaution. It does not establish a Torn-approved limit. PDA uses trusted WebView input, focus and visibility. No native lock API is available to this userscript. Test focus reporting on actual PDA. Verify a fresh page, blur, return without input, device lock, 180 seconds of inactivity and a fresh interaction on device. Check that old replies cannot cross sessions. No storage changes.

# AND-37 · Weaver listing freshness · 0.19.230

A hidden seller reappears for offers Weaver timestamps after the hide. Older, undated and previously saved expiry-only offers stay hidden until expiry. Owner approved per-player hiddenAt metadata. Verify a new timestamp restores the offer while unchanged data stays hidden.

# AND-37 · Weaver exit refresh · 0.19.229

With Weaver auto-refresh enabled, leaving your own bazaar can refresh it once every ten minutes, even after a recent scheduled refresh. Each accepted exit restarts the passive cooldown. Switching focus does nothing. Owner approved lastExit in existing per-player preferences. Launcher and storage engine unchanged. Verify on PDA, where unloading can interrupt a final save or request. Test a scheduled refresh at minute 0, leave at 2, leave again at 4 and expect only the first exit to send. The ten-minute schedule resumes at 12. Check Off and other sellers too.

# PC-02C · Shared profile placement

Synced the shared controller and refreshed the source manifest. The launcher and PDA storage are unchanged. Profile persistence and account isolation passed offline. Verify live positioning.

# PC-02 · Access credentials

Moved the personal GIF key controls into Access using the existing handlers. Updated the shared module catalog and runtime manifest. No storage or launcher changes. Verify Access and Chat on the next PDA release.

# PC-02 · Shared KAL UI

Generated the shared KAL UI and source manifest for 0.19.226 parity. Combined submission applies inside an Access form only. Standalone KAL controls retain explicit consent. Build verified. No launcher, storage or delivery change.

# AND-73 · 2026-12-31

Launcher 0.4.318. Owner approved persistent failed release and pending notice in runtime cache only. Verify physical rollback, opt-in reporting and dismissal offline. Player settings unchanged.

# AND-65 · 2026-12-31

PDA 0.4.317 supports the mobile descriptor when stable builds match. Runtime cache changes approved by owner for this loader only. Confirm two-object first load, previous runtime recovery after eviction, and reuse on physical devices. Storage protocol 3 and player data unchanged.

# NEWS-01 · 2026-12-31

Source 6c0f81930b69 uses the shared ticker filter. Only the current session retains PDA headline IDs and mute choice. No launcher or storage changes. Check a live newspaper link and notification after a silent initial load. MKT-09 depends on the central grants.

# MKT-10 through MKT-13 · Stock upgrades and bank comparisons · 2026-12-31

PDA source 19f21f44c459. Verify the stock sale comparison and payout timing on active holdings, and compare bank scenario totals to Torn. Additional APR samples last for this session only pending permission for longer retention. No storage or launcher changes.

# AND-31 · Fair Fight seller badges · 2026-12-31

PDA 1f3f4aacfe67 uses the existing Fair Fight provider and in-memory cache. The chat switch still controls chat only. Verify seller identity, unavailable scores and the backup marker after switching items. No storage or launcher change.

# AND-31 / AND-37 · Weaver controls · 2026-12-31

Swipe or drag the Item Market seller strip. Use × to hide a seller across items for 5 minutes, 1 hour, 3 hours or 12 hours. Quality of Life → Page Tools lets you change the default, ask each time or restore hidden sellers. Auto-refresh of your own Weaver bazaar is off by default. Choose 10 or 30 minutes, 1, 3 or 12 hours, or daily at 00:00 TCT. While SLINK is active the first eligible check after a missed interval sends only your player ID. Manual refresh is also available on Bazaar Add and Manage. Each installation waits at least 10 minutes between attempts, including failures. Approved per-player Page Tools preferences only. Launcher and storage implementation unchanged. Verify the provider response and settings after a phone restart.

# CORE-03 · 2026-12-31 · Device verification pending

Company, Racing, Museums, Abroad Stocks, Travel Safety, Events, Money & Property, Faction Officers and chat highlights now share their models across the extension, PDA and Android. The same fixtures run against all three copies. Host adapters retain mobile markup, account storage, request transport and lifecycle hooks. PDA revision 3920aa1282807. 171 tests passed. Check pause/resume, racing nickname edits and zero-minute travel warnings with existing settings. Launcher and storage unchanged.

# PDA Test Lab integration

Main from 3b7d8fc, launcher 0.4.312. Optional startup panel integration only. Existing storage code and runtime revision unchanged. Distribution, bootstrap, storage-startup and ACK checks passed. Verify the published launcher and a paired submission on a phone.

The companion cancels slink:lab:startup:1 to advertise availability. Send emits slink:lab:report:1 with a fresh request UUID and an allowlisted numeric projection of the Copy report. Flags from low to high indicate missing interface, settings failure, unresolved work, native bridge, manifest failure, cached recovery attempt, fallback and lock wait. The companion sends slink:lab:ack:1 with the request UUID after ingestion. Page events are untrusted, never grant access, and cannot authorize mutations. Confirmation is advisory. No stack traces, account IDs, storage contents or raw report strings leave the panel.

Future instrumentation proposal only, subject to separate storage approval. At existing native dispatch, wait, timeout, late settlement and recovery observation points emit a new versioned event containing only a random correlation UUID, fixed outcome enum and bounded elapsed milliseconds. Do not change queue or storage behavior.

## PDA 0.4.314 startup recovery

- Main from 1441410. Compared pda-storage-stable-2026-12-02, 27f7043 and 7b31300 through 0.4.313. 3ba89b6 moved injection to START for palette restoration. 7b31300 began stopping bootstrap even when a settings copy existed. Reproduced both 0.4.309 behaviors with the same synthetic settings. The frequency of upstream injection failures remains unknown.
- Restore END and allow read-only recovery from an existing usable mirror. Block browser and native saves, deletes and manual recovery while using the snapshot, even if the bridge later appears. Preserve normal native selection, transactions, segmentation and lock deadlines. Missing or unusable copies keep the recovery panel. Older cached runtimes must acquire snapshot guards before using the copy.
- 38 targeted tests passed plus storage-startup and Chromium missing/rejected interface smoke tests. Full suite failures reproduced on unchanged 1441410 in test-shared-core.mjs (seasonal SVG), test-form-state.mjs (alert panel identity) and test-museum-market-lifecycle.mjs (missing global fixture). Verify device injection setting, early colors and recovery after an in-place update. No stable tag until validated on device.

## QOL-06, QOL-07 and QOL-08 — PDA header tools and prayer reminders

Runtime changes on pda-header-prayer from GitHub main e813fd1. The separate unreleased 0.4.315 storage work is excluded. Calculator and Magic 8 Ball use icon buttons. A visible companion answers in the tool when docked, with a speech bubble when roaming. Questions stay local.

Prayer uses 00:00 and 12:00 TCT windows. The default follows a verified Forgiven award result. Pinning Forgiven enables tracking and individual or bulk Alerts preferences override the automatic setting. Prayed clears the current window. A suspended PDA page can catch up in the current window once Alerts resumes. Check device notification delivery and live award responses after release.
