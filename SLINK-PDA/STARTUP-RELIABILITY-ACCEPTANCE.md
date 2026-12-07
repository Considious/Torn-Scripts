# SLINK PDA storage and runtime repair

For launcher 0.4.309, see the [December 7 acceptance results](LAUNCHER-REPAIR-ACCEPTANCE.md). The sections below record the earlier native-cache repair.

The candidate updates the direct launcher to **0.4.293** and the generated Cloudflare launcher to **0.4.294**. The app compatibility reference is Torn PDA **v4.0.1**. The repair keeps the storage namespace, logical keys, recovery selectors, and runtime storage protocol. Production device acceptance is pending.

## Confirmed and reproduced

- The earlier launcher rewrote the GM-managed settings key with raw JSON. Torn PDA v4.0.1's GMforPDA stores a `GMV2_` value under the supplied key, returns unprefixed legacy values as strings, and can swallow write failures. The regression fixtures use that encoding and reproduce a dropped browser write, stale mirror, and verified raw-JSON migration. Current PDA source also shows GM's GET delegation to native PDA HTTP. [Torn PDA v4.0.1 GMforPDA implementation](https://github.com/Manuito83/torn-pda/blob/v4.0.1/lib/utils/js_snippets/js_handlers.dart)
- Build `46a3ef6` queued fallback-bank compaction under the same Web Lock as settings bootstrapping. A stalled holder blocks startup in the fixture. The first incident report identifies a settings lock wait. The identity of its production lock owner, and whether suspension, navigation, or a native response caused the stall, still require device evidence.
- The distribution loader classified only selected Cloudflare development hosts as public and did not pass the bundle URL to transport selection. The fixture now starts on the configured custom domain, hands an immediate or timed-out fetch failure to native HTTP, and executes verified bundles when CacheStorage hangs.
- The published asset manifest, launcher, and all 10 bundles responded successfully. Each live bundle matched the manifest's length and SHA-256 and had immutable cache headers. A missing public bundle returned CORS with HTTP 404. The live server returned HTTP 405 to an OPTIONS request while advertising OPTIONS. The dedicated assets-worker patch returns 204 in its tests. Torn CSP on Android and iOS remains unverified.

## Changes and storage behavior

| Area | Before | Candidate |
| --- | --- | --- |
| Settings startup | A queued settings lock and a native operation that never settled followed the same retry path. Segmented reads could write checkpoints. | A pending Web Lock request can be cancelled on a supported WebView. A native operation in progress stays protected until it settles. Healthy reads skip checkpoint writes. The next verified save can establish a missing checkpoint. The last verified bank stays complete, including pending submissions. |
| Native bridge | Cache and durable calls could reach the shared bridge independently. | One bridge call is in flight among participating launchers sharing a Web Locks manager. The document queue favors durable calls and skips redundant or hidden-page cache work. Transaction locks still protect grouped operations. |
| Browser storage | The launcher and runtime wrote a complete raw copy to the GM-managed key and a second copy to the mirror. Pending writes could outrank stored data by timestamp. | Successful writes refresh the canonical browser mirror after acknowledgement. Legacy data remains readable. An optional browser backfill can fail while the UI starts. A readable authoritative record wins. When native authority is uncertain, the launcher rejects saves and keeps fallback data available on the page. |
| Runtime cache | Browser-only index promotion could prune every native fallback. A stalled bundle cache could hold a verified release. | One prior native-backed runtime survives browser-only promotion. CacheStorage eviction can fall back to that verified build offline. Optional bundle cache I/O is bounded. Publication still requires matching bytes, bundle hashes, and assembled SHA-256. |
| Startup diagnostics | A previously attempted manifest download could supply details for a later storage error. | The displayed startup error and copied diagnostic use the exception from that attempt. Diagnostics include attempts, lock and bridge status, and sanitized transport failure categories. |

The native fallback settings bank keeps the complete prior value. Native storage can therefore use up to two full settings generations, plus small headers and checkpoints. The earlier background compactor could reduce a bank, but could also stall startup and drop pending reports from the fallback. The existing public stock IndexedDB path remains available. The runtime source cache keeps one native-backed build after browser-only promotion, plus a bounded browser bundle cache. Further cache migration and sustained on-device storage measurements remain open.

For a synthetic 200 KiB serialized settings record, the canonical mirror occupies about 200 KiB of JSON plus key and envelope overhead. The previous raw mirror and canonical mirror together occupied about 400 KiB plus overhead. This is a serialized-content estimate, independent of WebView quota accounting. Existing raw records stay intact through migration. Savings come from stopping duplicate writes, so existing deployments may retain the old bytes until a separate verified retirement.

## Automated acceptance matrix

The final full PDA test run reported 138 PASS and five FAIL. Those five also fail on baseline `f9a6c59`: `test-alert-settings`, `test-form-state`, `test-museum-market-lifecycle`, `test-reminders`, and `test-theme-assets`. The updated audit-channel test validates the verified native runtime index and segments and passes on both the baseline and the candidate. The shared-data fixture passed on the final run and was intermittent during baseline and candidate comparisons. The assets-worker suite reported 32 PASS and zero FAIL. The loader tests run production launcher functions in JavaScript fixtures.

PASS records the automated case described in the Notes column. Device-dependent cases appear below the table.

| Case | Result | Notes |
| --- | --- | --- |
| A1 | PASS | Unresolved native reads remain single-flight and late resolution initializes once. |
| A2 | PASS | Stalled native writes pause further saves and never acknowledge success. |
| A3 | PASS | Fallback compaction is disabled. Stalled cache coordination and bridge work are covered by fixtures. |
| A4 | PASS | Independent launcher instances preserve disjoint writes with a shared lock manager. |
| A5 | NOT RUN | Abrupt WebView destruction during an in-flight mutation needs device coverage. |
| A6 | PASS | Simulated pagehide, resume, and repeated launcher injection. |
| A7 | PASS | Cancel queued acquisitions on direct and generated launchers. |
| A8 | PASS | Migration, checkpoint recovery, and normal writes through scoped native adapters. |
| A9 | PASS | Shared bridge fixture serializes cache and durable calls from independent views. |
| A10 | PASS | Queued durable work precedes optional work in the same view. |
| B1 | PASS | Full browser storage fixture preserves native reads and acknowledgement. |
| B2 | PASS | Native quota, preservation on rejected writes, and runtime fallback under pressure. |
| B3 | PASS | Stubbed GM silently drops a write. Read-back detects it and a warning remains visible. |
| B4 | PASS | Fixture evicts the browser runtime copy and starts from a verified native fallback. |
| B5 | NOT RUN | Multi-day storage growth across actual app navigation and monitoring. |
| B6 | PASS | Current GM encoding and same-key behavior reproduced with legacy values. |
| B7 | PASS | Raw JSON reads and migrates with the legacy copy retained. |
| B8 | PASS | GMV2 settings remain readable and keep their encoding. |
| B9 | PASS | A newer unverified mirror cannot replace available GM or native primary data. |
| B10 | PASS | Browser-only optional backfill failure preserves settings in memory. |
| B11 | PASS | Legacy UI, battle-stat, and snooze persistence exercised; common raw writes avoid all registered GM-managed keys. |
| C1 | PASS | Unreadable native settings do not authorize a mirror or defaults to write. |
| C2 | PASS | Fixture upgrade preserves credentials, preferences, and durable records. |
| C3 | PASS | Interrupted migration and failed parts/header acknowledgement preserve the prior copy. |
| C4 | PASS | Failed intent remains available for a later save. |
| C5 | PASS | Native startup data wins over stale browser snapshots. |
| C6 | PASS | Existing Null/String, CursorWindow, segmented, and explicit recovery tests. |
| C7 | PASS | Degraded settings bootstrap keeps the fallback in memory with writes disabled. |
| C8 | PASS | Concurrent protected-field and ordinary settings saves. |
| D1 | PASS | Late bridge discovery within the bounded startup window. |
| D2 | PASS | Browser-only bootstrap and PDA-without-native-capabilities fixtures. |
| D3 | NOT RUN | Actual secondary Android and iOS WebViews. |
| D4 | PASS | A delayed PDA bridge leaves uncertain storage read-only until a fresh startup binds one backend. |
| D5 | NOT RUN | Platform bridge disappearance after the OS has accepted a write. |
| E1 | PASS | Custom-domain manifest and immutable bundle transport selection. |
| E2 | PASS | Immediate first-transport exception falls back. |
| E3 | PASS | Hung fetch leaves a native fallback budget. Stalled native HTTP does not accumulate retries. |
| E4 | PASS | Transient failure retries with one available transport. |
| E5 | PASS | Hanging cache open, match, and put do not block verified evaluation. |
| E6 | PASS | Interrupted parts/index retain a verified runtime. |
| E7 | PASS | Cached, evicted, and missing-runtime offline fixtures. |
| E8 | PASS | Integrity and invalid bundle path rejection. |
| E9 | PASS | Startup failure does not reject a verified runtime revision. |
| E10 | FAIL live / PASS local | Live OPTIONS returned 405. Worker tests pass for the 204 fix. Live GET, missing-file CORS, immutable cache headers, and digests passed. |
| E11 | PASS | Fetch TypeError falls back without inferring CSP. |
| E12 | PASS | Generated launcher metadata, syntax, identity, origin, and version. |
| E13 | PASS | Native HTTP and its GM alias are not both attempted. |
| F1 | PASS | A failed manifest attempt followed by a storage stall copies only the storage failure. |
| F2 | PASS | Queued Web Lock versus unresolved bridge diagnostics. |
| F3 | PASS | Synthetic credential values absent from tested copy diagnostics. |
| F4 | PASS | Transport names, attempt counts, and diagnostic classifications exercised. |
| F5 | PASS | The timeout diagnostic is available while the underlying native read remains outstanding. |
| F6 | PASS | Browser/native classification covered by separate fixtures. Simultaneous storage pressure remains a device check. |
| G | NOT RUN | Physical device acceptance is pending. |

## Android and iOS device handoff

Use the latest Torn PDA on each platform. For affected users, update the installed userscript in place to preserve its native namespace. Use a separate test profile for fresh-install, quota, and cache-eviction cases. Record Torn PDA and OS versions, launcher version, runtime revision, whether the run was online, and the outcome. If startup fails, copy the diagnostics before pressing Retry. Keep credentials and screenshots containing private settings out of feedback.

- Upgrade at least one affected user on each platform if available. Verify preferences, credentials without exposing their values, accepted terms, targets, notes, layout, and alert snoozes. Save one harmless setting and check it after navigation and a full app restart.
- Open multiple Torn views where supported. Change different settings from two views and verify both. Navigate during an acknowledged save and in a separate run during a pending save. Verify the stored result and any pending-save message after return.
- Background and resume during loading, navigation, and saving. Force-close and restart after a stall. Verify one dashboard initializes and saved records survive.
- Try stable online, slow or interrupted network, and a previously loaded Torn page offline. In the test profile only, evict browser cache. Verify the retained native fallback. With no verified cached runtime, expect a network error until connectivity returns.
- Verify fetch against the custom assets hostname and native HTTP fallback using diagnostics. Record the transport and response category. A fast TypeError alone cannot identify CSP.
- In a disposable profile, exercise browser and native storage pressure independently and together. Verify a failed save stays pending and an optional browser mirror failure leaves healthy native data usable.
- After sustained normal use, compare PDA per-script usage and browser cache size before and after several launcher or runtime updates. Record whether the last verified build remains available offline.

## Release and follow-up

The changes require an installed launcher update. A downloaded runtime refresh alone leaves the old lock, storage key, and transport code in place. The existing build pipeline maps `main` to stable and `cloudflare-migration` to preview. Publish the candidate launcher and its matching manifest and immutable bundle objects together for device testing. The separate preflight change requires a Worker redeployment, followed by another live OPTIONS check.

Asset ownership migration is deferred. The assets worker already serves PDA releases. The war worker still has public theme and sticker routes consumed by PDA. A later migration can add verified public serving to the assets worker using the existing R2 binding, then move consumers and preserve compatibility on existing routes. On-demand theme artwork is a separate phase.
