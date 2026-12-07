# PDA storage contract — Candidate 24

Official contracts checked on 27 October 2026:

- [Native app-backed storage](https://github.com/Manuito83/torn-pda/blob/master/userscripts/TornPDA_Storage.md): asynchronous per-script SQLite-backed API; rejected writes include quota failures. Detect get/set rather than assuming every installed PDA release has it.
- [GM compatibility implementation](https://github.com/Manuito83/torn-pda/blob/master/userscripts/GMforPDA.user.js): GM storage uses browser localStorage, and the setter can swallow quota errors. Promise completion from a GM adapter alone is not proof of app-backed durability. The fallback setter is followed by a read-back comparison.

The authored small launcher retains the native API reference in its own context and bridges registered data, own-stat, UI and snooze keys. Each runtime request has a sequence ID and a captured JSON snapshot; native/GM writes remain FIFO within that bridge. The launcher acknowledges only after completion, with backend type or sanitized failure. Runtime callers receive a Promise, track pending/failed writes and may flush/retry. Ignored legacy promises have a rejection handler so failure is tracked without unhandled-rejection spam. Access shows failure/retry without rebuilding editors on every acknowledgement. Quota errors never silently switch from native storage to a browser fallback and claim durable success. The runtime manifest revision is a SHA-256 digest produced from all runtime fragments and startup add-ons; the live runtime identity comes from that digest, eliminating separately synchronized per-file version literals.

Existing primary/mirror recovery and storage keys remain. A nonempty legacy record migrates only when the corresponding native key is missing; old data is not deleted. Settings normalization now spreads unknown/add-on settings and unknown top-level fields before known defaults. UI/own-stat/snooze values are bootstrapped from native storage before source evaluation. The launcher accepts cached runtime bundles with storage protocol 2 or 3. A runtime-cache write failure does not mark a running UI as failed to load.

Primary read errors are not treated as an empty primary: mirror repair is disabled for that failed read, preventing an unread native record from being overwritten by an older mirror. The regression adapter explicitly injects that error and checks that the stored record remains untouched.

writeDataState still reconciles settings locally and now also reconciles target records and protected credential/session fields. Each native request includes a baseline; the launcher rereads current storage and merges unchanged fields from it. A native baseline advances only after acknowledgement, not merely after a local mirror write. Thus failure followed by retry or another save does not discard earlier failed intent. Deleted target keys use the baseline's absence/presence rather than blindly restoring a stale whole list. This is three-way record merging, not an app-wide transactional lock.

Target add/update/remove APIs now return a Promise and wait for both the append-only journal operation and the ordinary cache snapshot before their action is acknowledged. Explicit target UI actions keep the draft open on failure; only a current form ticket is released. Authenticated shared-stat provider updates wait for the dedicated stat record and the ordinary cache/snooze snapshots to acknowledge. Access completion also awaits persistence. Public dashboard storage.flush/status/retry supports real-device diagnostics. The legacy Chat macro import remains a non-destructive best-effort migration: the original GM value is retained if its copy fails, and this user-requested Chat review/expansion remains deferred. Cloud restoration remains manual; portable backups still exclude keys/sessions.

## Runtime startup on Torn PDA

Launcher 0.4.310 keeps runtime bytes, metadata and the working-release index in browser CacheStorage. A successfully initialized release retains its Cloudflare manifest metadata for later offline verification. Update checks follow the existing five-minute cooldown. Ordinary discovery, staging, publication and cleanup perform zero native runtime storage operations. Existing native runtime rows remain in their original namespace.

User settings, checkpoints, target journals and acknowledged writes retain their native coordination. If authoritative settings cannot be read, Retry and diagnostics remain available in the launcher. Normal modules wait for successful reconciliation. [Launcher repair acceptance and limitations](LAUNCHER-REPAIR-ACCEPTANCE.md)

## Acceptance boundary

test-storage-ack.mjs runs production loader/runtime functions against independent native, legacy and browser stores: migration, delayed acknowledgement, quota rejection/retry, browser-cache-clear recovery, unknown/add-on settings, stale protected values, target deletion and disjoint note/name edits, failed intent retained by a later save, and target form newer-draft/duplicate/failure behavior. Existing tests retain GM compatibility and source/version/permission checks.

No physical Torn PDA device was controlled. The documented native API exposes no compare-and-swap primitive; two independent WebViews can still race between read and write. Real-device background/resume, simultaneous-WebView and abrupt-termination acceptance remain open. Browser-only fallback can be evicted with browser storage. Do not claim every module has an awaited save UX, universal cross-WebView atomicity, or zero possible data loss.

