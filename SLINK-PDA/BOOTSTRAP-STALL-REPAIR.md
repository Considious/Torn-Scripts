# Bootstrap stall follow-up

## December 4, 2026 · Public stock cache

Launcher 0.4.305 reported `SLINK_STORAGE_NATIVE_STALLED` at `public stock cache`. That step read browser IndexedDB. The classifier used native bridge availability to label the overall bootstrap deadline. The same cache dependency was present at `pda-storage-stable-2026-12-02`.

The published 0.4.305 launcher reproduced the reported banner in Chromium when working native battle stats returned after 7.6 seconds and the IndexedDB open did not respond. With launcher 0.4.307 under the same conditions, the dashboard and add-ons loaded. Bootstrap now uses the public cache if it finishes during the durable reads. Alerts can refresh missing stock definitions afterward. The native settings, target, preference, and snooze reads keep their existing durability and retry behavior. The timing of IndexedDB on the affected device remains unverified.

## Earlier bootstrap repair

The reported diagnostic (`SLINK_STARTUP_BOOTSTRAP_FAILED`, 8001 ms) establishes that the runtime bundle reached bootstrap collection. It does not identify a failed runtime release or prove that settings are damaged. The previous generic `Optional startup cache timed out` message came from a helper also used for optional cache reads.

Bootstrap previously started settings and battle-stat native reads concurrently. The shared PDA bridge may stall independently of the settings Web Lock. Serial collection avoids overlapping these startup requests. Whether concurrent native requests triggered the reported device failure still requires device verification.

The launcher now retains an unresolved bootstrap task across retries. A deadline does not cancel native work or release its transaction lock. Once that task settles, later collections can refresh data. Settings, stats, targets, window preferences and snoozes remain awaited; an unread record is not substituted with defaults. A runtime is not injected when the bootstrap deadline expires.

Diagnostics distinguish waiting for the settings lock from reading storage and include the blocked bootstrap record, elapsed time, outstanding state, actual launcher version and runtime revision. Cloudflare-generated diagnostics include the same fields. Messages describe saved-data loading rather than an optional runtime cache.

## Regression evidence

`test-bootstrap-stall.mjs` executes the actual launcher storage adapter, bootstrap collector and execution path. Before the repair it failed with `Error: Optional startup cache timed out.` It now covers held settings locks, stalled settings/stats/preferences/snoozes reads, repeated retries without new native reads, serialized native access, preservation of unread settings and a single initialization after late recovery. It runs against both the direct source and the generated Cloudflare launcher.

Passing checks:

- `npm run test:bootstrap-stall` (both launchers)
- `npm run test:distribution` (11 tests)
- `node test-loader-recovery.mjs`
- `node test-native-auto-recovery.mjs`
- `node test-storage-queue-timeout.mjs`
- `node test-storage-ack.mjs`
- `node test-native-storage-compat.mjs`
- `node build.mjs --check`
- `node build-distribution.mjs --out <new-directory> --origin https://slink-test.workers.dev`

## Physical device acceptance

Update to direct launcher 0.4.291 or generated Cloudflare launcher 0.4.292. Check startup with the affected account and existing native data, then save settings and reload to verify retention. Exercise a temporarily unresponsive bridge and Retry after it responds; check for a single dashboard and unchanged settings. If bootstrap still stalls, capture diagnostics including `bootstrapRecord`, lock wait, revision and version, along with PDA version and operating system. Check that Torn remains usable during the failure. Do not clear storage. This change has not been verified on the affected device.
