# Stable checkpoints

## PDA storage · 2026-12-02

- **Status** — Provisionally stable based on the owner's report that the storage and settings-lock symptoms appear resolved in current use.
- **Git tag** — `pda-storage-stable-2026-12-02`.
- **Source commit** — `6c5189a35efae5e55d82ff532ea2964062ecde69`. [View the preserved commit](https://github.com/Considious/Torn-Scripts/commit/6c5189a35efae5e55d82ff532ea2964062ecde69)
- **Production versions** — SLINK PDA application 0.4.295, Cloudflare launcher 0.4.296, storage protocol 3.
- **Compiled runtime revision** — `sha256-0fac017998e88994439243bd811bc6dc1ddb2bb5579e1909f47d8468464ffe40`.
- **Source runtime revision** — `sha256-0442fccee3f68f16129e24be32371a383fa3a407538bc8d5ddeab9a3888f2af1`.
- **Stable release ID** — `sha256-f363acf975e1f25ae20c2a111e4a1ecd9e4667a48f68a61873f78a01b2edaaba`.
- **Relevant files** — `SLINK-PDA/SLINK_PDA_Dashboard.user.js`, `SLINK-PDA/src/00-runtime-core.part`, `SLINK-PDA/src/90-shell-bootstrap.part`, `SLINK-PDA/source-manifest.json`, `SLINK-PDA/build-distribution.mjs`, `SLINK-PDA/distribution-loader.part` and the tests below.

The tag preserves the exact public implementation for future comparisons when investigating failed or delayed startup, lock waits, missing acknowledgement, or settings recovery. The separate local contention and backup-cleanup candidate was absent from this production release.

### Storage and startup behavior

| Area | Behavior at the checkpoint |
| --- | --- |
| Native settings | The launcher prefers Torn PDA's native bridge. Where Web Locks, cryptographic digests and native batch access are available, settings use a recovery selector and two alternating, checksum-verified banks of bounded fragments. The launcher reads back writes before acknowledging them. Battle stats, window preferences, snoozes and the target journal have separate records. |
| Browser storage | The launcher updates a single localStorage recovery mirror for settings. A missing or unreadable native authority can expose a read-only browser copy. Browser-only operation can use the userscript manager's store. The runtime keeps in-page write intent for retry. The public stock catalog can use IndexedDB separately from the durable settings record. |
| Settings lock and bridge | The settings transaction takes `slink-pda-recovered-settings-v2` where supported. The document serializes native calls and uses `slink-pda-native-bridge-v1` across cooperating WebViews. Durable work has priority in the local queue. Runtime-cache mutations use a separate cache lock. The startup deadline can cancel an eligible queued settings acquisition, and an active operation retains its lock until it settles. |
| Lifecycle and persistence | Activity-aware timers and observers respond to navigation and visibility changes. The deployed runtime still debounces cache-triggered saves and can flush them at `pagehide`. Explicit settings writes have a separate acknowledgement path. Durable settings and pending user records remain available for recovery. Some observations still share the settings payload. |
| Recovery and migration | Verified native checkpoint metadata permits recovery from an intact bank on supported read failures. Readable legacy settings can migrate through verified native writes and selector readback. Exact oversized-row and native type failures use guarded, explicit Access recovery actions when automatic recovery is unavailable. Ambiguous or unverified copies cannot authorize recovery. |
| Runtime caching | Cloudflare serves the active manifest and immutable, checksummed bundles. PDA has a verified native runtime index and staged browser copies. A browser-only runtime entry can retain a prior native-backed runtime for offline fallback. |
| Quotas | Native per-script and global quota errors are distinguished from localStorage failures. A failed browser mirror refresh does not invalidate an acknowledged native save. A failed native write retains the previous verifiable state and reports unsaved changes. |
| Startup | Native bootstrap reads are sequenced, and a retry can reuse the same unresolved work. Diagnostics distinguish a queued settings-lock wait from an active native stall. Compatible devices can recover and start once the bridge responds. |

### Verification and limits

- Matched the public launcher byte-for-byte to the build from the tagged source. Recomputed the stable release ID from the full commit SHA, channel, runtime revision and launcher digest. Downloaded all ten production bundles and checked their byte lengths and SHA-256 digests.
- On the exact tagged commit, 28 focused Node tests passed. Suites included `test-bootstrap-stall.mjs`, `test-storage-ack.mjs`, `test-storage-bridge-lifecycle.mjs`, `test-storage-queue-timeout.mjs`, `test-full-browser-storage.mjs`, `test-native-auto-recovery.mjs`, `test-native-cursor-window.mjs`, `test-native-manual-recovery.mjs`, `test-native-reset-capability.mjs`, `test-loader-recovery.mjs`, `test-page-resume.mjs`, `test-distribution-build.mjs`, `test-settings-write-isolation.mjs` and `test-audit-channel.mjs`. The targeted bootstrap suite also passed with the generated Cloudflare launcher.
- Real-device evidence is the owner's report of improved behavior in current use. Affected device models, OS and Torn PDA versions, logs tying the observations to an installed revision, and a scripted device matrix were unavailable. Automated fixtures do not establish that intermittent production contention is eliminated.
- Native platform readiness can wait while the bridge lock is held. The deployed cache flush and the nested settings-to-bridge wait remain plausible contention paths. A permanently stalled active native mutation may require restarting PDA. A full browser mirror, old native rows, or quota pressure can still affect recovery. The unpublished cleanup is outside this checkpoint.

### Dependencies

- Cloudflare assets Worker `slink-agent-assets`, source `6643b81f199453bb00e5153a640f8609315defb0`, deployed Worker version `09c4700a-3c36-4154-af23-c467c7c6d3a8`, Cloudflare deployment `339e754c-838f-4ae3-9d42-5b4debb5737d`. [Worker source](https://github.com/Considious/SLINK-Cloudflare-Services/commit/6643b81f199453bb00e5153a640f8609315defb0) · [Distribution dependency tag](https://github.com/Considious/SLINK-Cloudflare-Services/tree/pda-distribution-stable-2026-12-02)
- The deployed Worker entry module matched the Wrangler dry-run build of the dependency commit byte-for-byte. SHA-256 `c820529b480095bc73f385674ff8c1748851a3e9f0137fa2209660711975e0c5`.
- Runtime dependencies include Torn PDA's native storage bridge, Web Locks and Web Crypto in the WebView, optional browser Cache Storage and IndexedDB, and the assets Worker's existing private `slink-graphics-assets` R2 binding.

## Checkpoint convention

Use annotated tags named `<subsystem>-stable-YYYY-MM-DD`. Create them after validated stabilization, a validated architectural change, a verified migration, or an explicit owner request. Record the exact revision, dependencies, tests, and evidence limits. Add historical findings and mark superseded entries in this file. Keep the original tag and history intact.
