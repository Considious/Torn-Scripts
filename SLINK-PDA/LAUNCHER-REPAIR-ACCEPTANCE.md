# PDA launcher 0.4.309 reliability acceptance

The installed launcher moves executable caching out of native storage. Use the existing installer’s in-place update so Torn PDA retains its per-script namespace. The compiled runtime, storage protocol, native settings engine and branded distribution routes remain compatible.

## Incident findings and checkpoint

The pre-change checkout was `92d3907a35b6e7b777c8851e6fb367c4122f2a28`, preserved locally as `checkpoint/pda-launcher-2026-12-07`. The historical production reference is `pda-storage-stable-2026-12-02` at `6c5189a3`. Its owner-reported stability was provisional. The checkpoint-to-main comparison retains later fixes for serialized bootstrap, nonblocking stock-cache reads and late readiness. Physical-device acceptance is open.

The iOS report reached the settings transaction and waited about eight seconds without acquiring its lock. Its subsequent native manifest check succeeded. The identity of the lock holder is unknown. On Android the hidden document exhausted distribution transports before settings bootstrap. The reports provide no evidence for deleting user data or increasing storage timeouts.

## Decisions and regression evidence

| Change and history | Original purpose and observed limitation | Replacement, evidence and limit |
|---|---|---|
| External launcher and direct source, `63fb4dcd`, `bcd010e0`. Bundled Cloudflare launcher, `39fd9f65`, `0e67db1c`. | Runtime-only updates avoid reinstalling for each feature. Individual source downloads once multiplied failure points. Browser fetch previously avoided a stalled PDA HTTP bridge but Torn’s CSP can block the asset host. | Keep all ten immutable bundles, byte lengths, per-bundle SHA-256 and the assembled revision. Prefer native GET when available, with bounded browser fallback. Reuse unchanged verified bytes. A confirmed policy block suppresses further fetch attempts in that document. The GM GET alias cannot recover a failed native handler. |
| Native runtime cache, `bca61f8d`. Separate cache lock, `db85423c`. Retention and shared bridge, `46a3ef64`, `d9bc29e2`. | Native segments survived browser eviction. Browser discovery, staging, promotion and deletion depended on the same underlying bridge as settings. Local durable priority could not interrupt a running native operation. The prior browser-copy URL helper also retained a reference to the removed direct-source URL variable. | Remove the normal native cache adapter and all native runtime maintenance. Stage replaceable bundles in CacheStorage and publish a verified browser working set. The five measured scenarios below exercise the production launcher. Eviction can require a new download. Legacy native keys and segments are left in place. |
| Acknowledged storage, stalled writes and login-state preservation, `eaed8165`, `dc05bea1`, `b0cb198c`. Segmentation and checkpoints, `efe53552`, `738cc2ac`, `3c771345`. | These repairs addressed lost writes, stale credentials and actual oversized-row failures. A local mirror cannot identify the correct committed record while the native lock is contested. | Preserve native authority, A/B records, targeted reads, checkpoint verification, field merges, quotas, the target journal, acknowledgements and protection of in-flight mutations. The shell appears outside the lock. A selected recovery record missing both its header and verifiable checkpoints is unavailable. |
| Serialized bootstrap, `f2ae43d4`. Optional public stock reads, `47705787`. Readiness dismissal, `5145e7d2`. | Optional and concurrent reads previously held up startup. Late bridge or runtime completion could leave an obsolete error visible. | Keep serialized durable reads and the existing readiness checks. Hold back normal modules until authoritative settings are available. The lock fixture sees zero native operations before recovery controls appear. Retry uses the verified executable already in memory and starts once after the lock becomes available. |

Upstream’s latest published release at investigation time was Torn PDA v4.0.1 (`d4614ef9`). The documented storage, tab-state and HTTP contracts, SQLite implementation, handlers and injection code compared identically at upstream HEAD `5bf2fb62` for the files reviewed. The tab event distinguishes a second visible panel from an inactive hidden tab. Missing optional fields permit startup. A ready promise or a bridge function does not guarantee completion. [Torn PDA tab state](https://github.com/Manuito83/torn-pda/blob/v4.0.1/docs/webview/tab-state-handler.md) · [HTTP contract](https://github.com/Manuito83/torn-pda/blob/v4.0.1/docs/webview/http-handlers.md) · [Storage contract](https://github.com/Manuito83/torn-pda/blob/v4.0.1/userscripts/TornPDA_Storage.md)

## Executable trust and publication

`build-distribution.mjs` embeds the compiled revision, supported storage protocol, client version and trusted bundle descriptors in the installed script. CacheStorage holds the release identity, descriptor copy and content. A page can replace every value in CacheStorage. The launcher reconstructs executable fields from bytes verified against the **installed descriptor or a fresh manifest from the configured Cloudflare channel**. A checksum supplied by the cache cannot authorize code.

`findWorkingRuntime` and `readWorkingRuntime` verify lengths, individual hashes and assembled revision. `publishWorkingRuntime` runs after successful runtime and add-on initialization. Under the existing cache-only Web Lock it checks the originally observed active release, writes the complete candidate body and verifies the body by reading it back. A single cache put publishes the active/previous index. Readback precedes pruning. An initialized copy matching the installer is retained for offline fallback. The cache lock remains held until an underlying publication settles even if the optional deadline expires. A WebView without Web Locks can publish its installer-authorized revision in one atomic per-revision entry.

A runtime-only release newer than the installed descriptor can run from verified cached bytes after the channel manifest authenticates it again. When that manifest cannot be reached, a retained installer-authorized copy can run offline. A device that has only newer, unpinned bytes needs connectivity or a matching installer. The Worker’s current public manifest has no portable publisher signature. The release ID is assigned after hashing the finished launcher. The existing publish API and Workflow require no changes. [Assets Worker build](https://github.com/Considious/SLINK-Cloudflare-Services/blob/8e48e0fbe8b5a1ee3aac3b7f4c20efb15b96a32d/workers/agent-assets/pda-build.mjs)

`distStart`, `launcherVisible`, `loadRuntime` and `stageUpdate` defer hidden initialization and avoid duplicate work on overlapping events. `readPersistedData`, `collectBootstrap` and `showFailure` keep recovery controls independent of the contested settings lock. The recovery shell exposes classification, a sanitized report, Retry and restart guidance. No normal modules, migrations on an unread authority, or background contributions start from an unverified mirror. Existing verified native checkpoint repair still runs under native coordination when the record becomes accessible.

## Measured native storage bridge calls

Each cell gives baseline → candidate. The comparison uses the same compiled source, fixture settings, native adapter capabilities and browser-cache cases. A batched native API call counts once. Counts include keyless list calls, verified readbacks and completion of queued native cache maintenance. Native HTTP and JavaScript evaluation use separate APIs and are excluded. The six durable calls are specific to the healthy legacy settings fixture. A migrated or damaged real account can require different counts.

| Scenario | Runtime reads | Runtime writes or deletes | Durable settings and bootstrap |
|---|---:|---:|---:|
| Warm startup | 25 → 0 | 0 → 0 | 6 → 6 |
| Cold startup | 18 → 0 | 11 → 0 | 6 → 6 |
| Successful update | 27 → 0 | 50 → 0 | 6 → 6 |
| Failed update manifest | 25 → 0 | 0 → 0 | 6 → 6 |
| Browser cache unavailable, cold | 17 → 0 | 12 → 0 | 6 → 6 |

From `SLINK-PDA/`, extract the baseline and run the same counter against both launchers.

```sh
git show 92d3907a:SLINK-PDA/SLINK_PDA_Dashboard.user.js > /tmp/slink-baseline.user.js
SLINK_BASELINE_LAUNCHER=/tmp/slink-baseline.user.js node --test --test-name-pattern='bridge calls per startup' test-loader-recovery.mjs
node --test --test-name-pattern='bridge calls per startup' test-loader-recovery.mjs
```

## Verification and changed expectations

The original focused run passed 38 checks and failed six. The affected suites were `test-audit-channel`, `test-loader-recovery`, `test-native-auto-recovery`, `test-runtime-discovery`, `test-runtime-readiness` and `test-storage-resilience`. They still expected GitHub direct-source downloads, the removed native runtime layout, or obsolete launcher source text. The automatic-recovery integration fixture served a direct-source manifest to a compiled-only launcher and reached an incomplete error-panel mock. Its actual checkpoint, save, concurrent write, and fresh-document reload assertions now run against a compiled release.

The candidate focused run passed 54 of 54 checks. The generated-launcher bootstrap run and both build checks passed. The updated tests exercise native-first transport, browser-only working-set discovery, interruption and competing publication, candidate initialization and integrity failures, tampering, cache eviction, hidden startup, split-screen resume, real settings-lock cancellation, missing authority, late readiness, pending saves, quota, migration, selectors and journal behavior. The lock and quota tests still use actual native settings operations. The complete npm test command stops on the pre-existing seasonal-artwork URL mismatch in `test-shared-core.mjs` on both revisions. That unrelated mismatch remains open.

```sh
node --test test-distribution-build.mjs test-bootstrap-stall.mjs test-loader-recovery.mjs test-native-*.mjs test-storage-*.mjs test-target-journal-bridge.mjs test-full-browser-storage.mjs test-page-resume.mjs test-settings-write-isolation.mjs test-runtime-discovery.mjs test-runtime-readiness.mjs test-audit-channel.mjs test-browser-csp.mjs
node test-bootstrap-stall.mjs --cloudflare
node build.mjs --check
node build-distribution.mjs --out /tmp/slink-candidate --origin https://assets.sharedliveintelligencenetwork.app
```

Headless Chromium 156 exercised real CacheStorage and Web Locks with a simulated PDA bridge. Cold launch and post-eviction launch each needed 11 HTTP requests. A fresh offline tab executed the verified installer revision once. Its optional post-start update check failed as expected. All three cases made zero native writes. Physical Android/iOS, an affected account, app suspension and real device quota remain unverified.

## Operational limits

- **Browser cache evicted.** A foreground page downloads the branded manifest and required bundles. With no executable copy and no working connection, the launcher offers diagnostics and Retry.
- **Native settings unavailable.** Recovery holds writes and user-state-dependent actions. Retry must reconcile native data before normal operation. An already open healthy view can retain pending changes and use its existing Access recovery options when their prerequisites are met.
- **Native HTTP unavailable.** A supported independent browser transport may recover. Torn CSP can block fetch. The diagnostics preserve both causes and the outcome of verified fallback.
- **Older launcher in another WebView.** Its queued or active native cache work can still contend for the shared native bridge. Open views retain their installed code until updated and reopened. Locks held by other contexts are respected.
- **Failed update.** A failed download, initialization or body verification cannot select a partial candidate. The stored working copy survives. Offline selection follows the trust rules above.
- **Navigation during a save.** The native mutation can outlive a JavaScript deadline. Its live context keeps its lock until settlement. Destruction of the WebView can lose unacknowledged in-memory intent. After returning, verify the setting from authoritative storage. A timeout provides no successful acknowledgement.

Production promotion requires review of the exact candidate and its acceptance results. An installed launcher update is required for the new behavior. Keep the historical production checkpoint intact.
